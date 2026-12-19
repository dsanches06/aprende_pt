import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { Pool } from "pg";
import {
  importCurriculumPdf,
} from "../../src/modules/curriculum/curriculum-pdf-importer.js";

/** Cria um PDF sintético de uma página para testar a importação local. */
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
  const xrefOffset = Buffer.byteLength(pdf, "ascii");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    pdf += `${offset.toString().padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\n`;
  pdf += `startxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "ascii");
}

/** Confirma que a importação guarda texto e mantém intacto o PDF de origem. */
test("importa PDF autorizado, extrai texto e não remove o ficheiro original", async () => {
  const temporaryDirectory = await mkdtemp(join(tmpdir(), "curriculum-import-test-"));
  const pdfPath = join(temporaryDirectory, "curriculum.pdf");
  const statements: string[] = [];
  const client = {
    async query(sql: string) {
      statements.push(sql);
      if (sql.includes("FROM educational_sources")) {
        return { rows: [{ id: 2 }], rowCount: 1 };
      }
      if (sql.includes("INSERT INTO documents")) {
        return { rows: [{ id: 5 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };
  const pool = {
    async connect() {
      return client;
    },
  } as unknown as Pool;

  try {
    await writeFile(pdfPath, createTextPdf("Objetivo curricular autorizado"));
    const result = await importCurriculumPdf(pool, {
      sourceId: 2,
      pdfPath,
      title: "Aprendizagens Essenciais",
      documentUrl: "https://example.org/curriculum.pdf",
      licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    });

    assert.equal(result.documentId, 5);
    assert.equal(result.pageCount, 1);
    assert.equal(result.alreadyImported, false);
    assert.ok(result.extractedCharacters > 0);
    assert.ok(statements.some((statement) => statement.includes("document_pages")));
    assert.ok(statements.includes("COMMIT"));
    assert.equal(existsSync(pdfPath), true);
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});

/** Bloqueia licenças restritivas antes de ler o caminho ou contactar a base. */
test("não importa um PDF com licença não comercial", async () => {
  const pool = {
    async connect() {
      throw new Error("A base de dados não deve ser consultada.");
    },
  } as unknown as Pool;

  await assert.rejects(
    importCurriculumPdf(pool, {
      sourceId: 2,
      pdfPath: "C:\\ficheiro-inexistente.pdf",
      title: "Material",
      documentUrl: "https://example.org/material.pdf",
      licenseUrl: "https://creativecommons.org/licenses/by-nc/4.0/",
    }),
    /licença CC BY, CC BY-SA ou CC0/,
  );
});
