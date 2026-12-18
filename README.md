# Aprende+ PT

**Aprende+ PT** é uma plataforma de educação personalizada impulsionada por Inteligência Artificial que adapta planos de estudo, exercícios e acompanhamento escolar ao perfil e ritmo de cada aluno em Portugal.

## Backend

O backend inicial usa Node.js, TypeScript e Fastify. Nesta fase, a API disponibiliza um health check e um catálogo inicial de fontes educativas, sem ligação ao PostgreSQL nem recolha automática de conteúdos.

Para executar:

```bash
cd backend
npm install
npm run dev
```

Endpoints iniciais:

- `GET /health`
- `GET /api/v1/sources`
- `GET /api/v1/sources/:slug`

O catálogo está limitado à DGE, ao IAVE e ao Estudo Autónomo. Cria a base `learn_plus_pt` uma vez, ligado à base `postgres`, com `CREATE DATABASE learn_plus_pt OWNER postgres;`. Depois liga-te a `learn_plus_pt` e executa `database/postgresql/schema.sql`; o esquema cria as tabelas e atualiza os nomes de identificadores da versão anterior, caso necessário. Para registar as referências, executa `database/postgresql/seed.sql`; pode ser repetido sem duplicar os mesmos URLs. `reference_only` indica que se guarda a referência, não uma autorização para copiar o conteúdo.

A recolha automática ainda não está ativada. Será implementada através de conectores específicos por fonte, inicialmente acionados manualmente, depois de verificar as condições de utilização e definir o armazenamento e a validação dos documentos.

Para validar o backend, executa `npm test` e `npm run build` dentro da pasta `backend`.