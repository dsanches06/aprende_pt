import type { FastifyPluginAsync, FastifyReply } from "fastify";
import { requireStudent } from "../auth/auth.routes.js";
import type { AuthRepository } from "../auth/auth.types.js";
import { InvalidStudentSubmissionError } from "./student-learning.types.js";
import type {
  StudentAnswerInput,
  StudentLearningRepository,
} from "./student-learning.types.js";
import type { StudentProfileRepository } from "./student-profile.types.js";
import {
  isPositiveSafeInteger,
  isRecord,
  parsePositiveId,
} from "../../utils/validation.js";

/** Repositórios necessários para autenticar e consultar dados do aluno. */
type StudentLearningRouteOptions = {
  authRepository: AuthRepository;
  profileRepository: StudentProfileRepository;
  repository: StudentLearningRepository;
};

/** Envia a resposta de erro quando o aluno ainda não concluiu o perfil. */
function profileRequired(reply: FastifyReply) {
  return reply.code(409).send({
    error: {
      code: "STUDENT_PROFILE_REQUIRED",
      message: "Preenche o perfil escolar antes de aceder aos conteúdos.",
    },
  });
}

/** Valida as respostas submetidas e rejeita entradas inválidas ou repetidas. */
function parseAnswers(body: unknown): StudentAnswerInput[] | undefined {
  if (
    !isRecord(body) ||
    !Array.isArray(body.answers) ||
    body.answers.length < 1 ||
    body.answers.length > 100
  ) {
    return undefined;
  }

  /** Respostas validadas que serão enviadas ao repositório. */
  const answers: StudentAnswerInput[] = [];
  /** Identificadores usados para rejeitar perguntas repetidas. */
  const questionIds = new Set<number>();
  /** Percorre cada resposta recebida para validar o seu formato e conteúdo. */
  for (const value of body.answers) {
    if (!isRecord(value)) {
      return undefined;
    }

    /** Campos da resposta atualmente validada. */
    const { questionId, answer } = value;
    if (
      !isPositiveSafeInteger(questionId) ||
      questionIds.has(questionId) ||
      (typeof answer !== "string" && typeof answer !== "boolean") ||
      (typeof answer === "string" &&
        (answer.trim().length === 0 || answer.length > 10_000))
    ) {
      return undefined;
    }

    questionIds.add(questionId);
    answers.push({ questionId, answer });
  }
  return answers;
}

/** Rotas de conteúdos publicados, exercícios e tentativas do aluno. */
const studentLearningRoutes: FastifyPluginAsync<
  StudentLearningRouteOptions
> = async (app, options) => {
  /** Verificação de autenticação partilhada pelas rotas do módulo. */
  const preHandler = requireStudent(options.authRepository);

  app.get(
    "/api/student/contents",
    { preHandler },
    async (request, reply) => {
      /** Perfil necessário para limitar conteúdos ao ano escolar do aluno. */
      const profile = await options.profileRepository.findByUserId(
        Number(request.user.sub),
      );
      if (!profile) {
        return profileRequired(reply);
      }

      return {
        data: await options.repository.listPublishedContents(
          profile.schoolYear.id,
        ),
      };
    },
  );

  app.get(
    "/api/student/progress",
    { preHandler },
    async (request, reply) => {
      /** Identificador da conta autenticada. */
      const userId = Number(request.user.sub);
      /** Perfil usado para limitar o progresso ao ano escolar do aluno. */
      const profile = await options.profileRepository.findByUserId(userId);
      if (!profile) {
        return profileRequired(reply);
      }

      return {
        data: await options.repository.listProgress(
          userId,
          profile.schoolYear.id,
        ),
      };
    },
  );

  app.get<{
    Params: { exerciseId: string };
  }>(
    "/api/student/exercises/:exerciseId",
    { preHandler },
    async (request, reply) => {
      /** Identificador numérico validado a partir dos parâmetros do pedido. */
      const exerciseId = parsePositiveId(request.params.exerciseId);
      if (exerciseId === undefined) {
        return reply.code(400).send({
          error: {
            code: "INVALID_EXERCISE_ID",
            message: "O identificador do exercício tem de ser positivo.",
          },
        });
      }

      /** Perfil necessário para confirmar o ano escolar autorizado. */
      const profile = await options.profileRepository.findByUserId(
        Number(request.user.sub),
      );
      if (!profile) {
        return profileRequired(reply);
      }

      /** Exercício publicado e visível para o ano escolar do aluno. */
      const exercise = await options.repository.findPublishedExercise(
        profile.schoolYear.id,
        exerciseId,
      );
      if (!exercise) {
        return reply.code(404).send({
          error: {
            code: "STUDENT_EXERCISE_NOT_FOUND",
            message:
              "O exercício não existe ou não está publicado para este aluno.",
          },
        });
      }

      return { data: exercise };
    },
  );

  app.get<{
    Params: { exerciseId: string };
  }>(
    "/api/student/exercises/:exerciseId/attempts",
    { preHandler },
    async (request, reply) => {
      /** Identificador numérico validado a partir dos parâmetros do pedido. */
      const exerciseId = parsePositiveId(request.params.exerciseId);
      if (exerciseId === undefined) {
        return reply.code(400).send({
          error: {
            code: "INVALID_EXERCISE_ID",
            message: "O identificador do exercício tem de ser positivo.",
          },
        });
      }

      /** Identificador da conta autenticada. */
      const userId = Number(request.user.sub);
      /** Perfil necessário para confirmar o ano escolar autorizado. */
      const profile = await options.profileRepository.findByUserId(userId);
      if (!profile) {
        return profileRequired(reply);
      }

      return {
        data: await options.repository.listAttempts(
          userId,
          profile.schoolYear.id,
          exerciseId,
        ),
      };
    },
  );

  app.post<{
    Params: { exerciseId: string };
    Body: unknown;
  }>(
    "/api/student/exercises/:exerciseId/attempts",
    { preHandler },
    async (request, reply) => {
      /** Identificador numérico validado a partir dos parâmetros do pedido. */
      const exerciseId = parsePositiveId(request.params.exerciseId);
      if (exerciseId === undefined) {
        return reply.code(400).send({
          error: {
            code: "INVALID_EXERCISE_ID",
            message: "O identificador do exercício tem de ser positivo.",
          },
        });
      }

      /** Respostas validadas antes de consultar ou persistir a tentativa. */
      const answers = parseAnswers(request.body);
      if (!answers) {
        return reply.code(400).send({
          error: {
            code: "INVALID_STUDENT_ANSWERS",
            message:
              "Envia entre 1 e 100 respostas válidas, sem perguntas repetidas.",
          },
        });
      }

      /** Identificador da conta autenticada. */
      const userId = Number(request.user.sub);
      /** Perfil necessário para confirmar o ano escolar autorizado. */
      const profile = await options.profileRepository.findByUserId(userId);
      if (!profile) {
        return profileRequired(reply);
      }

      try {
        /** Resultado da tentativa criada para o exercício publicado. */
        const attempt = await options.repository.submitAttempt(
          userId,
          profile.schoolYear.id,
          exerciseId,
          answers,
        );
        if (!attempt) {
          return reply.code(404).send({
            error: {
              code: "STUDENT_EXERCISE_NOT_FOUND",
              message:
                "O exercício não existe ou não está publicado para este aluno.",
            },
          });
        }
        return { data: attempt };
      } catch (error) {
        if (!(error instanceof InvalidStudentSubmissionError)) {
          throw error;
        }
        return reply.code(400).send({
          error: {
            code: "INVALID_STUDENT_ANSWERS",
            message: error.message,
          },
        });
      }
    },
  );
};

export default studentLearningRoutes;
