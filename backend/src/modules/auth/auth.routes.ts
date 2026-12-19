import type { FastifyPluginAsync, preHandlerHookHandler } from "fastify";
import bcrypt from "bcryptjs";
import type { AuthRepository, AuthUser, PublicTeacher } from "./auth.types.js";

/** Dependências injetadas nas rotas de autenticação. */
type AuthRouteOptions = {
  repository: AuthRepository;
};

/** Remove os campos privados antes de devolver os dados da conta. */
function publicTeacher(user: AuthUser): PublicTeacher {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    userType: "teacher",
  };
}

/** Garante que o token pertence a uma conta ativa de professor. */
export function requireTeacher(
  repository: AuthRepository,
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

    const userId = Number(request.user.sub);
    if (!Number.isSafeInteger(userId) || userId < 1) {
      return reply.code(401).send({
        error: {
          code: "UNAUTHORIZED",
          message: "O token de autenticação é inválido.",
        },
      });
    }

    const user = await repository.findById(userId);
    if (!user || user.status !== "active") {
      return reply.code(401).send({
        error: {
          code: "UNAUTHORIZED",
          message: "A conta está inativa ou não existe.",
        },
      });
    }
    if (user.userType !== "teacher") {
      return reply.code(403).send({
        error: {
          code: "FORBIDDEN",
          message: "Esta operação está disponível apenas para professores.",
        },
      });
    }
  };
}

/** Rotas de login, sessão e autenticação docente por JWT. */
const authRoutes: FastifyPluginAsync<AuthRouteOptions> = async (
  app,
  options,
) => {
  app.post<{ Body: { email?: unknown; password?: unknown } }>(
    "/api/auth/login",
    async (request, reply) => {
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

      const user = await options.repository.findByEmail(
        email.trim().toLocaleLowerCase("pt-PT"),
      );
      if (
        !user ||
        user.status !== "active" ||
        user.userType !== "teacher" ||
        !(await bcrypt.compare(password, user.passwordHash))
      ) {
        return reply.code(401).send({
          error: {
            code: "INVALID_CREDENTIALS",
            message: "Email ou palavra-passe incorretos.",
          },
        });
      }

      const token = app.jwt.sign(
        { sub: String(user.id) },
        { expiresIn: "8h" },
      );
      return {
        data: {
          token,
          user: publicTeacher(user),
        },
      };
    },
  );

  app.get(
    "/api/auth/me",
    { preHandler: requireTeacher(options.repository) },
    async (request, reply) => {
      const userId = Number(request.user.sub);
      const user = await options.repository.findById(userId);
      if (!user || user.status !== "active") {
        return reply.code(401).send({
          error: {
            code: "UNAUTHORIZED",
            message: "A conta está inativa ou não existe.",
          },
        });
      }
      return { data: publicTeacher(user) };
    },
  );
};

export default authRoutes;
