# Aprende+ PT

**Aprende+ PT** é uma plataforma de educação personalizada impulsionada por Inteligência Artificial que adapta planos de estudo, exercícios e acompanhamento escolar ao perfil e ritmo de cada aluno em Portugal.

## Backend

O backend inicial usa Node.js, TypeScript e Fastify. Nesta fase, a API disponibiliza um health check e o catálogo de fontes educativas, sem ligação ao PostgreSQL nem recolha automática de conteúdos.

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

O catálogo está limitado à DGE, ao IAVE e ao Estudo Autónomo. A recolha de documentos só será ativada depois de verificar as condições de utilização das fontes e definir a persistência.

Para validar o backend, executa `npm test` e `npm run build` dentro da pasta `backend`.