import type {
  JsonGenerationProvider,
  JsonGenerationRequest,
} from "./ai-provider.js";
import type { JsonGenerationResponse } from "./ai-provider.js";
import { AIConfigurationError, AIProviderError } from "./errors.js";

/** Resultado que regista o fornecedor escolhido para cada lote. */
export type GeneratedBatch = JsonGenerationResponse & {
  provider: string;
};

/** Tenta fornecedores pela ordem indicada, só avançando após falhas transitórias. */
export async function generateJsonWithFallback(
  providers: JsonGenerationProvider[],
  request: JsonGenerationRequest,
  validateResponse?: (text: string) => void,
): Promise<GeneratedBatch> {
  if (providers.length === 0) {
    throw new AIConfigurationError(
      "Configura pelo menos um fornecedor de IA para gerar conteúdos.",
    );
  }

  /** Tenta cada fornecedor configurado enquanto a falha permitir recuperação. */
  for (const [index, provider] of providers.entries()) {
    try {
      /** Resposta gerada pelo fornecedor atual. */
      const response = await provider.generateJson(request);
      if (response.text.trim()) {
        if (validateResponse) {
          try {
            validateResponse(response.text);
          } catch (error) {
            throw new AIProviderError(
              `${provider.name} ${response.model} devolveu uma resposta incompatível com o formato esperado.`,
              error,
              { retryable: true },
            );
          }
        }
        return { ...response, provider: provider.name };
      }

      throw new AIProviderError(
        `${provider.name} ${response.model} devolveu uma resposta vazia.`,
        new Error("Resposta vazia."),
        { retryable: true },
      );
    } catch (error) {
      /** Próximo fornecedor elegível para fallback, se estiver configurado. */
      const nextProvider = providers[index + 1];
      if (
        !(error instanceof AIProviderError) ||
        !error.retryable ||
        !nextProvider
      ) {
        throw error;
      }

      console.warn(
        `Falha recuperável em ${provider.name} ${provider.model}; a tentar ${nextProvider.name} ${nextProvider.model}.`,
      );
    }
  }

  throw new AIProviderError(
    "Todos os fornecedores configurados falharam.",
    new Error("Não existe um fornecedor disponível."),
  );
}
