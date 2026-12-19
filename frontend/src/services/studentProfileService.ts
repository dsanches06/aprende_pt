import { apiRequest } from "./apiClient";

/** Ano escolar disponível para o perfil de um aluno. */
export type SchoolYear = {
  id: number;
  name: string;
  level: string;
};

/** Perfil académico devolvido para o aluno autenticado. */
export type StudentProfile = {
  userId: number;
  schoolYear: SchoolYear;
  academicGoal: string | null;
  learningPreferences: Record<string, unknown> | null;
};

/** Dados aceites para criar ou atualizar o perfil académico do aluno. */
export type StudentProfileInput = {
  schoolYearId: number;
  academicGoal: string | null;
  learningPreferences: Record<string, unknown> | null;
};

/** Devolve os anos escolares disponíveis para o aluno autenticado. */
async function listSchoolYears(token: string): Promise<SchoolYear[]> {
  return apiRequest<SchoolYear[]>("/api/student/school-years", { token });
}

/** Consulta o perfil atual, ou null quando ainda não foi criado. */
async function getProfile(token: string): Promise<StudentProfile | null> {
  return apiRequest<StudentProfile | null>("/api/student/profile", { token });
}

/** Cria ou atualiza o perfil escolar associado ao token autenticado. */
async function saveProfile(
  token: string,
  input: StudentProfileInput,
): Promise<StudentProfile> {
  return apiRequest<StudentProfile>("/api/student/profile", {
    method: "PUT",
    token,
    body: input,
  });
}

/** Operações de consulta e atualização do perfil académico do aluno. */
export const studentProfileService = {
  listSchoolYears,
  getProfile,
  saveProfile,
};
