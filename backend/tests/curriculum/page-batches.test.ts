import assert from "node:assert/strict";
import test from "node:test";
import {
  createCurriculumPageBatches,
  MAX_BATCH_CHARACTERS,
} from "../../src/modules/curriculum/ai/page-batches.js";

/** Confirma que páginas são agrupadas sem exceder o tamanho configurado. */
test("divide páginas em lotes e preserva os números originais", () => {
  const batches = createCurriculumPageBatches([
    { pageNumber: 1, extractedText: "A".repeat(MAX_BATCH_CHARACTERS) },
    { pageNumber: 2, extractedText: "B" },
    { pageNumber: 3, extractedText: "C" },
  ]);

  assert.equal(batches.length, 2);
  assert.deepEqual(
    batches.map((batch) => batch.pages.map((page) => page.pageNumber)),
    [[1], [2, 3]],
  );
  assert.ok(
    batches.every((batch) => batch.characterCount <= MAX_BATCH_CHARACTERS),
  );
});

/** Rejeita uma página que não cabe num único pedido ao modelo. */
test("rejeita uma página acima do limite de texto por pedido", () => {
  assert.throws(
    () =>
      createCurriculumPageBatches([
        {
          pageNumber: 4,
          extractedText: "X".repeat(MAX_BATCH_CHARACTERS + 1),
        },
      ]),
    /excede o limite de texto/,
  );
});
