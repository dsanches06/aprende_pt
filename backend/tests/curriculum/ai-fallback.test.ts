import assert from "node:assert/strict";
import test from "node:test";
import type { JsonGenerationProvider } from "../../src/modules/curriculum/ai/ai-provider.js";
import { generateJsonWithFallback } from "../../src/modules/curriculum/ai/fallback.js";
import { GeminiProvider } from "../../src/modules/curriculum/ai/gemini.provider.js";
import { AIProviderError } from "../../src/modules/curriculum/ai/errors.js";

const request = {
  systemPrompt: "Cria JSON.",
  userPrompt: "Gera um rascunho.",
  temperature: 0.2,
  maxTokens: 1024,
};

/** Cria um fornecedor falso para validar a ordem de fallback. */
function createProvider(
  name: string,
  model: string,
  generateJson: JsonGenerationProvider["generateJson"],
): JsonGenerationProvider {
  return { name, model, generateJson };
}

/** Confirma fallback Gemini secundário -> Groq após esgotar os modelos Gemini. */
test("percorre Gemini, os dois modelos Groq e termina no 120b", async () => {
  const calls: string[] = [];
  const gemini = new GeminiProvider({
    apiKey: "test-key",
    model: "gemini-primary",
    fallbackModel: "gemini-secondary",
    client: {
      models: {
        async generateContent({ model }) {
          calls.push(model);
          throw Object.assign(new Error("Service unavailable"), {
            status: 503,
          });
        },
      },
    },
  });
  const result = await generateJsonWithFallback(
    [
      gemini,
      createProvider("Groq", "openai/gpt-oss-20b", async () => {
        calls.push("openai/gpt-oss-20b");
        throw new AIProviderError(
          "Groq 20b indisponível.",
          Object.assign(new Error("Rate limit exceeded"), { status: 429 }),
          { retryable: true },
        );
      }),
      createProvider("Groq", "openai/gpt-oss-120b", async () => {
        calls.push("openai/gpt-oss-120b");
        return { text: '{"topics":[]}', model: "openai/gpt-oss-120b" };
      }),
    ],
    request,
  );

  assert.deepEqual(calls, [
    "gemini-primary",
    "gemini-secondary",
    "openai/gpt-oss-20b",
    "openai/gpt-oss-120b",
  ]);
  assert.equal(result.provider, "Groq");
  assert.equal(result.model, "openai/gpt-oss-120b");
});

/** Confirma que erros permanentes não consomem a quota de fallback. */
test("não usa Groq quando o erro Gemini não é transitório", async () => {
  let groqCalls = 0;
  await assert.rejects(
    generateJsonWithFallback(
      [
        createProvider("Gemini", "gemini-primary", async () => {
          throw new AIProviderError(
            "Pedido inválido.",
            Object.assign(new Error("Bad request"), { status: 400 }),
          );
        }),
        createProvider("Groq", "groq-backup", async () => {
          groqCalls += 1;
          return { text: "{}", model: "groq-backup" };
        }),
      ],
      request,
    ),
    { code: "AI_PROVIDER_ERROR" },
  );

  assert.equal(groqCalls, 0);
});

/** Usa o fornecedor seguinte quando a resposta não respeita o esquema JSON. */
test("usa Groq quando a resposta JSON do fornecedor anterior é inválida", async () => {
  const calls: string[] = [];
  const result = await generateJsonWithFallback(
    [
      createProvider("Gemini", "gemini-primary", async () => {
        calls.push("Gemini");
        return { text: '{"topics":', model: "gemini-primary" };
      }),
      createProvider("Groq", "groq-backup", async () => {
        calls.push("Groq");
        return { text: '{"topics":[]}', model: "groq-backup" };
      }),
    ],
    request,
    (text) => {
      JSON.parse(text);
    },
  );

  assert.deepEqual(calls, ["Gemini", "Groq"]);
  assert.equal(result.provider, "Groq");
});

/** Confirma fallback para o segundo modelo Gemini após uma resposta 503. */
test("Gemini tenta o modelo alternativo antes do fornecedor Groq", async () => {
  const requestedModels: string[] = [];
  const provider = new GeminiProvider({
    apiKey: "test-key",
    model: "gemini-primary",
    fallbackModel: "gemini-secondary",
    client: {
      models: {
        async generateContent({ model }) {
          requestedModels.push(model);
          if (model === "gemini-primary") {
            throw Object.assign(new Error("Service unavailable"), {
              status: 503,
            });
          }
          return { text: '{"topics":[]}' };
        },
      },
    },
  });

  const result = await provider.generateJson(request);

  assert.deepEqual(requestedModels, ["gemini-primary", "gemini-secondary"]);
  assert.equal(result.model, "gemini-secondary");
});
