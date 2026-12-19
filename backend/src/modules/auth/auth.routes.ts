import type {
  FastifyInstance,
  FastifyPluginAsync,
  preHandlerHookHandler,
} from "fastify";
import bcrypt from "bcryptjs";
import { hashPassword } from "./password-hash.js";
import type { AuthRepository, AuthUser, PublicUser } from "./auth.types.js";
import { PT_PT_LOCALE } from "../../utils/constants.js";
import { isPositiveSafeInteger } from "../../utils/validation.js";

/** Dependências injetadas nas rotas de autenticação. */
type AuthRouteOptions = {
  repository: AuthRepository;
};

/** Remove os campos privados antes de devolver os dados da conta. */
function publicUser(user: AuthUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    userType: user.userType,
  };
}

/** Cria um token de sessão com a mesma duração para qualquer tipo de utilizador. */
function createSession(app: FastifyInstance, user: AuthUser) {
  /** Token assinado com o identificador da conta autenticada. */
  const token = app.jwt.sign({ sub: String(user.id) }, { expiresIn: "8h" });
  return { token, user: publicUser(user) };
}

/** Garante que o token pertence a uma conta ativa e, se pedido, ao papel indicado. */
function requireUser(
  repository: AuthRepository,
  requiredUserType?: AuthUser["userType"],
): preHandlerHookHandler {
  return async (request, reply) => {
    try {
      await request.jwtVerify();
    } catch {
      return reply.code(401).send({
        error: {
          code: "UNAUTHORIZED",
          message: "A autenticação é necessária.",
        },
      });
    }

    /** Identificador numérico extraído do assunto do token JWT. */
    const userId = Number(request.user.sub);
    if (!isPositiveSafeInteger(userId)) {
      return reply.code(401).send({
        error: {
          code: "UNAUTHORIZED",
          message: "O token de autenticação é inválido.",
        },
      });
    }

    /** Conta carregada para confirmar estado e papel do utilizador. */
    const user = await repository.findById(userId);
    if (!user || user.status !== "active") {
      return reply.code(401).send({
        error: {
          code: "UNAUTHORIZED",
          message: "A conta está inativa ou não existe.",
        },
      });
    }
    if (requiredUserType && user.userType !== requiredUserType) {
      return reply.code(403).send({
        error: {
          code: "FORBIDDEN",
          message:
            requiredUserType === "teacher"
              ? "Esta operação está disponível apenas para professores."
              : "Esta operação está disponível apenas para alunos.",
        },
      });
    }
  };
}

/** Garante que o token pertence a uma conta docente ativa. */
export function requireTeacher(repository: AuthRepository): preHandlerHookHandler {
  return requireUser(repository, "teacher");
}

/** Garante que o token pertence a uma conta de aluno ativa. */
export function requireStudent(repository: AuthRepository): preHandlerHookHandler {
  return requireUser(repository, "student");
}

/** Rotas de registo, login e sessão de alunos e professores por JWT. */
const authRoutes: FastifyPluginAsync<AuthRouteOptions> = async (
  app,
  options,
) => {
  app.post<{ Body: { name?: unknown; email?: unknown; password?: unknown } }>(
    "/api/auth/register",
    async (request, reply) => {
      /** Campos de registo recebidos do pedido. */
      const { name, email, password } = request.body ?? {};
      /** Nome validado e sem espaços exteriores. */
      const normalizedName = typeof name === "string" ? name.trim() : "";
      /** Email normalizado para comparação e persistência. */
      const normalizedEmail =
        typeof email === "string"
          ? email.trim().toLocaleLowerCase(PT_PT_LOCALE)
          : "";

      if (
        normalizedName.length === 0 ||
        normalizedName.length > 200 ||
        normalizedEmail.length > 255 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
        typeof password !== "string" ||
        password.length < 4 ||
        Buffer.byteLength(password, "utf8") > 72
      ) {
        return reply.code(400).send({
          error: {
            code: "INVALID_REGISTRATION_FORMAT",
            message:
              "Indica nome, email válido e palavra-passe com pelo menos 4 caracteres e até 72 bytes UTF-8.",
          },
        });
      }

      /** Conta criada com papel de aluno e palavra-passe protegida. */
      const user = await options.repository.createStudent({
        name: normalizedName,
        email: normalizedEmail,
        passwordHash: await hashPassword(password),
      });
      if (!user) {
        return reply.code(409).send({
          error: {
            code: "EMAIL_ALREADY_REGISTERED",
            message: "Já existe uma conta registada com este email.",
          },
        });
      }

      return reply.code(201).send({ data: createSession(app, user) });
    },
  );

  app.post<{ Body: { email?: unknown; password?: unknown } }>(
    "/api/auth/login",
    async (request, reply) => {
      /** Credenciais recebidas para iniciar sessão. */
      const { email, password } = request.body ?? {};
      if (
        typeof email !== "string" ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        typeof password !== "string" ||
        password.length === 0 ||
        Buffer.byteLength(password, "utf8") > 72
      ) {
        return reply.code(400).send({
          error: {
            code: "INVALID_CREDENTIALS_FORMAT",
            message: "Indica um email e uma palavra-passe válidos.",
          },
        });
      }

      /** Conta associada ao email normalizado. */
      const user = await options.repository.findByEmail(
        email.trim().toLocaleLowerCase(PT_PT_LOCALE),
      );
      if (
        !user ||
        user.status !== "active" ||
        !(await bcrypt.compare(password, user.passwordHash))
      ) {
        return reply.code(401).send({
          error: {
            code: "INVALID_CREDENTIALS",
            message: "Email ou palavra-passe incorretos.",
          },
        });
      }

      return { data: createSession(app, user) };
    },
  );

  app.get(
    "/api/auth/me",
    { preHandler: requireUser(options.repository) },
    async (request, reply) => {
      /** Identificador numérico extraído do assunto do token JWT. */
      const userId = Number(request.user.sub);
      /** Conta atual consultada para confirmar o estado antes da resposta. */
      const user = await options.repository.findById(userId);
      if (!user || user.status !== "active") {
        return reply.code(401).send({
          error: {
            code: "UNAUTHORIZED",
            message: "A conta está inativa ou não existe.",
          },
        });
      }
      return { data: publicUser(user) };
    },
  );
};

export default authRoutes;
