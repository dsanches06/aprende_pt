import type { FastifyPluginAsync } from "fastify";
import { requireStudent } from "../auth/auth.routes.js";
import type { AuthRepository } from "../auth/auth.types.js";
import type {
  StudentProfileInput,
  StudentProfileRepository,
} from "./student-profile.types.js";

/** Repositórios necessários para autenticar e persistir o perfil do aluno. */
type StudentProfileRouteOptions = {
  authRepository: AuthRepository;
  repository: StudentProfileRepository;
};

/** Confirma que o valor é um objeto simples e não um array. */
function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Rotas autenticadas de consulta e atualização do perfil académico do aluno. */
const studentProfileRoutes: FastifyPluginAsync<
  StudentProfileRouteOptions
> = async (app, options) => {
  /** Verificação de autenticação partilhada pelas rotas do módulo. */
  const preHandler = requireStudent(options.authRepository);

  app.get(
    "/api/student/school-years",
    { preHandler },
    async () => ({ data: await options.repository.listSchoolYears() }),
  );

  app.get(
    "/api/student/profile",
    { preHandler },
    async (request) => ({
      data: await options.repository.findByUserId(Number(request.user.sub)),
    }),
  );

  app.put<{
    Body: {
      schoolYearId?: unknown;
      academicGoal?: unknown;
      learningPreferences?: unknown;
    };
  }>(
    "/api/student/profile",
    { preHandler },
    async (request, reply) => {
      /** Campos editáveis recebidos para criar ou atualizar o perfil. */
      const {
        schoolYearId,
        academicGoal,
        learningPreferences,
      } = request.body ?? {};
      if (
        typeof schoolYearId !== "number" ||
        !Number.isSafeInteger(schoolYearId) ||
        schoolYearId < 1 ||
        (academicGoal !== undefined &&
          academicGoal !== null &&
          (typeof academicGoal !== "string" || academicGoal.length > 2000)) ||
        (learningPreferences !== undefined &&
          learningPreferences !== null &&
          !isObjectRecord(learningPreferences))
      ) {
        return reply.code(400).send({
          error: {
            code: "INVALID_STUDENT_PROFILE",
            message: "Indica um ano escolar válido e dados de perfil compatíveis.",
          },
        });
      }

      /** Dados normalizados para persistência do perfil académico. */
      const profileInput: StudentProfileInput = {
        schoolYearId,
        academicGoal:
          typeof academicGoal === "string" && academicGoal.trim().length > 0
            ? academicGoal.trim()
            : null,
        learningPreferences: isObjectRecord(learningPreferences)
          ? learningPreferences
          : null,
      };
      /** Perfil atualizado ou inexistente quando o ano escolar não é válido. */
      const profile = await options.repository.save(
        Number(request.user.sub),
        profileInput,
      );
      if (!profile) {
        return reply.code(404).send({
          error: {
            code: "SCHOOL_YEAR_NOT_FOUND",
            message: "O ano escolar indicado não existe.",
          },
        });
      }

      return { data: profile };
    },
  );
};

export default studentProfileRoutes;
