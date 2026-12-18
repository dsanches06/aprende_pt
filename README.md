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

Os conectores de descoberta são executados manualmente e registam apenas metadados e links PDF em `documents`, além do resultado em `ingestion_jobs`; não descarregam os PDFs. Executa `npm run discover:dge`, `npm run discover:iave` ou `npm run discover:estudo-autonomo` dentro de `backend`. O conector DGE respeita o intervalo de 10 segundos indicado no seu `robots.txt`; IAVE e Estudo Autónomo consultam `robots.txt` em cada execução e respeitam as regras e o `Crawl-delay`. Se não for possível confirmar as regras ou se o acesso for bloqueado, a recolha é interrompida.

Para validar o backend, executa `npm test` e `npm run build` dentro da pasta `backend`.