import { GeminiProvider } from "./gemini.provider.js";
import { GroqProvider } from "./groq.provider.js";
import type { CurriculumAIProvider } from "./ai-provider.js";
import { AIConfigurationError } from "./errors.js";

/** Configuração Gemini primária, alternativo Gemini e último recurso Groq. */
export type CurriculumAIConfig = {
  geminiApiKey: string;
  geminiModel: string;
  geminiFallbackModel: string;
  groqApiKey: string;
  groqModel: string;
  groqFallbackModels: string[];
};

export type CurriculumAIProviderOptions = {
  geminiFallback?: boolean;
};

/** Lê uma variável de ambiente obrigatória sem expor o seu valor. */
function requiredEnvironmentValue(
  environment: NodeJS.ProcessEnv,
  name: string,
): string {
  /** Valor obrigatório depois de remover espaços exteriores. */
  const value = environment[name]?.trim();
  if (!value) {
    throw new AIConfigurationError(`${name} tem de estar configurada.`);
  }

  return value;
}

/** Lê modelos configuráveis, mantendo os padrões testados no fit-plan. */
export function readCurriculumAIConfig(
  environment: NodeJS.ProcessEnv = process.env,
): CurriculumAIConfig {
  /** Modelos Groq alternativos, normalizados e sem espaços vazios. */
  const groqFallbackModels = (
    environment.GROQ_FALLBACK_MODELS?.trim() || "openai/gpt-oss-120b"
  )
    .split(",")
    .map((model) => model.trim())
    .filter(Boolean);

  return {
    geminiApiKey: requiredEnvironmentValue(environment, "GEMINI_API_KEY"),
    geminiModel: environment.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite",
    geminiFallbackModel:
      environment.GEMINI_FALLBACK_MODEL?.trim() || "gemini-3.8-flash",
    groqApiKey: requiredEnvironmentValue(environment, "GROQ_API_KEY"),
    groqModel: environment.GROQ_MODEL?.trim() || "openai/gpt-oss-20b",
    groqFallbackModels: [...new Set(groqFallbackModels)],
  };
}

/** Cria o encadeamento Gemini e os modelos Groq de último recurso. */
export function createCurriculumAIProviders(
  config: CurriculumAIConfig,
  options: CurriculumAIProviderOptions = {},
): CurriculumAIProvider[] {
  return [
    new GeminiProvider({
      apiKey: config.geminiApiKey,
      model: config.geminiModel,
      ...(options.geminiFallback === false
        ? {}
        : { fallbackModel: config.geminiFallbackModel }),
    }),
    ...[...new Set([config.groqModel, ...config.groqFallbackModels])].map(
      (model) =>
        new GroqProvider({
          apiKey: config.groqApiKey,
          model,
        }),
    ),
  ];
}
