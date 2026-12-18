import Fastify from "fastify";
import sourcesRoutes from "./modules/sources/sources.routes.js";
import type { SourceRepository } from "./modules/sources/source.types.js";

/** Opções de criação da aplicação e dependências necessárias às rotas. */
type BuildAppOptions = {
  logger?: boolean;
  sources: SourceRepository;
};

/** Cria a aplicação Fastify com as rotas comuns e os módulos da API. */
export function buildApp(options: BuildAppOptions) {
  const app = Fastify({ logger: options.logger ?? false });

  // Indica que o processo HTTP está ativo, sem testar dependências externas.
  app.get("/health", async () => ({ status: "ok" }));

  // Regista as rotas do catálogo com o repositório fornecido pelo servidor.
  app.register(sourcesRoutes, { repository: options.sources });

  return app;
}
