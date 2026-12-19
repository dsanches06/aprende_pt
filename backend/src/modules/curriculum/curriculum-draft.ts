import { validateArithmeticAnswerConsistency } from "./math-answer-validator.js";

/** Dificuldade aceite para conteúdos e exercícios em rascunho. */
export type CurriculumDifficulty = "easy" | "medium" | "hard";

/** Tipo de pergunta aceite pela tabela de exercícios. */
export type CurriculumQuestionType =
  | "multiple_choice"
  | "free_response"
  | "true_false";

/** Pergunta original preparada para revisão pedagógica. */
export type CurriculumQuestionDraft = {
  prompt: string;
  type: CurriculumQuestionType;
  options: string[] | null;
  correctAnswer: string | boolean;
  explanationAnswer: string;
  score: number;
};

/** Exercício original ligado a um conteúdo curricular. */
export type CurriculumExerciseDraft = {
  title: string;
  instructions: string;
  difficulty: CurriculumDifficulty;
  questions: CurriculumQuestionDraft[];
};

/** Campos editáveis de um exercício, sem perguntas associadas. */
export type CurriculumExerciseFields = Omit<
  CurriculumExerciseDraft,
  "questions"
>;

/** Explicação original e exercícios de um subtema. */
export type CurriculumContentDraft = {
  title: string;
  explanation: string;
  examples: string[];
  learningObjectives: string[];
  difficulty: CurriculumDifficulty;
  exercises: CurriculumExerciseDraft[];
};

/** Campos editáveis de um conteúdo, sem exercícios associados. */
export type CurriculumContentFields = Omit<CurriculumContentDraft, "exercises">;

/** Objetivo curricular com referência à página de origem. */
export type CurriculumObjectiveDraft = {
  code: string | null;
  description: string;
  pageNumber: number | null;
  displayOrder: number;
};

/** Subtema curricular com objetivos e rascunhos associados. */
export type CurriculumSubtopicDraft = {
  name: string;
  description: string;
  displayOrder: number;
  objectives: CurriculumObjectiveDraft[];
  contents: CurriculumContentDraft[];
};

/** Tema curricular dividido em subtemas. */
export type CurriculumTopicDraft = {
  name: string;
  description: string;
  displayOrder: number;
  subtopics: CurriculumSubtopicDraft[];
};

/** Estrutura de um lote devolvido pelo modelo. */
export type CurriculumBatchDraft = {
  schoolYear: {
    name: string;
    level: string;
  };
  subject: string;
  topics: CurriculumTopicDraft[];
};

/** Estrutura curricular completa agregada a partir dos lotes do documento. */
export type CurriculumDraft = CurriculumBatchDraft;

/** Lê um objeto JSON e apresenta o caminho do campo inválido. */
function requireRecord(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${path} tem de ser um objeto.`);
  }

  return value as Record<string, unknown>;
}

/** Lê uma string não vazia e limitada. */
function requireString(
  value: unknown,
  path: string,
  maxLength = 10_000,
): string {
  if (
    typeof value !== "string" ||
    value.trim().length === 0 ||
    value.length > maxLength
  ) {
    throw new Error(`${path} tem de ser texto não vazio com até ${maxLength} caracteres.`);
  }

  return value.trim();
}

/** Lê um inteiro não negativo. */
function requireOrder(value: unknown, path: string): number {
  if (!Number.isInteger(value) || typeof value !== "number" || value < 0) {
    throw new Error(`${path} tem de ser um inteiro não negativo.`);
  }

  return value;
}

/** Lê uma lista com limites para evitar respostas desproporcionadas. */
function requireArray(
  value: unknown,
  path: string,
  maximum: number,
): unknown[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > maximum) {
    throw new Error(`${path} tem de conter entre 1 e ${maximum} itens.`);
  }

  return value;
}

/** Valida um nível de dificuldade usado pela base de dados. */
function requireDifficulty(value: unknown, path: string): CurriculumDifficulty {
  if (value !== "easy" && value !== "medium" && value !== "hard") {
    throw new Error(`${path} tem de ser easy, medium ou hard.`);
  }

  return value;
}

/** Valida e normaliza uma lista de strings não vazias. */
function requireStringArray(
  value: unknown,
  path: string,
  maximum: number,
): string[] {
  return requireArray(value, path, maximum).map((item, index) =>
    requireString(item, `${path}[${index}]`),
  );
}

/** Valida uma pergunta e confirma que a resposta corresponde ao seu tipo. */
export function parseCurriculumQuestionDraft(
  value: unknown,
  path: string,
): CurriculumQuestionDraft {
  /** Objeto validado que contém os campos da pergunta. */
  const record = requireRecord(value, path);
  /** Tipo de pergunta declarado no rascunho. */
  const type = record.type;
  if (
    type !== "multiple_choice" &&
    type !== "free_response" &&
    type !== "true_false"
  ) {
    throw new Error(`${path}.type não é suportado.`);
  }

  let options: string[] | null = null;
  if (type === "multiple_choice") {
    options = requireStringArray(record.options, `${path}.options`, 8);
    if (options.length < 2) {
      throw new Error(`${path}.options tem de conter pelo menos duas opções.`);
    }
  } else if (record.options !== null) {
    throw new Error(`${path}.options tem de ser null para este tipo de pergunta.`);
  }

  /** Resposta correta que será verificada de acordo com o tipo. */
  const correctAnswer = record.correctAnswer;
  if (type === "multiple_choice") {
    if (
      typeof correctAnswer !== "string" ||
      !options?.includes(correctAnswer)
    ) {
      throw new Error(`${path}.correctAnswer tem de corresponder a uma opção.`);
    }
  } else if (type === "true_false") {
    if (typeof correctAnswer !== "boolean") {
      throw new Error(`${path}.correctAnswer tem de ser booleano.`);
    }
  } else if (typeof correctAnswer !== "string") {
    throw new Error(`${path}.correctAnswer tem de ser texto.`);
  }

  if (options) {
    /** Opções normalizadas para detetar duplicados sem diferenças de caixa. */
    const normalizedOptions = options.map((option) =>
      option.normalize("NFC").trim().toLocaleLowerCase("pt-PT"),
    );
    if (new Set(normalizedOptions).size !== normalizedOptions.length) {
      throw new Error(`${path}.options não pode conter opções duplicadas.`);
    }
  }

  if (
    typeof record.score !== "number" ||
    !Number.isFinite(record.score) ||
    record.score <= 0 ||
    record.score > 100
  ) {
    throw new Error(`${path}.score tem de estar entre 0 e 100.`);
  }

  /** Pergunta validada e normalizada antes de verificar consistência. */
  const question: CurriculumQuestionDraft = {
    prompt: requireString(record.prompt, `${path}.prompt`),
    type,
    options,
    correctAnswer,
    explanationAnswer: requireString(
      record.explanationAnswer,
      `${path}.explanationAnswer`,
    ),
    score: record.score,
  };
  validateArithmeticAnswerConsistency(question, path);
  return question;
}

/** Valida um exercício e todas as respetivas perguntas. */
export function parseCurriculumExerciseFields(
  value: unknown,
  path = "exercise",
): CurriculumExerciseFields {
  /** Objeto recebido com os campos do exercício. */
  const record = requireRecord(value, path);
  return {
    title: requireString(record.title, `${path}.title`, 255),
    instructions: requireString(record.instructions, `${path}.instructions`),
    difficulty: requireDifficulty(record.difficulty, `${path}.difficulty`),
  };
}

/** Valida um exercício completo e todas as perguntas associadas. */
function parseExercise(
  value: unknown,
  path: string,
): CurriculumExerciseDraft {
  /** Objeto recebido com os dados do exercício. */
  const record = requireRecord(value, path);

  return {
    ...parseCurriculumExerciseFields(record, path),
    questions: requireArray(record.questions, `${path}.questions`, 20).map(
      (question, index) =>
        parseCurriculumQuestionDraft(question, `${path}.questions[${index}]`),
    ),
  };
}

/** Valida o conteúdo de aprendizagem e os exercícios gerados para um subtema. */
function parseContent(
  value: unknown,
  path: string,
): CurriculumContentDraft {
  /** Objeto recebido com os dados do conteúdo. */
  const record = requireRecord(value, path);

  return {
    title: requireString(record.title, `${path}.title`, 255),
    explanation: requireString(record.explanation, `${path}.explanation`),
    examples: requireStringArray(record.examples, `${path}.examples`, 10),
    learningObjectives: requireStringArray(
      record.learningObjectives,
      `${path}.learningObjectives`,
      20,
    ),
    difficulty: requireDifficulty(record.difficulty, `${path}.difficulty`),
    exercises: requireArray(record.exercises, `${path}.exercises`, 10).map(
      (exercise, index) =>
        parseExercise(exercise, `${path}.exercises[${index}]`),
    ),
  };
}

/** Valida os campos de conteúdo editáveis pela interface de revisão. */
export function parseCurriculumContentFields(
  value: unknown,
  path = "content",
): CurriculumContentFields {
  /** Objeto recebido com os campos editáveis do conteúdo. */
  const record = requireRecord(value, path);
  return {
    title: requireString(record.title, `${path}.title`, 255),
    explanation: requireString(record.explanation, `${path}.explanation`),
    examples: requireStringArray(record.examples, `${path}.examples`, 10),
    learningObjectives: requireStringArray(
      record.learningObjectives,
      `${path}.learningObjectives`,
      20,
    ),
    difficulty: requireDifficulty(record.difficulty, `${path}.difficulty`),
  };
}

/** Valida os objetivos curriculares e as respetivas páginas de origem. */
function parseObjective(
  value: unknown,
  path: string,
  allowedPageNumbers: Set<number>,
  allowUnlinkedObjectives: boolean,
): CurriculumObjectiveDraft {
  /** Objeto recebido com os dados do objetivo curricular. */
  const record = requireRecord(value, path);
  /** Página de origem declarada para o objetivo. */
  const pageNumber = record.pageNumber;
  if (pageNumber === null && allowUnlinkedObjectives) {
    // Reference-only curricula do not have extracted PDF page numbers.
  } else if (
    typeof pageNumber !== "number" ||
    !Number.isInteger(pageNumber) ||
    !allowedPageNumbers.has(pageNumber)
  ) {
    throw new Error(`${path}.pageNumber não pertence ao lote de origem.`);
  }

  if (
    record.code !== null &&
    (typeof record.code !== "string" || record.code.length > 100)
  ) {
    throw new Error(`${path}.code tem de ser texto ou null.`);
  }

  return {
    code: typeof record.code === "string" ? record.code.trim() || null : null,
    description: requireString(record.description, `${path}.description`),
    pageNumber,
    displayOrder: requireOrder(record.displayOrder, `${path}.displayOrder`),
  };
}

/** Valida um subtema, mantendo referências válidas às páginas do lote. */
function parseSubtopic(
  value: unknown,
  path: string,
  allowedPageNumbers: Set<number>,
  allowUnlinkedObjectives: boolean,
): CurriculumSubtopicDraft {
  /** Objeto recebido com os dados do subtema. */
  const record = requireRecord(value, path);
  /** Objetivos do subtema validados contra as páginas do lote. */
  const objectives = requireArray(
    record.objectives,
    `${path}.objectives`,
    100,
  ).map((objective, index) =>
    parseObjective(
      objective,
      `${path}.objectives[${index}]`,
      allowedPageNumbers,
      allowUnlinkedObjectives,
    ),
  );
  /** Conteúdos do subtema validados individualmente. */
  const contents = requireArray(record.contents, `${path}.contents`, 20).map(
    (content, index) => parseContent(content, `${path}.contents[${index}]`),
  );
  /** Descrições normalizadas para verificar referências dos conteúdos. */
  const objectiveDescriptions = new Set(
    objectives.map((objective) =>
      objective.description.normalize("NFC").trim().toLocaleLowerCase("pt-PT"),
    ),
  );

  /** Confirma que os objetivos de cada conteúdo pertencem ao subtema. */
  for (const content of contents) {
    if (
      content.learningObjectives.some(
        (objective) =>
          !objectiveDescriptions.has(
            objective.normalize("NFC").trim().toLocaleLowerCase("pt-PT"),
          ),
      )
    ) {
      throw new Error(
        `${path}.contents.learningObjectives tem de referir objetivos deste subtema.`,
      );
    }
  }

  return {
    name: requireString(record.name, `${path}.name`, 200),
    description: requireString(record.description, `${path}.description`),
    displayOrder: requireOrder(record.displayOrder, `${path}.displayOrder`),
    objectives,
    contents,
  };
}

/** Valida um tema e os subtemas propostos pelo modelo. */
function parseTopic(
  value: unknown,
  path: string,
  allowedPageNumbers: Set<number>,
  allowUnlinkedObjectives: boolean,
): CurriculumTopicDraft {
  /** Objeto recebido com os dados do tema curricular. */
  const record = requireRecord(value, path);

  return {
    name: requireString(record.name, `${path}.name`, 200),
    description: requireString(record.description, `${path}.description`),
    displayOrder: requireOrder(record.displayOrder, `${path}.displayOrder`),
    subtopics: requireArray(record.subtopics, `${path}.subtopics`, 50).map(
      (subtopic, index) =>
        parseSubtopic(
          subtopic,
          `${path}.subtopics[${index}]`,
          allowedPageNumbers,
          allowUnlinkedObjectives,
        ),
    ),
  };
}

/** Valida o JSON completo devolvido pelo modelo para um lote de páginas. */
export function parseCurriculumBatch(
  jsonText: string,
  allowedPageNumbers: Set<number>,
  allowUnlinkedObjectives = false,
): CurriculumBatchDraft {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (error) {
    throw new Error("O modelo não devolveu JSON válido.", { cause: error });
  }

  /** Objeto principal da resposta JSON do modelo. */
  const record = requireRecord(parsed, "resposta");
  /** Dados do ano escolar associados ao lote curricular. */
  const schoolYear = requireRecord(record.schoolYear, "schoolYear");

  return {
    schoolYear: {
      name: requireString(schoolYear.name, "schoolYear.name", 100),
      level: requireString(schoolYear.level, "schoolYear.level", 100),
    },
    subject: requireString(record.subject, "subject", 150),
    topics: requireArray(record.topics, "topics", 50).map((topic, index) =>
      parseTopic(
        topic,
        `topics[${index}]`,
        allowedPageNumbers,
        allowUnlinkedObjectives,
      ),
    ),
  };
}
