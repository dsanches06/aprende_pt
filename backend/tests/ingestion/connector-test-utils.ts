/** Cria respostas HTTP sequenciais para testar conectores sem aceder à Internet. */
export function createFetchQueue(responses: Response[]): {
  fetcher: typeof fetch;
  requests: string[];
} {
  const requests: string[] = [];
  const fetcher: typeof fetch = async (input) => {
    requests.push(String(input));
    const response = responses.shift();
    if (!response) {
      throw new Error("Não há resposta HTTP de teste disponível.");
    }
    return response;
  };

  return { fetcher, requests };
}

/** Cria uma resposta com o tipo de conteúdo indicado para o cenário de teste. */
export function makeResponse(body: string, contentType: string): Response {
  return new Response(body, {
    status: 200,
    headers: { "content-type": contentType },
  });
}
