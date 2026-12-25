import { buildApp } from "./app.js";
import { createDatabasePool } from "./database/pool.js";
import { createAuthRepository } from "./modules/auth/auth.repository.js";
import { createCurriculumReviewRepository } from "./modules/curriculum/curriculum-review.repository.js";
import { createSourceRepository } from "./modules/sources/source.repository.js";
import { createStudentProfileRepository } from "./modules/student/student-profile.repository.js";
import { createStudentLearningRepository } from "./modules/student/student-learning.repository.js";
import { createLibraryRepository } from "./modules/library/library.repository.js";
import { createStudyPlanRepository } from "./modules/study-plans/study-plans.repository.js";
import {
  createCurriculumAIProviders,
  readCurriculumAIConfig,
} from "./modules/curriculum/ai/providers.js";
import { DEFAULT_FRONTEND_ORIGIN } from "./utils/constants.js";

/** Porta HTTP configurável, com 3000 como valor local padrão. */
const port = Number(process.env.PORT ?? "3000");

/** Interface de rede local padrão para desenvolvimento. */
const host = process.env.HOST ?? "127.0.0.1";

/** URL de ligação à base PostgreSQL, carregada do ambiente. */
const databaseUrl = process.env.DATABASE_URL;
/** Segredo configurado para assinar e verificar tokens JWT. */
const jwtSecret = process.env.JWT_SECRET;
/** Origem frontend permitida pelo servidor CORS. */
const frontendOrigin =
  process.env.FRONTEND_ORIGIN ?? DEFAULT_FRONTEND_ORIGIN;
/** Fornecedores da IA docente, opcionais para manter a API disponível sem chat. */
const curriculumAIProviders =
  process.env.GEMINI_API_KEY?.trim() && process.env.GROQ_API_KEY?.trim()
    ? createCurriculumAIProviders(readCurriculumAIConfig(), {
        geminiFallback: false,
      })
    : undefined;

// Evita iniciar o servidor com uma porta fora do intervalo TCP válido.
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT tem de ser um número inteiro entre 1 e 65535.");
}

// A aplicação depende do PostgreSQL e não inicia sem uma ligação configurada.
if (!databaseUrl) {
  throw new Error("DATABASE_URL tem de estar definida para iniciar a API.");
}
if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error(
    "JWT_SECRET tem de estar definida com pelo menos 32 caracteres para iniciar a API.",
  );
}

/** Pool partilhado de ligações PostgreSQL usado durante a execução da API. */
const pool = createDatabasePool(databaseUrl);

// Confirma a ligação antes de aceitar pedidos HTTP.
await pool.query("SELECT 1");

/** Aplicação HTTP configurada com o repositório PostgreSQL de fontes. */
const app = buildApp({
  logger: true,
  sources: createSourceRepository(pool),
  auth: createAuthRepository(pool),
  curriculumReview: createCurriculumReviewRepository(pool),
  studentProfiles: createStudentProfileRepository(pool),
  studentLearning: createStudentLearningRepository(pool),
  library: createLibraryRepository(pool),
  libraryStorageDirectory: process.env.LIBRARY_STORAGE_DIR,
  studyPlans: createStudyPlanRepository(pool),
  curriculumAIProviders,
  studyPlanAIProviders: curriculumAIProviders,
  jwtSecret,
  frontendOrigin,
});

// Fecha as ligações PostgreSQL quando a aplicação termina.
app.addHook("onClose", async () => {
  await pool.end();
});

// Inicia o servidor no host e na porta configurados.
await app.listen({ port, host });
