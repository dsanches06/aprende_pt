import bcrypt from "bcryptjs";

/** Gera o hash bcrypt validado pelo seed PostgreSQL. */
export async function hashTeacherPassword(password: string): Promise<string> {
  if (password.length < 6 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error(
      "A palavra-passe tem de ter pelo menos 6 caracteres e até 72 bytes UTF-8.",
    );
  }
  return bcrypt.hash(password, 12);
}
