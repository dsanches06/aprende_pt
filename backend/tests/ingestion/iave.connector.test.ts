import assert from "node:assert/strict";
import test from "node:test";
import { discoverIavePdfLinks } from "../../src/modules/ingestion/connectors/iave.connector.js";
import { parseSameOriginPdfLinks } from "../../src/modules/ingestion/connectors/pdf-link-parser.js";
import { fetchRobotsAllowedHtmlPage } from "../../src/modules/ingestion/connectors/robots-policy.js";
import { createFetchQueue, makeResponse } from "./connector-test-utils.js";

/** Confirma que o parser conserva apenas PDFs HTTPS do domínio da fonte. */
test("o parser comum filtra PDFs externos e deduplica URLs", () => {
  const html = `
    <a href="/provas/prova.pdf">Prova final</a>
    <a href="https://iave.pt/provas/prova.pdf">Duplicado</a>
    <a href="https://outro.pt/prova.pdf">Origem externa</a>
    <a href="/provas/pagina.html">Página HTML</a>
  `;

  assert.deepEqual(
    parseSameOriginPdfLinks(html, "https://iave.pt/provas-e-exames/arquivo/"),
    [
      {
        title: "Prova final",
        url: "https://iave.pt/provas/prova.pdf",
        mimeType: "application/pdf",
      },
    ],
  );
});

/** Confirma que o conector IAVE consulta robots.txt antes da página do arquivo. */
test("o conector IAVE verifica robots.txt antes de descobrir PDFs", async () => {
  const { fetcher, requests } = createFetchQueue([
    makeResponse(
      "User-agent: *\nAllow: /\nCrawl-delay: 0",
      "text/plain",
    ),
    makeResponse(
      '<a href="/provas/prova.pdf">Prova IAVE</a>',
      "text/html",
    ),
  ]);

  const documents = await discoverIavePdfLinks(fetcher);

  assert.deepEqual(
    requests,
    [
      "https://iave.pt/robots.txt",
      "https://iave.pt/provas-e-exames/arquivo/",
    ],
  );
  assert.equal(documents[0]?.title, "Prova IAVE");
});

/** Confirma que regras robots.txt que bloqueiam a página impedem a consulta. */
test("o conector não consulta páginas bloqueadas por robots.txt", async () => {
  const { fetcher, requests } = createFetchQueue([
    makeResponse(
      "User-agent: *\nDisallow: /",
      "text/plain",
    ),
  ]);

  await assert.rejects(
    discoverIavePdfLinks(fetcher),
    /robots\.txt não permite/,
  );
  assert.deepEqual(requests, ["https://iave.pt/robots.txt"]);
});

/** Confirma que um Crawl-delay demasiado elevado falha em vez de ser ignorado. */
test("o conector interrompe a recolha perante um Crawl-delay não representável", async () => {
  const { fetcher, requests } = createFetchQueue([
    makeResponse(
      "User-agent: *\nAllow: /\nCrawl-delay: 2147484",
      "text/plain",
    ),
  ]);

  await assert.rejects(
    discoverIavePdfLinks(fetcher),
    /Crawl-delay demasiado elevado/,
  );
  assert.deepEqual(requests, ["https://iave.pt/robots.txt"]);
});

/** Confirma que erros ao obter robots.txt interrompem a recolha de forma explícita. */
test("a consulta falha se robots.txt não estiver disponível", async () => {
  const { fetcher, requests } = createFetchQueue([
    new Response("Not found", { status: 404 }),
  ]);

  await assert.rejects(
    fetchRobotsAllowedHtmlPage("https://iave.pt/provas-e-exames/arquivo/", fetcher),
    /HTTP 404/,
  );
  assert.deepEqual(requests, ["https://iave.pt/robots.txt"]);
});
