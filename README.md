# Aprende+ PT

**Aprende+ PT** é uma plataforma de educação personalizada impulsionada por Inteligência Artificial que adapta planos de estudo, exercícios e acompanhamento escolar ao perfil e ritmo de cada aluno em Portugal.

## Backend

O backend usa Node.js, TypeScript e Fastify e lê o catálogo de fontes do PostgreSQL. Os conectores recolhem referências e texto licenciado; a geração de conteúdos curriculares é executada como tarefa manual controlada e cria apenas rascunhos para revisão.

Para executar:

```bash
cd backend
npm install
```

Cria `backend/.env` a partir de `backend/.env.example` e substitui `change-me` pela palavra-passe local do utilizador `postgres`. Não guardes a palavra-passe no Git. Depois inicia a API:

```bash
npm run dev
```

Endpoints iniciais:

- `GET /health`
- `GET /api/sources`
- `GET /api/sources/:id`
- `GET /api/library/resources`
- `POST /api/teacher/library/resources` (professor autenticado)
- `GET /api/teacher/study-plans/catalog` (professor autenticado)
- `GET /api/teacher/study-plans/competencies` (professor autenticado)
- `GET /api/teacher/study-plans/students?schoolYearId=:id` (professor autenticado)
- `GET /api/teacher/study-plans` (professor autenticado)
- `GET /api/teacher/study-plans/:planId` (professor autenticado)
- `PUT /api/teacher/study-plans/:planId` (professor autenticado; edita planos ativos ou rascunhos)
- `POST /api/teacher/study-plans/schedule-suggestions` (professor autenticado)
- `POST /api/teacher/study-plans` (professor autenticado)

### Biblioteca

A Biblioteca apresenta recursos guardados em `library_resources`. O professor adiciona manualmente PDFs até 20 MB ou regista URLs HTTPS de vídeos; não existe recolha automática de fontes externas nem extração de texto dos PDFs. Os metadados e a referência ao ficheiro ficam no PostgreSQL, enquanto os PDFs ficam em `backend/storage/library` (ou no diretório definido por `LIBRARY_STORAGE_DIR`). Os vídeos não são descarregados: só o URL é registado. Esta pasta é ignorada pelo Git. Publica apenas materiais que tens autorização para partilhar.

Para uma base já criada, aplica `database/postgresql/migrations/20261225_create_library_resources.sql`. A tabela também é criada por `database/postgresql/schema.sql` em instalações novas. O armazenamento local é adequado ao desenvolvimento e ao portefólio; num deploy, usa um volume persistente ou armazenamento de objetos.

### Planos de Estudo

O painel docente em `/professor/planos-de-estudo` permite criar e editar planos em quatro etapas compactas: informações básicas, conteúdos/temas/competências e recursos, organização semanal e revisão/publicação. Temas e subtemas vêm de `school_years`, `subjects`, `topics` e `subtopics`; as competências independentes desses conteúdos vêm de `study_competencies` e os recursos adicionais são associados a registos existentes na Biblioteca. A Biblioteca disponibiliza atualmente manuais, resumos, fichas, exames e vídeos. A IA apenas propõe sessões para os IDs curriculares selecionados; o professor pode editar as atividades, datas, tarefas e observações de cada semana. Os campos obrigatórios bloqueiam o avanço até estarem preenchidos, e a revisão exige confirmação antes de guardar ou publicar.

Em bases já existentes, aplica `database/postgresql/migrations/20261225_add_study_plan_competencies.sql` para criar o catálogo e as associações de competências.

Planos, temas, competências, recursos, sessões, observações semanais e alunos são guardados no PostgreSQL numa transação. Para uma base já criada, aplica por esta ordem `database/postgresql/migrations/20261225_create_library_resources.sql`, `database/postgresql/migrations/20261225_add_study_plan_creation.sql` e `database/postgresql/migrations/20261225_expand_study_plan_details.sql`; instalações novas recebem a estrutura através de `database/postgresql/schema.sql`.

O catálogo está limitado à DGE, à EduQA e ao Estudo Autónomo. Para configurar a base local, cria `learn_plus_pt` ligado à base `postgres` e executa `database/postgresql/schema.sql` e `database/postgresql/seed.sql` ligados a `learn_plus_pt`. `reference_only` indica que se guarda a referência, não uma autorização para copiar o conteúdo.

Os conectores são executados manualmente com `npm run discover:dge`, `npm run discover:eduqa` ou `npm run discover:estudo-autonomo` dentro de `backend`. Registam referências em `documents`; só descarregam PDFs com licença aberta explícita associada ao link (CC BY, CC BY-SA ou CC0). O conteúdo extraído é guardado por página em `document_pages`; o PDF fica num diretório temporário e é removido após a persistência, mesmo em caso de falha. PDFs sem licença reconhecida permanecem apenas como referências. A extração atual requer uma camada de texto; OCR para PDFs digitalizados fica para a fase seguinte. Todos os conectores validam `robots.txt` antes de consultar páginas e PDFs e respeitam as regras e o `Crawl-delay`. O arquivo EduQA redireciona para um índice S3; o conector interrompe a execução se não conseguir confirmar as regras robots desse host.

### Geração de rascunhos curriculares

Define `GEMINI_API_KEY` e `GROQ_API_KEY` no `backend/.env`; os modelos podem ser alterados com `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `GROQ_MODEL` e `GROQ_FALLBACK_MODELS` (lista separada por vírgulas). Não coloques nem partilhes as chaves no Git ou no chat. O texto extraído do documento licenciado é enviado ao Gemini e, se necessário, ao Groq. A ordem padrão é Gemini principal, Gemini alternativo, Groq `openai/gpt-oss-20b` e Groq `openai/gpt-oss-120b`. Erros permanentes não acionam fallback.

Se o conector não conseguir aceder à fonte, um professor pode obter legalmente o PDF e importá-lo sem o editar nem decompor manualmente:

```bash
npm run import:curriculum-pdf -- <source-id> "<pdf-path>" "<title>" <https-document-url> <creative-commons-license-url>
```

O importador valida a licença suportada, extrai o PDF local e guarda texto por página; não elimina o ficheiro original e não o envia a um modelo nesta etapa. Depois executa `npm run generate:curriculum -- <document-id>`. O Gemini é o fornecedor principal, seguido por um segundo modelo Gemini e pelo Groq apenas em falhas transitórias. O modelo recebe o texto extraído em lotes para criar anos, disciplinas, temas, subtemas, objetivos, explicações e exercícios originais. Tudo fica em estado de rascunho e o trabalho fica em `review_required`; nada é publicado automaticamente. A geração limita o tamanho e número de lotes e recusa documentos já associados a conteúdos, para evitar duplicados.

As Aprendizagens Essenciais de Matemática A do 12.º ano também podem orientar exercícios originais sem importar o PDF. Executa primeiro `npm run discover:dge` para registar a referência oficial e, com o ID do documento encontrado, executa:

```bash
npm run generate:curriculum-reference -- <document-id>
```

Este fluxo só aceita o link oficial da DGE para Matemática A do 12.º ano, usa um resumo curricular próprio, não extrai nem envia o PDF e guarda objetivos sem referências de página. Os exercícios ficam em rascunho para revisão. Os temas opcionais de Matemática A não são gerados automaticamente, pois a escola escolhe qual abordar. As provas e exames são mantidos como referências e metadados; não são importados sem autorização adequada.

O link do arquivo oficial EduQA está guardado como referência. O índice S3 ainda não foi consultado porque o respetivo `robots.txt` responde HTTP 403; por isso, ainda não há referências individuais das provas no catálogo.

Para validar o backend, executa `npm test` e `npm run build` dentro da pasta `backend`.
