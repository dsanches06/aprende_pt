import { GoogleGenAI } from "@google/genai";
import type {
  CurriculumAIProvider,
  JsonGenerationProvider,
  JsonGenerationRequest,
  JsonGenerationResponse,
  TextGenerationChunkHandler,
  TextGenerationRequest,
} from "./ai-provider.js";
import { AIConfigurationError, AIProviderError, isRetryableProviderError } from "./errors.js";

/** Formato mínimo do cliente Gemini, injetável nos testes sem chamadas externas. */
type GeminiClient = {
  models: {
    generateContent(request: GeminiGenerateContentRequest): Promise<{ text?: string }>;
    generateContentStream?(
      request: GeminiGenerateContentRequest,
    ): Promise<AsyncIterable<{ text?: string }>>;
  };
};

/** Pedido Gemini limitado ao formato JSON usado pelo gerador curricular. */
type GeminiGenerateContentRequest = {
  model: string;
  contents: string;
  config: {
    responseMimeType?: "application/json";
    temperature?: number;
    maxOutputTokens: number;
  };
};

/** Configuração do Gemini e do modelo alternativo. */
export type GeminiProviderOptions = {
  apiKey: string;
  model: string;
  fallbackModel?: string;
  client?: GeminiClient;
};

/** Indica se o modelo Gemini suporta o parâmetro temperature. */
function supportsTemperature(model: string): boolean {
  /** Versão principal e secundária extraídas do nome do modelo. */
  const version = /^gemini-(\d+)(?:\.(\d+))?/.exec(model);
  if (!version) {
    return true;
  }

  /** Versão principal do modelo Gemini identificado. */
  const major = Number(version[1]);
  /** Versão secundária do modelo, considerada zero quando omitida. */
  const minor = Number(version[2] ?? 0);
  return major < 3 || (major === 3 && minor < 6);
}

/** Cliente Gemini com fallback entre modelos antes de passar ao próximo fornecedor. */
export class GeminiProvider implements
  JsonGenerationProvider,
  CurriculumAIProvider
{
  /** Nome público do fornecedor para registo e mensagens de erro. */
  readonly name = "Gemini";
  /** Modelo principal configurado para este fornecedor. */
  readonly model: string;
  /** Modelos ordenados para fallback dentro do próprio fornecedor. */
  private readonly models: string[];
  /** Cliente usado para enviar pedidos ao serviço Gemini. */
  private readonly client: GeminiClient;

  /** Cria o fornecedor Gemini e valida a chave antes de qualquer pedido. */
  constructor(options: GeminiProviderOptions) {
    if (!options.apiKey) {
      throw new AIConfigurationError("GEMINI_API_KEY não está configurada.");
    }

    this.model = options.model;
    this.models = [...new Set([options.model, options.fallbackModel].filter(
      (model): model is string => Boolean(model),
    ))];
    if (options.client) {
      this.client = options.client;
    } else {
      /** Cliente oficial criado quando não é injetado um substituto. */
      const sdkClient = new GoogleGenAI({ apiKey: options.apiKey });
      this.client = {
        models: {
          async generateContent(request) {
            /** Resposta produzida pelo cliente oficial Gemini. */
            const response = await sdkClient.models.generateContent(request);
            return { text: response.text };
          },
          async generateContentStream(request) {
            return sdkClient.models.generateContentStream(request);
          },
        },
      };
    }
  }

  /** Gera JSON e tenta o modelo alternativo em erros transitórios, incluindo HTTP 503. */
  async generateJson(
    request: JsonGenerationRequest,
  ): Promise<JsonGenerationResponse> {
    /** Tenta os modelos configurados pela ordem de prioridade definida. */
    for (const [index, model] of this.models.entries()) {
      try {
        /** Opções específicas do pedido Gemini em formato JSON. */
        const config: GeminiGenerateContentRequest["config"] = {
          responseMimeType: "application/json",
          maxOutputTokens: request.maxTokens,
          ...(supportsTemperature(model)
            ? { temperature: request.temperature }
            : {}),
        };
        /** Resposta bruta recebida do cliente Gemini. */
        const response = await this.client.models.generateContent({
          model,
          contents: `${request.systemPrompt}\n\n${request.userPrompt}`,
          config,
        });
        /** Texto JSON devolvido pelo modelo, ou string vazia sem conteúdo. */
        const text = response.text ?? "";

        if (!text.trim()) {
          throw new AIProviderError(
            `Gemini ${model} devolveu uma resposta vazia.`,
            new Error("Resposta vazia."),
            { retryable: true },
          );
        }

        if (index > 0) {
          console.warn(`Fallback Gemini utilizado: ${model}.`);
        }
        return { text, model };
      } catch (error) {
        /** Modelo seguinte disponível para fallback interno. */
        const nextModel = this.models[index + 1];
        /** Indica se o erro atual permite tentar outro modelo. */
        const retryable =
          error instanceof AIProviderError
            ? error.retryable
            : isRetryableProviderError(error);
        if (!nextModel || !retryable) {
          throw error instanceof AIProviderError
            ? error
            : new AIProviderError(
                `Falha ao chamar o modelo Gemini ${model}.`,
                error,
                { retryable },
              );
        }

        console.warn(
          `Falha transitória no Gemini ${model}; a tentar o modelo alternativo ${nextModel}.`,
        );
      }
    }

    throw new AIProviderError(
      "Não há modelos Gemini configurados.",
      new Error("Lista de modelos vazia."),
    );
  }

  /** Transmite a resposta em texto sem bufferizar o conteúdo completo. */
  async streamText(
    request: TextGenerationRequest,
    onChunk: TextGenerationChunkHandler,
  ): Promise<void> {
    const generateContentStream =
      this.client.models.generateContentStream;
    if (!generateContentStream) {
      throw new AIProviderError(
        "O cliente Gemini não suporta respostas em streaming.",
        new Error("Método generateContentStream indisponível."),
      );
    }

    let hasText = false;
    try {
      const stream = await generateContentStream({
        model: this.model,
        contents: `${request.systemPrompt}\n\n${request.userPrompt}`,
        config: {
          maxOutputTokens: request.maxTokens,
          ...(supportsTemperature(this.model)
            ? { temperature: request.temperature }
            : {}),
        },
      });

      for await (const chunk of stream) {
        const text = chunk.text ?? "";
        if (!text) continue;
        if (text.trim()) hasText = true;
        await onChunk(text);
      }

      if (!hasText) {
        throw new AIProviderError(
          `Gemini ${this.model} devolveu uma resposta vazia.`,
          new Error("Resposta vazia."),
          { retryable: true },
        );
      }
    } catch (error) {
      if (error instanceof AIProviderError) throw error;
      throw new AIProviderError(
        `Falha ao transmitir a resposta do Gemini ${this.model}.`,
        error,
        { retryable: isRetryableProviderError(error) },
      );
    }
  }
}
