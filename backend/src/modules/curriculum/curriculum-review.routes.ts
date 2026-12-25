import type { FastifyPluginAsync } from "fastify";
import {
  parseCurriculumContentFields,
  parseCurriculumExerciseFields,
  parseCurriculumQuestionDraft,
} from "./curriculum-draft.js";
import { CurriculumReviewConflictError } from "./curriculum-review.repository.js";
import type {
  CurriculumReviewAssessmentStatus,
  CurriculumReviewRepository,
  CurriculumReviewStatus,
} from "./curriculum-review.types.js";
import { requireTeacher } from "../auth/auth.routes.js";
import type { AuthRepository } from "../auth/auth.types.js";
import {
  isPositiveSafeInteger,
  isRecord,
  parsePositiveId,
} from "../../utils/validation.js";
import type { StreamingTextGenerationProvider } from "./ai/ai-provider.js";
import {
  parseTeacherReviewChatInput,
  streamTeacherReviewAI,
} from "./ai/teacher-review-chat.js";

const DEFAULT_REVIEW_PAGE_SIZE = 10;
const MAX_REVIEW_PAGE_SIZE = 100;
const reviewStatuses = new Set<CurriculumReviewStatus>([
  "pending",
  "validated",
  "adjustments_required",
  "rejected",
]);
const assessmentStatuses = new Set<CurriculumReviewAssessmentStatus>([
  "validated",
  "adjustments_required",
  "rejected",
]);

/** Lê um inteiro positivo de um parâmetro de paginação textual. */
function parsePageParameter(
  value: unknown,
  fallback: number,
): number | undefined {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return isPositiveSafeInteger(parsed) ? parsed : undefined;
}

/** Confirma um filtro de fila suportado pela API. */
function isReviewQueueFilter(
  value: unknown,
): value is CurriculumReviewStatus | "all" {
  return (
    value === "all" ||
    (typeof value === "string" &&
      reviewStatuses.has(value as CurriculumReviewStatus))
  );
}

/** Dependências injetadas nas rotas de revisão docente. */
type CurriculumReviewRouteOptions = {
  authRepository: AuthRepository;
  repository: CurriculumReviewRepository;
  aiProviders?: StreamingTextGenerationProvider[];
};

/** Rotas autenticadas de consulta e decisão sobre rascunhos curriculares. */
const curriculumReviewRoutes: FastifyPluginAsync<
  CurriculumReviewRouteOptions
> = async (app, options) => {
  /** Verificação docente partilhada pelas rotas de revisão. */
  const preHandler = requireTeacher(options.authRepository);

  app.post<{
    Params: { questionId: string };
    Body: unknown;
  }>(
    "/api/teacher/review/questions/:questionId/chat",
    { preHandler },
    async (request, reply) => {
      const questionId = parsePositiveId(request.params.questionId);
      if (questionId === undefined) {
        return reply.code(400).send({
          error: {
            code: "INVALID_QUESTION_ID",
            message: "O identificador da pergunta tem de ser positivo.",
          },
        });
      }

      if (!options.aiProviders?.length) {
        return reply.code(503).send({
          error: {
            code: "TEACHER_AI_CHAT_UNAVAILABLE",
            message: "O chat com IA não está configurado neste ambiente.",
          },
        });
      }

      let input: ReturnType<typeof parseTeacherReviewChatInput>;
      try {
        input = parseTeacherReviewChatInput(request.body);
      } catch (error) {
        if (!(error instanceof Error)) throw error;
        return reply.code(400).send({
          error: { code: "INVALID_TEACHER_AI_CHAT", message: error.message },
        });
      }

      const headers: Record<string, string | string[]> = {};
      for (const [name, value] of Object.entries(reply.getHeaders())) {
        if (typeof value === "number") {
          headers[name] = String(value);
        } else if (typeof value === "string") {
          headers[name] = value;
        } else if (
          Array.isArray(value) &&
          value.every((item): item is string => typeof item === "string")
        ) {
          headers[name] = value;
        }
      }
      Object.assign(headers, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });
      reply.hijack();
      reply.raw.writeHead(200, headers);
      reply.raw.write(": connected\n\n");

      const sendEvent = (event: string, data: unknown) => {
        if (!reply.raw.destroyed) {
          reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        }
      };

      try {
        await streamTeacherReviewAI(
          options.aiProviders,
          input,
          (chunk) => sendEvent("chunk", { text: chunk }),
          () => sendEvent("reset", {}),
        );
        sendEvent("done", {});
      } catch (error) {
        request.log.error({ err: error, questionId }, "Teacher AI chat failed");
        sendEvent("error", {
          code: "TEACHER_AI_CHAT_FAILED",
          message: "A IA não conseguiu responder. Tenta novamente.",
        });
      } finally {
        if (!reply.raw.destroyed) reply.raw.end();
      }

      return reply;
    },
  );

  app.get<{
    Querystring: {
      page?: string;
      pageSize?: string;
      status?: string;
      search?: string;
    };
  }>(
    "/api/teacher/review-queue",
    { preHandler },
    async (request, reply) => {
      /** Parâmetros de página recebidos pela API, com valores predefinidos. */
      const query = request.query as {
        page?: unknown;
        pageSize?: unknown;
        status?: unknown;
        search?: unknown;
      };
      const page = parsePageParameter(query.page, 1);
      const pageSize = parsePageParameter(
        query.pageSize,
        DEFAULT_REVIEW_PAGE_SIZE,
      );
      const status = query.status ?? "all";
      const search =
        typeof query.search === "string" ? query.search.trim() : "";

      if (
        page === undefined ||
        pageSize === undefined ||
        pageSize > MAX_REVIEW_PAGE_SIZE ||
        !Number.isSafeInteger((page - 1) * pageSize) ||
        !isReviewQueueFilter(status) ||
        (query.search !== undefined && typeof query.search !== "string") ||
        search.length > 120
      ) {
        return reply.code(400).send({
          error: {
            code: "INVALID_REVIEW_QUEUE_FILTER",
            message:
              "Indica uma página positiva, um pageSize entre 1 e 100 e um estado de revisão válido.",
          },
        });
      }

      return {
        data: await options.repository.list({
          page,
          pageSize,
          status,
          search,
        }),
      };
    },
  );

  app.get<{
    Params: { questionId: string };
  }>(
    "/api/teacher/review/questions/:questionId/history",
    { preHandler },
    async (request, reply) => {
      const questionId = parsePositiveId(request.params.questionId);
      if (questionId === undefined) {
        return reply.code(400).send({
          error: {
            code: "INVALID_QUESTION_ID",
            message: "O identificador da pergunta tem de ser positivo.",
          },
        });
      }

      const history = await options.repository.listHistory(questionId);
      if (history === null) {
        return reply.code(404).send({
          error: {
            code: "REVIEW_QUESTION_NOT_FOUND",
            message: "A pergunta não existe na fila de revisão.",
          },
        });
      }
      return { data: history };
    },
  );

  app.post<{
    Params: { questionId: string };
    Body: unknown;
  }>(
    "/api/teacher/review/questions/:questionId/assessment",
    { preHandler },
    async (request, reply) => {
      const questionId = parsePositiveId(request.params.questionId);
      if (questionId === undefined) {
        return reply.code(400).send({
          error: {
            code: "INVALID_QUESTION_ID",
            message: "O identificador da pergunta tem de ser positivo.",
          },
        });
      }

      const body = request.body;
      const status =
        isRecord(body) &&
        typeof body.status === "string" &&
        assessmentStatuses.has(
          body.status as CurriculumReviewAssessmentStatus,
        )
          ? (body.status as CurriculumReviewAssessmentStatus)
          : undefined;
      const observations =
        isRecord(body) && body.observations !== undefined
          ? body.observations
          : null;
      if (
        !status ||
        (observations !== null &&
          (typeof observations !== "string" || observations.length > 2000))
      ) {
        return reply.code(400).send({
          error: {
            code: "INVALID_QUESTION_ASSESSMENT",
            message:
              "Indica uma decisão válida e observações opcionais até 2000 caracteres.",
          },
        });
      }

      const teacherId = parsePositiveId(request.user.sub);
      if (teacherId === undefined) {
        return reply.code(401).send({
          error: {
            code: "UNAUTHORIZED",
            message: "O token de autenticação é inválido.",
          },
        });
      }

      const assessment = await options.repository.saveAssessment(
        questionId,
        teacherId,
        status,
        typeof observations === "string" ? observations.trim() || null : null,
      );
      if (assessment === null) {
        return reply.code(404).send({
          error: {
            code: "REVIEW_QUESTION_NOT_FOUND",
            message: "A pergunta não existe na fila de revisão.",
          },
        });
      }

      return { data: assessment };
    },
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
        !contentIds.every(isPositiveSafeInteger) ||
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
