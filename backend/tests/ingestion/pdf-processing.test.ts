import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { isOpenLicenseUrl } from "../../src/modules/ingestion/connectors/pdf-license.js";
import {
  extractPdfPages,
  withTemporaryPdf,
} from "../../src/modules/ingestion/pdf-text-extractor.js";

/** Cria um PDF sintético de uma página para testar extração sem conteúdo externo. */
function createTextPdf(text: string): Buffer {
  const stream = `BT\n/F1 12 Tf\n72 720 Td\n(${text}) Tj\nET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream, "ascii")} >>\nstream\n${stream}\nendstream`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf, "ascii"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }

  const crossReferenceOffset = Buffer.byteLength(pdf, "ascii");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    pdf += `${offset.toString().padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\n`;
  pdf += `startxref\n${crossReferenceOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "ascii");
}

/** Confirma que só as licenças abertas suportadas passam a validação. */
test("a validação aceita licenças abertas e rejeita restrições", () => {
  assert.equal(
    isOpenLicenseUrl("https://creativecommons.org/licenses/by/4.0/"),
    true,
  );
  assert.equal(
    isOpenLicenseUrl("https://creativecommons.org/licenses/by-sa/4.0"),
    true,
  );
  assert.equal(
    isOpenLicenseUrl(
      "https://creativecommons.org/publicdomain/zero/1.0/",
    ),
    true,
  );
  assert.equal(
    isOpenLicenseUrl("https://creativecommons.org/licenses/by-nc/4.0/"),
    false,
  );
  assert.equal(
    isOpenLicenseUrl("https://creativecommons.org/licenses/by-nd/4.0/"),
    false,
  );
  assert.equal(isOpenLicenseUrl(undefined), false);
});

/** Confirma a extração de texto e a remoção do PDF temporário após sucesso. */
test("o PDF temporário é removido depois de persistir o texto extraído", async () => {
  let temporaryPath = "";
  const pages = await withTemporaryPdf(
    createTextPdf("Texto aberto para teste"),
    async (filePath) => {
      temporaryPath = filePath;
      assert.equal(existsSync(filePath), true);
      return extractPdfPages(filePath);
    },
  );

  assert.match(pages[0]?.extractedText ?? "", /Texto aberto para teste/);
  assert.equal(existsSync(temporaryPath), false);
});

/** Confirma a remoção do ficheiro temporário mesmo quando o processamento falha. */
test("o PDF temporário é removido depois de uma falha de processamento", async () => {
  let temporaryPath = "";

  await assert.rejects(
    withTemporaryPdf(createTextPdf("Texto de teste"), async (filePath) => {
      temporaryPath = filePath;
      throw new Error("Falha de extração simulada.");
    }),
    /Falha de extração simulada/,
  );

  assert.equal(existsSync(temporaryPath), false);
});

/** Confirma que PDFs sem camada de texto falham e são removidos sem OCR. */
test("PDFs digitalizados sem texto são rejeitados e removidos", async () => {
  let temporaryPath = "";

  await assert.rejects(
    withTemporaryPdf(createTextPdf(""), async (filePath) => {
      temporaryPath = filePath;
      return extractPdfPages(filePath);
    }),
    /requerem OCR/,
  );

  assert.equal(existsSync(temporaryPath), false);
});
