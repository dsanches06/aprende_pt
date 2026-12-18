import Fastify from "fastify";
import sourcesRoutes from "./modules/sources/sources.routes.js";
import type { SourceRepository } from "./modules/sources/source.types.js";

type BuildAppOptions = {
  logger?: boolean;
  sources: SourceRepository;
};

export function buildApp(options: BuildAppOptions) {
  const app = Fastify({ logger: options.logger ?? false });

  app.get("/health", async () => ({ status: "ok" }));
  app.register(sourcesRoutes, { repository: options.sources });

  return app;
}
