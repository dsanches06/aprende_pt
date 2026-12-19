import assert from "node:assert/strict";
import test from "node:test";
import {
  createCurriculumAIProviders,
  readCurriculumAIConfig,
} from "../../src/modules/curriculum/ai/providers.js";

/** Confirma fallback padrão do Groq em 20b e depois 120b. */
test("configura Gemini primeiro e Groq 20b/120b por ordem", () => {
  const config = readCurriculumAIConfig({
    GEMINI_API_KEY: "gemini-test",
    GROQ_API_KEY: "groq-test",
  });
  const providers = createCurriculumAIProviders(config);

  assert.deepEqual(
    providers.map((provider) => `${provider.name}:${provider.model}`),
    [
      "Gemini:gemini-3.5-flash-lite",
      "Groq:openai/gpt-oss-20b",
      "Groq:openai/gpt-oss-120b",
    ],
  );
});

/** Remove modelos Groq repetidos na configuração local. */
test("elimina modelos Groq duplicados sem alterar a ordem", () => {
  const config = readCurriculumAIConfig({
    GEMINI_API_KEY: "gemini-test",
    GROQ_API_KEY: "groq-test",
    GROQ_MODEL: "openai/gpt-oss-20b",
    GROQ_FALLBACK_MODELS:
      " openai/gpt-oss-120b, openai/gpt-oss-20b,openai/gpt-oss-120b ",
  });

  assert.deepEqual(config.groqFallbackModels, [
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
  ]);
});
