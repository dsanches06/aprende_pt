import type { FastifyPluginAsync } from "fastify";
import { requireTeacher } from "../auth/auth.routes.js";
import type { AuthRepository } from "../auth/auth.types.js";
import { AIConfigurationError, AIProviderError } from "../curriculum/ai/errors.js";
import type { JsonGenerationProvider } from "../curriculum/ai/ai-provider.js";
import { isRecord, parsePositiveId } from "../../utils/validation.js";
import {
  hasValidCurriculumSelection,
  hasValidLearningObjectiveSelection,
  parseCreateStudyPlanInput,
  parseStudyPlanHeader,
  parseTopicSelections,
  parseUpdateStudyPlanInput,
} from "./study-plan-input.js";
import { suggestStudyPlanSchedule } from "./study-plan-ai.js";
import type { StudyPlanRepository } from "./study-plans.types.js";

type StudyPlanRouteOptions = {
  authRepository: AuthRepository;
  repository: StudyPlanRepository;
  aiProviders?: JsonGenerationProvider[];
};

const studyPlanRoutes: FastifyPluginAsync<StudyPlanRouteOptions> = async (
  app,
  options,
) => {
  const preHandler = requireTeacher(options.authRepository);

  app.get(
    "/api/teacher/study-plans/catalog",
    { preHandler },
    async () => ({
      data: await options.repository.listCurriculum(),
    }),
  );

  app.get(
    "/api/teacher/study-plans/competencies",
    { preHandler },
    async () => ({
      data: await options.repository.listCompetencies(),
    }),
  );

  app.get<{
    Querystring: { schoolYearId?: string };
  }>(
    "/api/teacher/study-plans/students",
    { preHandler },
    async (request, reply) => {
      const schoolYearId = parsePositiveId(request.query.schoolYearId ?? "");
      if (schoolYearId === undefined) {
        return reply.code(400).send({
          error: {
            code: "INVALID_SCHOOL_YEAR_ID",
            message: "Indica o ano escolar para carregar os alunos.",
          },
        });
      }
      return {
        data: await options.repository.listStudents(schoolYearId),
      };
    },
  );

  app.get(
    "/api/teacher/study-plans",
    { preHandler },
    async (request, reply) => {
      const teacherId = parsePositiveId(request.user.sub);
      if (teacherId === undefined) {
        return reply.code(401).send({
          error: {
            code: "UNAUTHORIZED",
            message: "O token de autenticação é inválido.",
          },
        });
      }
      return { data: await options.repository.listPlans(teacherId) };
    },
  );

  app.post<{
    Body: unknown;
  }>(
    "/api/teacher/study-plans/schedule-suggestions",
    { preHandler },
    async (request, reply) => {
      if (!options.aiProviders?.length) {
        return reply.code(503).send({
          error: {
            code: "STUDY_PLAN_AI_UNAVAILABLE",
            message: "A sugestão por IA não está configurada neste ambiente.",
          },
        });
      }

      const header = parseStudyPlanHeader(request.body);
      const selections = isRecord(request.body)
        ? parseTopicSelections(request.body.topicSelections)
        : undefined;
      if (!header || !selections) {
        return reply.code(400).send({
          error: {
            code: "INVALID_STUDY_PLAN_SCHEDULE_REQUEST",
            message: "Confirma os dados do plano e os temas selecionados.",
          },
        });
      }

      const curriculum = await options.repository.listCurriculum();
      if (
        !hasValidCurriculumSelection(
          curriculum,
          header.subjectId,
          selections,
        )
      ) {
        return reply.code(400).send({
          error: {
            code: "INVALID_STUDY_PLAN_CURRICULUM",
            message: "Os temas e subtemas têm de pertencer à disciplina selecionada.",
          },
        });
      }
      const subject = curriculum
        .flatMap((year) => year.subjects)
        .find((item) => item.id === header.subjectId);
      if (!subject) {
        return reply.code(400).send({
          error: {
            code: "INVALID_STUDY_PLAN_SUBJECT",
            message: "A disciplina selecionada já não está disponível.",
          },
        });
      }

      const selectedTopics = selections.map((selection) => {
        const topic = subject.topics.find(
          (item) => item.id === selection.topicId,
        );
        if (!topic) {
          throw new Error("O tema curricular desapareceu após a validação.");
        }
        return {
          id: topic.id,
          name: topic.name,
          subtopics: selection.subtopicIds.map((id) => {
            const subtopic = topic.subtopics.find((item) => item.id === id);
            if (!subtopic) {
              throw new Error("O subtema curricular desapareceu após a validação.");
            }
            return { id: subtopic.id, name: subtopic.name };
          }),
        };
      });

      try {
        const suggestions = await suggestStudyPlanSchedule(options.aiProviders, {
          title: header.title,
          goal: header.goal,
          purpose: header.purpose,
          durationWeeks: header.durationWeeks,
          subject: subject.name,
          startDate: header.startDate,
          endDate: header.endDate,
          topicSelections: selections,
          selectedTopics,
        });
        return {
          data: suggestions.map((session) => {
            const date = new Date(
              Date.parse(`${header.startDate}T00:00:00.000Z`) +
                session.dayOffset * 86_400_000,
            )
              .toISOString()
              .slice(0, 10);
            return {
              topicId: session.topicId,
              subtopicId: session.subtopicId,
              title: session.title,
              description: session.description,
              date,
              durationMinutes: session.durationMinutes,
            };
          }),
        };
      } catch (error) {
        request.log.error(
          { err: error, subjectId: header.subjectId },
          "Study plan schedule generation failed",
        );
        if (error instanceof AIConfigurationError) {
          return reply.code(503).send({
            error: {
              code: "STUDY_PLAN_AI_UNAVAILABLE",
              message: "A sugestão por IA não está configurada neste ambiente.",
            },
          });
        }
        if (error instanceof AIProviderError) {
          return reply.code(502).send({
            error: {
              code: "STUDY_PLAN_AI_FAILED",
              message:
                "Não foi possível sugerir a organização. Revê os dados ou tenta novamente.",
            },
          });
        }
        throw error;
      }
    },
  );

  app.post<{
    Body: unknown;
  }>(
    "/api/teacher/study-plans",
    { preHandler },
    async (request, reply) => {
      const teacherId = parsePositiveId(request.user.sub);
      if (teacherId === undefined) {
        return reply.code(401).send({
          error: {
            code: "UNAUTHORIZED",
            message: "O token de autenticação é inválido.",
          },
        });
      }

      const input = parseCreateStudyPlanInput(request.body);
      if (!input) {
        return reply.code(400).send({
          error: {
            code: "INVALID_STUDY_PLAN",
            message: "Confirma os campos do plano e a organização semanal.",
          },
        });
      }

      const curriculum = await options.repository.listCurriculum();
      if (
        !hasValidCurriculumSelection(
          curriculum,
          input.subjectId,
          input.topicSelections,
        )
      ) {
        return reply.code(400).send({
          error: {
            code: "INVALID_STUDY_PLAN_CURRICULUM",
            message: "Os temas e subtemas têm de pertencer à disciplina selecionada.",
          },
        });
      }
      if (
        !hasValidLearningObjectiveSelection(
          curriculum,
          input.subjectId,
          input.topicSelections,
          input.learningObjectiveIds,
        )
      ) {
        return reply.code(400).send({
          error: {
            code: "INVALID_STUDY_PLAN_OBJECTIVE",
            message:
              "As competências têm de pertencer aos subtemas selecionados.",
          },
        });
      }

      const plan = await options.repository.create(teacherId, input);
      if (!plan) {
        return reply.code(400).send({
          error: {
            code: "INVALID_STUDY_PLAN_REFERENCES",
            message:
              "A disciplina, os conteúdos, os recursos ou os alunos selecionados já não estão disponíveis.",
          },
        });
      }
      return reply.code(201).send({ data: plan });
    },
  );

  app.put<{
    Params: { planId: string };
    Body: unknown;
  }>(
    "/api/teacher/study-plans/:planId",
    { preHandler },
    async (request, reply) => {
      const teacherId = parsePositiveId(request.user.sub);
      const planId = parsePositiveId(request.params.planId);
      if (teacherId === undefined) {
        return reply.code(401).send({
          error: {
            code: "UNAUTHORIZED",
            message: "O token de autenticação é inválido.",
          },
        });
      }
      if (planId === undefined) {
        return reply.code(400).send({
          error: {
            code: "INVALID_STUDY_PLAN_ID",
            message: "O identificador do plano tem de ser positivo.",
          },
        });
      }

      const input = parseUpdateStudyPlanInput(request.body);
      if (!input) {
        return reply.code(400).send({
          error: {
            code: "INVALID_STUDY_PLAN",
            message: "Confirma os campos do plano e a organização semanal.",
          },
        });
      }

      const plan = await options.repository.findById(teacherId, planId);
      if (!plan) {
        return reply.code(404).send({
          error: {
            code: "STUDY_PLAN_NOT_FOUND",
            message: "O plano de estudo não foi encontrado.",
          },
        });
      }

      if (plan.status !== "draft" && plan.status !== "active") {
        return reply.code(409).send({
          error: {
            code: "STUDY_PLAN_NOT_EDITABLE",
            message: "Só é possível editar planos ativos ou rascunhos.",
          },
        });
      }

      const curriculum = await options.repository.listCurriculum();
      if (
        !hasValidCurriculumSelection(
          curriculum,
          input.subjectId,
          input.topicSelections,
        )
      ) {
        return reply.code(400).send({
          error: {
            code: "INVALID_STUDY_PLAN_CURRICULUM",
            message: "Os temas e subtemas têm de pertencer à disciplina selecionada.",
          },
        });
      }
      if (
        !hasValidLearningObjectiveSelection(
          curriculum,
          input.subjectId,
          input.topicSelections,
          input.learningObjectiveIds,
        )
      ) {
        return reply.code(400).send({
          error: {
            code: "INVALID_STUDY_PLAN_OBJECTIVE",
            message:
              "As competências têm de pertencer aos subtemas selecionados.",
          },
        });
      }

      const result = await options.repository.update(
        teacherId,
        planId,
        input,
      );
      if (result.kind === "not_found") {
        return reply.code(404).send({
          error: {
            code: "STUDY_PLAN_NOT_FOUND",
            message: "O plano de estudo não foi encontrado.",
          },
        });
      }
      if (result.kind === "not_editable") {
        return reply.code(409).send({
          error: {
            code: "STUDY_PLAN_NOT_EDITABLE",
            message: "Só é possível editar planos ativos ou rascunhos.",
          },
        });
      }
      if (result.kind === "invalid_references") {
        return reply.code(400).send({
          error: {
            code: "INVALID_STUDY_PLAN_REFERENCES",
            message:
              "A disciplina, os conteúdos, os recursos ou os alunos selecionados já não estão disponíveis.",
          },
        });
      }
      if (result.kind === "protected_sessions") {
        return reply.code(409).send({
          error: {
            code: "STUDY_PLAN_SESSIONS_IN_PROGRESS",
            message:
              "Não é possível remover sessões que já foram iniciadas, concluídas ou canceladas.",
          },
        });
      }
      return { data: result.plan };
    },
  );

  app.get<{
    Params: { planId: string };
  }>(
    "/api/teacher/study-plans/:planId",
    { preHandler },
    async (request, reply) => {
      const teacherId = parsePositiveId(request.user.sub);
      const planId = parsePositiveId(request.params.planId);
      if (teacherId === undefined) {
        return reply.code(401).send({
          error: {
            code: "UNAUTHORIZED",
            message: "O token de autenticação é inválido.",
          },
        });
      }
      if (planId === undefined) {
        return reply.code(400).send({
          error: {
            code: "INVALID_STUDY_PLAN_ID",
            message: "O identificador do plano tem de ser positivo.",
          },
        });
      }
      const plan = await options.repository.findById(teacherId, planId);
      if (!plan) {
        return reply.code(404).send({
          error: {
            code: "STUDY_PLAN_NOT_FOUND",
            message: "O plano de estudo não foi encontrado.",
          },
        });
      }
      return { data: plan };
    },
  );
};

export default studyPlanRoutes;
