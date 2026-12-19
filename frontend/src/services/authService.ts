import { apiRequest } from "./apiClient";

/** Conta pública devolvida pela API, sem credenciais ou dados sensíveis. */
export type AuthUser = {
  id: number;
  name: string;
  email: string;
  userType: "student" | "teacher";
};

/** Sessão devolvida após o login ou registo de um aluno. */
export type AuthSession = {
  token: string;
  user: AuthUser;
};

/** Campos aceites pela rota de registo público de alunos. */
export type RegisterStudentInput = {
  name: string;
  email: string;
  password: string;
};

/** Autentica uma conta existente através de email e palavra-passe. */
async function login(email: string, password: string): Promise<AuthSession> {
  return apiRequest<AuthSession>("/api/auth/login", {
    method: "POST",
    body: { email, password },
  });
}

/** Regista um aluno e devolve a sessão criada pela API. */
async function registerStudent(
  input: RegisterStudentInput,
): Promise<AuthSession> {
  return apiRequest<AuthSession>("/api/auth/register", {
    method: "POST",
    body: input,
  });
}

/** Consulta os dados públicos da conta associada ao token atual. */
async function getCurrentUser(token: string): Promise<AuthUser> {
  return apiRequest<AuthUser>("/api/auth/me", { token });
}

/** Operações de autenticação disponíveis na API Aprende+ PT. */
export const authService = {
  login,
  registerStudent,
  getCurrentUser,
};
