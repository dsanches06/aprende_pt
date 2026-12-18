# Aprende+ PT

**Aprende+ PT** é uma plataforma de educação personalizada impulsionada por Inteligência Artificial que adapta planos de estudo, exercícios e acompanhamento escolar ao perfil e ritmo de cada aluno em Portugal.

## Backend

O backend usa Node.js, TypeScript e Fastify e lê o catálogo de fontes do PostgreSQL. A recolha automática de conteúdos ainda não está ativada.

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

O catálogo está limitado à DGE, ao IAVE e ao Estudo Autónomo. Para configurar a base local, cria `learn_plus_pt` ligado à base `postgres` e executa `database/postgresql/schema.sql` e `database/postgresql/seed.sql` ligados a `learn_plus_pt`. `reference_only` indica que se guarda a referência, não uma autorização para copiar o conteúdo.

A recolha automática será implementada através de conectores específicos por fonte, inicialmente acionados manualmente, depois de verificar as condições de utilização e definir o armazenamento e a validação dos documentos.

O primeiro conector é apenas de descoberta de metadados DGE: `npm run discover:dge` regista links para PDFs em `documents` e o resultado em `ingestion_jobs`, sem descarregar os PDFs. Respeita o intervalo de 10 segundos indicado no `robots.txt` da DGE. Os conectores IAVE e Estudo Autónomo ficam para uma etapa posterior, após confirmar as respetivas regras de acesso.

Para validar o backend, executa `npm test` e `npm run build` dentro da pasta `backend`.