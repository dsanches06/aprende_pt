import { readFile } from "node:fs/promises";
import { stdin, stdout } from "node:process";
import { createDatabasePool } from "../../database/pool.js";
import { hashPassword } from "./password-hash.js";
import { executeSeed } from "./seed-runner.js";

/** Lê a senha escolhida no terminal sem ecoá-la no ecrã. */
function readHiddenPassword(prompt: string): Promise<string> {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
    throw new Error("O seed tem de ser executado num terminal interativo.");
  }

  stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();

  return new Promise((resolve, reject) => {
    let password = "";
    /** Processa caracteres sem apresentar a palavra-passe no terminal. */
    const handleInput = (buffer: Buffer) => {
      /** Caracteres recebidos na sequência de entrada do terminal. */
      for (const character of buffer.toString("utf8")) {
        if (character === "\u0003") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", handleInput);
          stdout.write("\n");
          reject(new Error("Execução do seed cancelada."));
          return;
        }
        if (character === "\r" || character === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", handleInput);
          stdout.write("\n");
          resolve(password);
          return;
        }
        if (character === "\u0008" || character === "\u007f") {
          password = password.slice(0, -1);
        } else {
          password += character;
        }
      }
    };

    stdin.on("data", handleInput);
  });
}

/** URL da base de dados onde o seed será executado. */
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL tem de estar definida para executar o seed.");
}

/** Palavra-passe escolhida para a conta docente. */
const password = await readHiddenPassword(
  "Escolhe a palavra-passe da conta teacher: ",
);
/** Confirmação exigida antes de criar a conta docente. */
const confirmation = await readHiddenPassword("Confirma a palavra-passe: ");
if (password !== confirmation) {
  throw new Error("As palavras-passe não coincidem; o seed foi cancelado.");
}
/** Hash seguro da palavra-passe que será fornecido ao seed SQL. */
const passwordHash = await hashPassword(password);
/** Conteúdo SQL responsável por criar a conta docente. */
const seedSql = await readFile(
  new URL("../../../../database/postgresql/seed.sql", import.meta.url),
  "utf8",
);
/** Pool usado apenas durante a execução do seed. */
const pool = createDatabasePool(databaseUrl);
try {
  await executeSeed(pool, passwordHash, seedSql);
  console.log("Seed concluído; a conta teacher está pronta para iniciar sessão.");
} finally {
  await pool.end();
}
