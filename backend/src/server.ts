import { buildApp } from "./app.js";
import { createDatabasePool } from "./database/pool.js";
import { createSourceRepository } from "./modules/sources/source.repository.js";

const port = Number(process.env.PORT ?? "3000");
const host = process.env.HOST ?? "127.0.0.1";
const databaseUrl = process.env.DATABASE_URL;

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT tem de ser um número inteiro entre 1 e 65535.");
}

if (!databaseUrl) {
  throw new Error("DATABASE_URL tem de estar definida para iniciar a API.");
}

const pool = createDatabasePool(databaseUrl);
await pool.query("SELECT 1");

const app = buildApp({
  logger: true,
  sources: createSourceRepository(pool),
});

app.addHook("onClose", async () => {
  await pool.end();
});

await app.listen({ port, host });
