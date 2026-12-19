/** Conta persistida usada na autenticação e autorização da API. */
export type AuthUser = {
  id: number;
  name: string;
  email: string;
  passwordHash: string;
  userType: "student" | "teacher";
  status: "active" | "inactive" | "suspended";
};

/** Campos seguros da conta docente devolvidos às rotas HTTP. */
export type PublicTeacher = Pick<AuthUser, "id" | "name" | "email"> & {
  userType: "teacher";
};

/** Consultas de utilizadores necessárias para autenticar e autorizar pedidos. */
export interface AuthRepository {
  /** Procura uma conta pelo email normalizado. */
  findByEmail(email: string): Promise<AuthUser | null>;
  /** Procura a conta atual para verificar estado e permissões do token. */
  findById(id: number): Promise<AuthUser | null>;
}
