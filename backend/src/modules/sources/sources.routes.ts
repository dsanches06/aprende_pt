import type { FastifyPluginAsync } from "fastify";
import type { SourceRepository } from "./source.types.js";

type SourcesRouteOptions = {
  repository: SourceRepository;
};

const sourcesRoutes: FastifyPluginAsync<SourcesRouteOptions> = async (
  app,
  options,
) => {
  app.get("/api/sources", async () => ({
    data: await options.repository.list(),
  }));

  app.get<{ Params: { id: string } }>(
    "/api/sources/:id",
    async (request, reply) => {
      const id = Number(request.params.id);
      if (!Number.isSafeInteger(id) || id < 1) {
        return reply.code(400).send({
          error: {
            code: "INVALID_SOURCE_ID",
            message: "O identificador da fonte tem de ser um inteiro positivo.",
          },
        });
      }

      const source = await options.repository.findById(id);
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
};

export default sourcesRoutes;
