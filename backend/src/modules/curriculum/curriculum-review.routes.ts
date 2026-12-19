import type { FastifyPluginAsync } from "fastify";
import {
  parseCurriculumContentFields,
  parseCurriculumExerciseFields,
  parseCurriculumQuestionDraft,
} from "./curriculum-draft.js";
import { CurriculumReviewConflictError } from "./curriculum-review.repository.js";
import type { CurriculumReviewRepository } from "./curriculum-review.types.js";
import { requireTeacher } from "../auth/auth.routes.js";
import type { AuthRepository } from "../auth/auth.types.js";

/** Dependências injetadas nas rotas de revisão docente. */
type CurriculumReviewRouteOptions = {
  authRepository: AuthRepository;
  repository: CurriculumReviewRepository;
};

/** Converte parâmetros de rota em IDs positivos válidos. */
function parsePositiveId(value: string): number | undefined {
  /** Valor numérico convertido a partir do parâmetro recebido. */
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

/** Rotas autenticadas de consulta e decisão sobre rascunhos curriculares. */
const curriculumReviewRoutes: FastifyPluginAsync<
  CurriculumReviewRouteOptions
> = async (app, options) => {
  /** Verificação docente partilhada pelas rotas de revisão. */
  const preHandler = requireTeacher(options.authRepository);

  app.get(
    "/api/teacher/review-queue",
    { preHandler },
    async () => ({ data: await options.repository.list() }),
  );

  app.patch<{
    Params: { contentId: string };
    Body: unknown;
  }>(
    "/api/teacher/review/:contentId",
    { preHandler },
    async (request, reply) => {
      /** Identificador do conteúdo validado a partir dos parâmetros da rota. */
      const contentId = parsePositiveId(request.params.contentId);
      if (contentId === undefined) {
        return reply.code(400).send({
          error: {
            code: "INVALID_CONTENT_ID",
            message: "O identificador do conteúdo tem de ser positivo.",
          },
        });
      }

      let content;
      try {
        content = parseCurriculumContentFields(request.body);
      } catch (error) {
        if (!(error instanceof Error)) {
          throw error;
        }
        return reply.code(400).send({
          error: { code: "INVALID_CONTENT", message: error.message },
        });
      }

      /** Indica se o conteúdo continuava disponível para edição. */
      const updated = await options.repository.updateContent(
        contentId,
        content,
      );
      if (!updated) {
        return reply.code(404).send({
          error: {
            code: "REVIEW_CONTENT_NOT_FOUND",
            message: "O conteúdo não existe ou já foi revisto.",
          },
        });
      }

      return { data: { id: contentId, updated: true } };
    },
  );

  app.patch<{
    Params: { contentId: string; exerciseId: string };
    Body: unknown;
  }>(
    "/api/teacher/review/:contentId/exercises/:exerciseId",
    { preHandler },
    async (request, reply) => {
      /** Identificador do conteúdo validado a partir dos parâmetros da rota. */
      const contentId = parsePositiveId(request.params.contentId);
      /** Identificador do exercício validado a partir dos parâmetros da rota. */
      const exerciseId = parsePositiveId(request.params.exerciseId);
      if (contentId === undefined || exerciseId === undefined) {
        return reply.code(400).send({
          error: {
            code: "INVALID_REVIEW_ID",
            message: "Os identificadores do conteúdo e do exercício têm de ser positivos.",
          },
        });
      }

      let exercise;
      try {
        exercise = parseCurriculumExerciseFields(
          request.body,
          `exercise[${exerciseId}]`,
        );
      } catch (error) {
        if (!(error instanceof Error)) {
          throw error;
        }
        return reply.code(400).send({
          error: { code: "INVALID_EXERCISE", message: error.message },
        });
      }

      /** Indica se o exercício continuava disponível para edição. */
      const updated = await options.repository.updateExercise(
        contentId,
        exerciseId,
        exercise,
      );
      if (!updated) {
        return reply.code(404).send({
          error: {
            code: "REVIEW_EXERCISE_NOT_FOUND",
            message: "O exercício não existe neste rascunho ou já foi revisto.",
          },
        });
      }

      return { data: { id: exerciseId, updated: true } };
    },
  );

  app.patch<{
    Params: { contentId: string; questionId: string };
    Body: unknown;
  }>(
    "/api/teacher/review/:contentId/questions/:questionId",
    { preHandler },
    async (request, reply) => {
      /** Identificador do conteúdo validado a partir dos parâmetros da rota. */
      const contentId = parsePositiveId(request.params.contentId);
      /** Identificador da pergunta validado a partir dos parâmetros da rota. */
      const questionId = parsePositiveId(request.params.questionId);
      if (contentId === undefined || questionId === undefined) {
        return reply.code(400).send({
          error: {
            code: "INVALID_REVIEW_ID",
            message: "Os identificadores do conteúdo e da pergunta têm de ser positivos.",
          },
        });
      }

      let question;
      try {
        question = parseCurriculumQuestionDraft(
          request.body,
          `question[${questionId}]`,
        );
      } catch (error) {
        if (!(error instanceof Error)) {
          throw error;
        }
        return reply.code(400).send({
          error: { code: "INVALID_QUESTION", message: error.message },
        });
      }

      /** Indica se a pergunta continuava disponível para edição. */
      const updated = await options.repository.updateQuestion(
        contentId,
        questionId,
        question,
      );
      if (!updated) {
        return reply.code(404).send({
          error: {
            code: "REVIEW_QUESTION_NOT_FOUND",
            message: "A pergunta não existe neste rascunho ou já foi revisto.",
          },
        });
      }

      return { data: { id: questionId, updated: true } };
    },
  );

  app.post<{
    Body: { contentIds?: unknown; decision?: unknown };
  }>(
    "/api/teacher/review/decisions",
    { preHandler },
    async (request, reply) => {
      /** Conteúdos selecionados e decisão de revisão recebidos no pedido. */
      const { contentIds, decision } = request.body ?? {};
      if (
        !Array.isArray(contentIds) ||
        contentIds.length === 0 ||
        contentIds.length > 50 ||
        !contentIds.every(
          (id) => typeof id === "number" && Number.isSafeInteger(id) && id > 0,
        ) ||
        new Set(contentIds).size !== contentIds.length ||
        (decision !== "approve" && decision !== "reject")
      ) {
        return reply.code(400).send({
          error: {
            code: "INVALID_REVIEW_DECISION",
            message:
              "Indica 1 a 50 conteúdos únicos e uma decisão approve ou reject.",
          },
        });
      }

      try {
        await options.repository.decide(contentIds, decision);
      } catch (error) {
        if (error instanceof CurriculumReviewConflictError) {
          return reply.code(409).send({
            error: {
              code: "REVIEW_CONFLICT",
              message: error.message,
            },
          });
        }
        throw error;
      }

      return {
        data: {
          contentIds,
          decision,
          updated: contentIds.length,
        },
      };
    },
  );
};

export default curriculumReviewRoutes;
