/** Conta persistida usada na autenticação e autorização da API. */
export type AuthUser = {
  id: number;
  name: string;
  email: string;
  passwordHash: string;
  userType: "student" | "teacher";
  status: "active" | "inactive" | "suspended";
};

/** Campos seguros da conta devolvidos às rotas HTTP. */
export type PublicUser = Pick<AuthUser, "id" | "name" | "email" | "userType">;

/** Dados necessários para criar uma conta de aluno. */
export type NewStudent = {
  name: string;
  email: string;
  passwordHash: string;
};

/** Consultas de utilizadores necessárias para autenticar e autorizar pedidos. */
export interface AuthRepository {
  /** Procura uma conta pelo email normalizado. */
  findByEmail(email: string): Promise<AuthUser | null>;
  /** Procura a conta atual para verificar estado e permissões do token. */
  findById(id: number): Promise<AuthUser | null>;
  /** Cria uma conta de aluno; devolve null se o email já estiver registado. */
  createStudent(student: NewStudent): Promise<AuthUser | null>;
}
