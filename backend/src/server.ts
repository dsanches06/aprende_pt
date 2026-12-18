import { buildApp } from "./app.js";

const port = Number(process.env.PORT ?? "3000");
const host = process.env.HOST ?? "127.0.0.1";

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT tem de ser um número inteiro entre 1 e 65535.");
}

const app = buildApp({ logger: true });

await app.listen({ port, host });
