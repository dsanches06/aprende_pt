import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest } from "../src/services/apiClient";

/** Cria uma resposta HTTP JSON para simular o servidor da API. */
function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiRequest", () => {
  it("envia JSON, inclui o token e devolve o campo data", async () => {
    /** Resposta de sucesso simulada para um pedido autenticado. */
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ data: { id: 7 } }));
    vi.stubGlobal("fetch", fetchMock);

    /** Resultado tipado recebido do cliente HTTP. */
    const result = await apiRequest<{ id: number }>("/api/student/profile", {
      method: "PUT",
      token: "student-token",
      body: { schoolYearId: 5 },
    });

    expect(result).toEqual({ id: 7 });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/student\/profile$/),
      expect.objectContaining({
        method: "PUT",
        headers: expect.objectContaining({
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: "Bearer student-token",
        }),
        body: JSON.stringify({ schoolYearId: 5 }),
      }),
    );
  });

  it("expõe o código e a mensagem dos erros HTTP do backend", async () => {
    /** Erro de autenticação devolvido pelo backend. */
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        jsonResponse(
          {
            error: {
              code: "INVALID_CREDENTIALS",
              message: "Email ou palavra-passe incorretos.",
            },
          },
          401,
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiRequest("/api/auth/login")).rejects.toMatchObject({
      name: "ApiError",
      status: 401,
      code: "INVALID_CREDENTIALS",
      message: "Email ou palavra-passe incorretos.",
    });
  });

  it("rejeita respostas que não sejam JSON válido", async () => {
    /** Resposta malformada simulada para confirmar erro explícito. */
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("not-json", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiRequest("/api/test")).rejects.toBeInstanceOf(ApiError);
  });

  it("rejeita respostas sem o envelope data da API", async () => {
    /** Resposta sem o formato de dados definido pelo backend. */
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ result: "unexpected" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiRequest("/api/test")).rejects.toMatchObject({
      name: "ApiError",
      message: "A resposta da API não contém o campo esperado.",
    });
  });
});
