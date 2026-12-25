import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import type { AuthRepository } from "./modules/auth/auth.types.js";
import authRoutes from "./modules/auth/auth.routes.js";
import sourcesRoutes from "./modules/sources/sources.routes.js";
import type { SourceRepository } from "./modules/sources/source.types.js";
import curriculumReviewRoutes from "./modules/curriculum/curriculum-review.routes.js";
import type { CurriculumReviewRepository } from "./modules/curriculum/curriculum-review.types.js";
import studentProfileRoutes from "./modules/student/student-profile.routes.js";
import type { StudentProfileRepository } from "./modules/student/student-profile.types.js";
import studentLearningRoutes from "./modules/student/student-learning.routes.js";
import type { StudentLearningRepository } from "./modules/student/student-learning.types.js";
import type { StreamingTextGenerationProvider } from "./modules/curriculum/ai/ai-provider.js";
import { DEFAULT_FRONTEND_ORIGIN } from "./utils/constants.js";

/** Opções de criação da aplicação e dependências necessárias às rotas. */
type BuildAppOptions = {
  logger?: boolean;
  sources: SourceRepository;
  auth: AuthRepository;
  curriculumReview: CurriculumReviewRepository;
  studentProfiles: StudentProfileRepository;
  studentLearning: StudentLearningRepository;
  curriculumAIProviders?: StreamingTextGenerationProvider[];
  jwtSecret: string;
  frontendOrigin?: string;
};

/** Cria a aplicação Fastify com as rotas comuns e os módulos da API. */
export function buildApp(options: BuildAppOptions) {
  /** Instância Fastify configurada com plugins e rotas da aplicação. */
  const app = Fastify({ logger: options.logger ?? false });
  app.register(cors, {
    origin: options.frontendOrigin ?? DEFAULT_FRONTEND_ORIGIN,
  });
  app.register(jwt, { secret: options.jwtSecret });

  // Indica que o processo HTTP está ativo, sem testar dependências externas.
  app.get("/health", async () => ({ status: "ok" }));

  // Regista as rotas do catálogo com o repositório fornecido pelo servidor.
  app.register(sourcesRoutes, { repository: options.sources });
  app.register(authRoutes, { repository: options.auth });
  app.register(curriculumReviewRoutes, {
    authRepository: options.auth,
    repository: options.curriculumReview,
    aiProviders: options.curriculumAIProviders,
  });
  app.register(studentProfileRoutes, {
    authRepository: options.auth,
    repository: options.studentProfiles,
  });
  app.register(studentLearningRoutes, {
    authRepository: options.auth,
    profileRepository: options.studentProfiles,
    repository: options.studentLearning,
  });

  return app;
}
