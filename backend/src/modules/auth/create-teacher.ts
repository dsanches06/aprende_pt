import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import bcrypt from "bcryptjs";
import { createDatabasePool } from "../../database/pool.js";
import { createSingleTeacher } from "./teacher-provisioning.repository.js";

function readHiddenPassword(): Promise<string> {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
    throw new Error("A criação de professores tem de ser executada num terminal interativo.");
  }

  stdout.write("Palavra-passe (mínimo 12 caracteres): ");
  stdin.setRawMode(true);
  stdin.resume();

  return new Promise((resolve, reject) => {
    let password = "";
    const handleInput = (buffer: Buffer) => {
      for (const character of buffer.toString("utf8")) {
        if (character === "\u0003") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", handleInput);
          stdout.write("\n");
          reject(new Error("Criação de professor cancelada."));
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

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL tem de estar definida para criar um professor.");
}

const prompts = createInterface({ input: stdin, output: stdout });
const name = (await prompts.question("Nome do professor: ")).trim();
const email = (await prompts.question("Email do professor: "))
  .trim()
  .toLocaleLowerCase("pt-PT");
prompts.close();

if (name.length === 0 || name.length > 200) {
  throw new Error("O nome tem de ter entre 1 e 200 caracteres.");
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
  throw new Error("Indica um email válido com até 255 caracteres.");
}

const password = await readHiddenPassword();
if (password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
  throw new Error(
    "A palavra-passe tem de ter pelo menos 12 caracteres e até 72 bytes UTF-8.",
  );
}

const pool = createDatabasePool(databaseUrl);
try {
  const passwordHash = await bcrypt.hash(password, 12);
  const userId = await createSingleTeacher(pool, {
    name,
    email,
    passwordHash,
  });
  console.log(`Conta de professor criada com o ID ${userId}.`);
} finally {
  await pool.end();
}
