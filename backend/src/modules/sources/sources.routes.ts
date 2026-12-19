import type { FastifyPluginAsync } from "fastify";
import type { SourceRepository } from "./source.types.js";
import { isPositiveSafeInteger } from "../../utils/validation.js";

/** Dependências injetadas nas rotas do catálogo de fontes. */
type SourcesRouteOptions = {
  repository: SourceRepository;
};

/** Rotas HTTP para consultar o catálogo de fontes educativas. */
const sourcesRoutes: FastifyPluginAsync<SourcesRouteOptions> = async (
  app,
  options,
) => {
  /** Devolve todas as fontes guardadas no repositório. */
  app.get("/api/sources", async () => ({
    data: await options.repository.list(),
  }));

  /** Valida o ID e devolve a fonte correspondente ou o erro apropriado. */
  app.get<{ Params: { id: string } }>(
    "/api/sources/:id",
    async (request, reply) => {
      /** Identificador numérico convertido a partir do parâmetro da rota. */
      const id = Number(request.params.id);
      if (!isPositiveSafeInteger(id)) {
        return reply.code(400).send({
          error: {
            code: "INVALID_SOURCE_ID",
            message: "O identificador da fonte tem de ser um inteiro positivo.",
          },
        });
      }

      /** Fonte educativa correspondente ao identificador validado. */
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
