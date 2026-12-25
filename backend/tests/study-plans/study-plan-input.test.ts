import assert from "node:assert/strict";
import test from "node:test";
import {
  hasValidCurriculumSelection,
  hasValidLearningObjectiveSelection,
  parseCreateStudyPlanInput,
  parseStudyPlanHeader,
  parseUpdateStudyPlanInput,
} from "../../src/modules/study-plans/study-plan-input.js";
import type {
  CreateStudyPlanInput,
  StudyPlanSchoolYear,
} from "../../src/modules/study-plans/study-plans.types.js";

const curriculum: StudyPlanSchoolYear[] = [
  {
    id: 1,
    name: "12.º ano",
    level: "Secundário",
    subjects: [
      {
        id: 10,
        name: "Matemática A",
        topics: [
          {
            id: 100,
            name: "Funções",
            description: null,
            subtopics: [
              {
                id: 1000,
                name: "Limites",
                description: null,
                learningObjectives: [
                  {
                    id: 5000,
                    code: "MAT-1",
                    description: "Compreender o conceito de limite.",
                    status: "pending",
                  },
                ],
              },
              {
                id: 1001,
                name: "Continuidade",
                description: null,
                learningObjectives: [
                  {
                    id: 5001,
                    code: null,
                    description: "Analisar continuidade.",
                    status: "validated",
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
];

const validPlan: CreateStudyPlanInput = {
  title: "Preparação para exame",
  goal: "Consolidar os conhecimentos curriculares.",
  subjectId: 10,
  purpose: "exam_preparation",
  durationType: "4_weeks",
  durationWeeks: 4,
  startDate: "2027-01-01",
  endDate: "2027-01-28",
  audienceType: "class",
  audienceLabel: "12.º A",
  observations: "",
  weekObservations: ["", "", "", ""],
  studentIds: [],
  topicSelections: [{ topicId: 100, subtopicIds: [1000, 1001] }],
  learningObjectiveIds: [5000],
  competencyIds: [1, 2],
  libraryResourceIds: [],
  sessions: [
    {
      topicId: 100,
      subtopicId: 1000,
      title: "Rever limites",
      description: "Resolver exercícios.",
      date: "2027-01-01",
      durationMinutes: 45,
    },
    {
      topicId: 100,
      subtopicId: 1001,
      title: "Estudar continuidade",
      description: "Analisar funções contínuas.",
      date: "2027-01-14",
      durationMinutes: 45,
    },
  ],
  status: "draft",
  aiGenerated: false,
};

test("valida os dados e datas do cabeçalho do plano", () => {
  assert.deepEqual(parseStudyPlanHeader(validPlan), {
    title: validPlan.title,
    goal: validPlan.goal,
    subjectId: validPlan.subjectId,
    purpose: validPlan.purpose,
    durationType: validPlan.durationType,
    durationWeeks: validPlan.durationWeeks,
    startDate: validPlan.startDate,
    endDate: validPlan.endDate,
    audienceType: validPlan.audienceType,
    audienceLabel: validPlan.audienceLabel,
    studentIds: validPlan.studentIds,
    status: validPlan.status,
  });

  assert.equal(
    parseStudyPlanHeader({ ...validPlan, startDate: "2027-02-30" }),
    undefined,
  );
  assert.equal(
    parseStudyPlanHeader({ ...validPlan, endDate: "2027-01-27" }),
    undefined,
  );
  assert.equal(
    parseStudyPlanHeader({ ...validPlan, goal: "" })?.goal,
    "",
  );
});

test("aceita apenas temas e subtemas do currículo selecionado", () => {
  assert.equal(
    hasValidCurriculumSelection(curriculum, validPlan.subjectId, [
      { topicId: 100, subtopicIds: [1000, 1001] },
    ]),
    true,
  );
  assert.equal(
    hasValidCurriculumSelection(curriculum, validPlan.subjectId, [
      { topicId: 999, subtopicIds: [1000] },
    ]),
    false,
  );
  assert.equal(
    hasValidCurriculumSelection(curriculum, validPlan.subjectId, [
      { topicId: 100, subtopicIds: [9999] },
    ]),
    false,
  );
});

test("aceita apenas competências curriculares dos subtemas selecionados", () => {
  assert.equal(
    hasValidLearningObjectiveSelection(
      curriculum,
      validPlan.subjectId,
      validPlan.topicSelections,
      [5000, 5001],
    ),
    true,
  );
  assert.equal(
    hasValidLearningObjectiveSelection(
      curriculum,
      validPlan.subjectId,
      [{ topicId: 100, subtopicIds: [1000] }],
      [5001],
    ),
    false,
  );
  assert.deepEqual(parseCreateStudyPlanInput(validPlan), validPlan);
  assert.equal(
    parseCreateStudyPlanInput({
      ...validPlan,
      competencyIds: [1, 1],
    }),
    undefined,
  );
  assert.equal(
    parseCreateStudyPlanInput({
      ...validPlan,
      competencyIds: [0],
    }),
    undefined,
  );
  assert.equal(
    parseCreateStudyPlanInput({
      ...validPlan,
      weekObservations: [""],
    }),
    undefined,
  );
});

test("rejeita sessões sem subtema selecionado ou fora do período", () => {
  assert.deepEqual(parseCreateStudyPlanInput(validPlan), validPlan);
  assert.equal(
    parseCreateStudyPlanInput({
      ...validPlan,
      sessions: [
        {
          ...validPlan.sessions[0],
          subtopicId: 9999,
        },
      ],
    }),
    undefined,
  );
  assert.equal(
    parseCreateStudyPlanInput({
      ...validPlan,
      sessions: [
        {
          ...validPlan.sessions[0],
          date: "2027-01-29",
        },
      ],
    }),
    undefined,
  );
  assert.equal(
    parseCreateStudyPlanInput({
      ...validPlan,
      sessions: [validPlan.sessions[0]],
    }),
    undefined,
  );
});

test("valida os identificadores de sessões ao editar um plano", () => {
  const updateInput = {
    ...validPlan,
    sessions: validPlan.sessions.map((session, index) => ({
      ...session,
      id: index + 11,
    })),
  };
  assert.deepEqual(parseUpdateStudyPlanInput(updateInput), updateInput);
  assert.equal(
    parseUpdateStudyPlanInput({
      ...updateInput,
      sessions: updateInput.sessions.map((session) => ({
        ...session,
        id: 11,
      })),
    }),
    undefined,
  );
  assert.equal(
    parseUpdateStudyPlanInput({
      ...updateInput,
      sessions: updateInput.sessions.map((session) => ({
        ...session,
        id: 0,
      })),
    }),
    undefined,
  );
});
