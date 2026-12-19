import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcryptjs";
import { hashPassword } from "../../src/modules/auth/password-hash.js";

test("gera bcrypt compatível com a autenticação e o seed", async () => {
  const password = "portfolio-teacher-password";
  const hash = await hashPassword(password);

  assert.match(hash, /^\$2[ab]\$12\$/);
  assert.equal(await bcrypt.compare(password, hash), true);
});

test("rejeita palavras-passe fora dos limites bcrypt", async () => {
  await assert.rejects(hashPassword("12345"), /pelo menos 6 caracteres/);
  await assert.rejects(
    hashPassword("a".repeat(73)),
    /até 72 bytes UTF-8/,
  );
});

test("aceita palavras-passe com pelo menos 6 caracteres", async () => {
  const password = "123456";
  const hash = await hashPassword(password);

  assert.equal(await bcrypt.compare(password, hash), true);
});
