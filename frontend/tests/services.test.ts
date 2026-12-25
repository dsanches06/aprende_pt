import { afterEach, describe, expect, it, vi } from "vitest";
import { authService } from "../src/services/authService";
import { curriculumReviewService } from "../src/services/curriculumReviewService";
import { sourcesService } from "../src/services/sourcesService";
import { studentLearningService } from "../src/services/studentLearningService";
import { studentProfileService } from "../src/services/studentProfileService";
import { studyPlanService } from "../src/services/studyPlanService";

/** Cria uma resposta JSON com o envelope de sucesso usado pela API. */
function jsonResponse(data: unknown): Response {
  return new Response(JSON.stringify({ data }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

/** Substitui fetch por uma sequência de respostas para testar os serviços. */
function mockApiResponses(...data: unknown[]) {
  /** Pedido fetch simulado com respostas correspondentes às chamadas. */
  const fetchMock = vi.fn<typeof fetch>();
  for (const responseData of data) {
    fetchMock.mockResolvedValueOnce(jsonResponse(responseData));
  }
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** Devolve o caminho da API a partir do URL completo enviado por fetch. */
function requestPath(url: RequestInfo | URL): string {
  return new URL(String(url)).pathname;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("serviços da API", () => {
  it("envia credenciais e consulta a sessão através do serviço de autenticação", async () => {
    /** Sessão simulada devolvida pelo login e pelo registo. */
    const session = {
      token: "session-token",
      user: {
        id: 12,
        name: "Ana Silva",
        email: "ana@example.pt",
        userType: "student" as const,
      },
    };
    /** Conta pública devolvida pela consulta da sessão atual. */
    const user = session.user;
    /** Respostas para login, registo e consulta do utilizador autenticado. */
    const fetchMock = mockApiResponses(session, session, user);
    const registration = {
      name: "Ana Silva",
      email: "ana@example.pt",
      password: "password123",
    };

    await expect(
      authService.login(registration.email, registration.password),
    ).resolves.toEqual(session);
    await expect(authService.registerStudent(registration)).resolves.toEqual(
      session,
    );
    await expect(authService.getCurrentUser(session.token)).resolves.toEqual(
      user,
    );

    expect(fetchMock.mock.calls.map(([url]) => requestPath(url))).toEqual([
      "/api/auth/login",
      "/api/auth/register",
      "/api/auth/me",
    ]);
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify({
        email: registration.email,
        password: registration.password,
      }),
    );
    expect(fetchMock.mock.calls[1]?.[1]?.body).toBe(
      JSON.stringify(registration),
    );
    expect(fetchMock.mock.calls[2]?.[1]?.headers).toMatchObject({
      Authorization: `Bearer ${session.token}`,
    });
  });

  it("usa os endpoints autenticados do perfil escolar", async () => {
    /** Perfil usado como resposta da leitura e da atualização. */
    const profile = {
      userId: 12,
      schoolYear: { id: 5, name: "12.º ano", level: "Secundário" },
      academicGoal: "Preparar o exame",
      learningPreferences: null,
    };
    /** Respostas para lista de anos, perfil inexistente e atualização. */
    const fetchMock = mockApiResponses([profile.schoolYear], null, profile);
    const input = {
      schoolYearId: 5,
      academicGoal: "Preparar o exame",
      learningPreferences: null,
    };

    await expect(
      studentProfileService.listSchoolYears("student-token"),
    ).resolves.toEqual([profile.schoolYear]);
    await expect(
      studentProfileService.getProfile("student-token"),
    ).resolves.toBeNull();
    await expect(
      studentProfileService.saveProfile("student-token", input),
    ).resolves.toEqual(profile);

    expect(fetchMock.mock.calls.map(([url]) => requestPath(url))).toEqual([
      "/api/student/school-years",
      "/api/student/profile",
      "/api/student/profile",
    ]);
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({
      Authorization: "Bearer student-token",
    });
    expect(fetchMock.mock.calls[2]?.[1]).toMatchObject({
      method: "PUT",
      body: JSON.stringify(input),
    });
  });

  it("mapeia conteúdos, progresso, exercícios e tentativas do aluno", async () => {
    /** Valores simulados para cada endpoint de aprendizagem. */
    const contents = [{ id: 22, title: "Funções", exercises: [] }];
    const progress = [{ subtopic: "Limites", masteryLevel: "in_progress" }];
    const exercise = { id: 31, title: "Exercício", questions: [] };
    const attempts = [{ assessmentId: 44, exerciseId: 31, attempt: 1 }];
    const result = { assessmentId: 45, attempt: 2, answers: [] };
    /** Respostas dos cinco pedidos do serviço de aprendizagem. */
    const fetchMock = mockApiResponses(
      contents,
      progress,
      exercise,
      attempts,
      result,
    );
    /** Resposta submetida para o exercício. */
    const answers = [{ questionId: 9, answer: "2" }];

    await expect(
      studentLearningService.listContents("student-token"),
    ).resolves.toEqual(contents);
    await expect(
      studentLearningService.listProgress("student-token"),
    ).resolves.toEqual(progress);
    await expect(
      studentLearningService.getExercise("student-token", 31),
    ).resolves.toEqual(exercise);
    await expect(
      studentLearningService.listAttempts("student-token", 31),
    ).resolves.toEqual(attempts);
    await expect(
      studentLearningService.submitAttempt("student-token", 31, answers),
    ).resolves.toEqual(result);

    expect(fetchMock.mock.calls.map(([url]) => requestPath(url))).toEqual([
      "/api/student/contents",
      "/api/student/progress",
      "/api/student/exercises/31",
      "/api/student/exercises/31/attempts",
      "/api/student/exercises/31/attempts",
    ]);
    expect(fetchMock.mock.calls[4]?.[1]).toMatchObject({
      method: "POST",
      body: JSON.stringify({ answers }),
    });
  });

  it("consulta a lista e o detalhe de fontes educativas", async () => {
    /** Fonte simulada devolvida pelo catálogo público. */
    const source = {
      id: 3,
      name: "DGE",
      url: "https://example.pt",
      documentVersion: null,
      accessType: "reference",
      lastUpdated: null,
    };
    /** Respostas para a lista de fontes e a fonte individual. */
    const fetchMock = mockApiResponses([source], source);

    await expect(sourcesService.list()).resolves.toEqual([source]);
    await expect(sourcesService.getById(source.id)).resolves.toEqual(source);

    expect(fetchMock.mock.calls.map(([url]) => requestPath(url))).toEqual([
      "/api/sources",
      "/api/sources/3",
    ]);
  });

  it("envia pedidos autenticados de fila, edição e decisão docente", async () => {
    /** Pergunta e contexto usados para simular a revisão docente. */
    const question = {
      id: 3,
      prompt: "Quanto é 1 + 1?",
      type: "multiple_choice",
      options: ["2", "3"],
      correctAnswer: "2",
      explanationAnswer: "1 + 1 = 2.",
      score: 1,
      contentId: 1,
      contentTitle: "Conteúdo",
      contentExplanation: "Explicação.",
      contentExamples: [],
      learningObjectives: ["Calcular."],
      contentDifficulty: "medium",
      status: "draft",
      createdAt: "2026-12-19T10:00:00.000Z",
      schoolYear: "12.º ano",
      subject: "Matemática A",
      topic: "Funções",
      subtopic: "Domínio",
      exerciseId: 2,
      exerciseTitle: "Exercício",
      exerciseInstructions: "Resolve.",
      exerciseDifficulty: "easy",
      reviewStatus: "pending",
      reviewObservations: null,
      reviewedAt: null,
      reviewerName: null,
    };
    const stats = {
      total: 1,
      pending: 1,
      validated: 0,
      adjustmentsRequired: 0,
      rejected: 0,
      lastReviewedAt: null,
    };
    const update = { id: 1, updated: true as const };
    const assessment = {
      id: 501,
      status: "validated" as const,
      observations: "Tudo correto.",
      reviewedAt: "2026-12-19T16:45:00.000Z",
    };
    const decision = {
      contentIds: [1],
      decision: "approve" as const,
      updated: 1,
    };
    /** Respostas dos pedidos de fila, três edições e decisão em lote. */
    const fetchMock = mockApiResponses(
      {
        items: [question],
        total: 1,
        totalContents: 1,
        page: 2,
        pageSize: 10,
        stats,
      },
      assessment,
      update,
      update,
      update,
      decision,
    );
    /** Dados curriculares válidos para cada tipo de edição. */
    const contentUpdate = {
      title: "Conteúdo revisto",
      explanation: "Explicação revista",
      examples: ["Exemplo"],
      learningObjectives: ["Objetivo"],
      difficulty: "medium" as const,
    };
    const exerciseUpdate = {
      title: "Exercício revisto",
      instructions: "Resolve",
      difficulty: "easy" as const,
    };
    const questionUpdate = {
      prompt: "Quanto é 1 + 1?",
      type: "multiple_choice" as const,
      options: ["2", "3"],
      correctAnswer: "2",
      explanationAnswer: "1 + 1 = 2.",
      score: 1,
    };

    await expect(
      curriculumReviewService.listQueue("teacher-token", { page: 2 }),
    ).resolves.toEqual({
      items: [question],
      total: 1,
      totalContents: 1,
      page: 2,
      pageSize: 10,
      stats,
    });
    await expect(
      curriculumReviewService.submitAssessment(
        "teacher-token",
        3,
        "validated",
        "Tudo correto.",
      ),
    ).resolves.toEqual(assessment);
    await expect(
      curriculumReviewService.updateContent(
        "teacher-token",
        1,
        contentUpdate,
      ),
    ).resolves.toEqual(update);
    await expect(
      curriculumReviewService.updateExercise(
        "teacher-token",
        1,
        2,
        exerciseUpdate,
      ),
    ).resolves.toEqual(update);
    await expect(
      curriculumReviewService.updateQuestion(
        "teacher-token",
        1,
        3,
        questionUpdate,
      ),
    ).resolves.toEqual(update);
    await expect(
      curriculumReviewService.submitDecision("teacher-token", [1], "approve"),
    ).resolves.toEqual(decision);

    expect(fetchMock.mock.calls.map(([url]) => requestPath(url))).toEqual([
      "/api/teacher/review-queue",
      "/api/teacher/review/questions/3/assessment",
      "/api/teacher/review/1",
      "/api/teacher/review/1/exercises/2",
      "/api/teacher/review/1/questions/3",
      "/api/teacher/review/decisions",
    ]);
    expect(new URL(String(fetchMock.mock.calls[0]?.[0])).search).toBe(
      "?page=2&pageSize=10&status=all",
    );
    for (const [, options] of fetchMock.mock.calls) {
      expect(options?.headers).toMatchObject({
        Authorization: "Bearer teacher-token",
      });
    }
    expect(fetchMock.mock.calls[1]?.[1]?.body).toBe(
      JSON.stringify({ status: "validated", observations: "Tudo correto." }),
    );
    expect(fetchMock.mock.calls[5]?.[1]?.body).toBe(
      JSON.stringify({ contentIds: [1], decision: "approve" }),
    );
  });

  it("usa os endpoints autenticados para consultar e criar planos de estudo", async () => {
    const planInput = {
      title: "Preparação para exame",
      goal: "Consolidar funções.",
      subjectId: 10,
      purpose: "exam_preparation" as const,
      durationType: "4_weeks" as const,
      durationWeeks: 4,
      startDate: "2027-01-01",
      endDate: "2027-01-28",
      audienceType: "class" as const,
      audienceLabel: "12.º A",
      studentIds: [],
      topicSelections: [{ topicId: 100, subtopicIds: [1000] }],
      sessions: [
        {
          topicId: 100,
          subtopicId: 1000,
          title: "Rever limites",
          description: "",
          date: "2027-01-01",
          durationMinutes: 45,
        },
      ],
      status: "draft" as const,
      aiGenerated: false,
    };
    const detail = {
      id: 8,
      title: planInput.title,
      sessions: [],
      students: [],
    };
    const fetchMock = mockApiResponses(
      [],
      [],
      [],
      detail,
      [planInput.sessions[0]],
      detail,
    );

    await expect(
      studyPlanService.listCatalog("teacher-token"),
    ).resolves.toEqual([]);
    await expect(
      studyPlanService.listStudents("teacher-token", 5),
    ).resolves.toEqual([]);
    await expect(
      studyPlanService.listPlans("teacher-token"),
    ).resolves.toEqual([]);
    await expect(
      studyPlanService.findPlan("teacher-token", 8),
    ).resolves.toEqual(detail);
    await expect(
      studyPlanService.suggestSchedule("teacher-token", planInput),
    ).resolves.toEqual(planInput.sessions);
    await expect(
      studyPlanService.create("teacher-token", planInput),
    ).resolves.toEqual(detail);

    expect(fetchMock.mock.calls.map(([url]) => requestPath(url))).toEqual([
      "/api/teacher/study-plans/catalog",
      "/api/teacher/study-plans/students",
      "/api/teacher/study-plans",
      "/api/teacher/study-plans/8",
      "/api/teacher/study-plans/schedule-suggestions",
      "/api/teacher/study-plans",
    ]);
    expect(new URL(String(fetchMock.mock.calls[1]?.[0])).search).toBe(
      "?schoolYearId=5",
    );
    for (const [, options] of fetchMock.mock.calls) {
      expect(options?.headers).toMatchObject({
        Authorization: "Bearer teacher-token",
      });
    }
    expect(fetchMock.mock.calls[4]?.[1]?.body).toBe(
      JSON.stringify(planInput),
    );
  });
});
