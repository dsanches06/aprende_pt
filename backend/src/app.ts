import Fastify from "fastify";
import { educationalSources } from "./sources.js";

export function buildApp(options: { logger?: boolean } = {}) {
  const app = Fastify({ logger: options.logger ?? false });

  app.get("/health", async () => ({ status: "ok" }));

  app.get("/api/v1/sources", async () => ({
    data: educationalSources,
  }));

  app.get<{ Params: { slug: string } }>(
    "/api/v1/sources/:slug",
    async (request, reply) => {
      const source = educationalSources.find(
        (candidate) => candidate.slug === request.params.slug,
      );

      if (!source) {
        return reply.code(404).send({
          error: {
            code: "SOURCE_NOT_FOUND",
            message: "A fonte educativa solicitada não foi encontrada.",
          },
        });
      }

      return { data: source };
    },
  );

  return app;
}
