/** Modelos e contratos do perfil académico e escolar do aluno. */
/** Ano escolar disponível para associar a um perfil. */
export type SchoolYear = {
  id: number;
  name: string;
  level: string;
};

/** Perfil académico associado à conta do aluno autenticado. */
export type StudentProfile = {
  userId: number;
  schoolYear: SchoolYear;
  academicGoal: string | null;
  learningPreferences: Record<string, unknown> | null;
};

/** Campos editáveis do perfil académico do aluno. */
export type StudentProfileInput = {
  schoolYearId: number;
  academicGoal: string | null;
  learningPreferences: Record<string, unknown> | null;
};

/** Consultas e atualizações do perfil escolar e dos anos disponíveis. */
export interface StudentProfileRepository {
  /** Lista os anos escolares existentes no currículo. */
  listSchoolYears(): Promise<SchoolYear[]>;
  /** Devolve o perfil associado ao aluno, se já tiver sido preenchido. */
  findByUserId(userId: number): Promise<StudentProfile | null>;
  /** Cria ou substitui o perfil; devolve null se o ano escolar não existir. */
  save(
    userId: number,
    profile: StudentProfileInput,
  ): Promise<StudentProfile | null>;
}
