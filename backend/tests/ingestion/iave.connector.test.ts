import assert from "node:assert/strict";
import test from "node:test";
import { discoverIavePdfLinks } from "../../src/modules/ingestion/connectors/iave.connector.js";
import { createRobotsAwareSourceClient } from "../../src/modules/ingestion/connectors/robots-policy.js";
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

/** Confirma que só uma licença aberta explicitamente ligada ao PDF é aceite. */
test("o parser associa apenas licenças abertas explícitas a cada PDF", () => {
  const documents = parseSameOriginPdfLinks(
    `
      <a href="/provas/aberta.pdf"
         data-license-url="https://creativecommons.org/licenses/by/4.0/">Aberta</a>
      <a href="/provas/restrita.pdf"
         data-license-url="https://creativecommons.org/licenses/by-nc/4.0/">Restrita</a>
      <a href="/provas/sem-licenca.pdf">Sem licença</a>
    `,
    "https://iave.pt/provas-e-exames/arquivo/",
  );

  assert.equal(
    documents.find((document) => document.url.endsWith("aberta.pdf"))
      ?.licenseUrl,
    "https://creativecommons.org/licenses/by/4.0/",
  );
  assert.equal(
    documents.find((document) => document.url.endsWith("restrita.pdf"))
      ?.licenseUrl,
    undefined,
  );
  assert.equal(
    documents.find((document) => document.url.endsWith("sem-licenca.pdf"))
      ?.licenseUrl,
    undefined,
  );

  const cardDocuments = parseSameOriginPdfLinks(
    `
      <article>
        <a href="/provas/cartao-aberto.pdf">Documento aberto</a>
        <a rel="license" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA</a>
      </article>
      <article>
        <a href="/provas/cartao-sem-licenca.pdf">Documento sem licença</a>
        <a rel="license" href="https://creativecommons.org/licenses/by-nc/4.0/">CC BY-NC</a>
      </article>
      <div class="resource-card">
        <div class="resource-title">
          <a href="/provas/cartao-aninhado.pdf">Documento aninhado</a>
        </div>
        <div class="resource-license">
          <a rel="license" href="https://creativecommons.org/licenses/by/4.0/">CC BY</a>
        </div>
      </div>
    `,
    "https://iave.pt/provas-e-exames/arquivo/",
  );

  assert.equal(
    cardDocuments.find((document) =>
      document.url.endsWith("cartao-aberto.pdf"),
    )?.licenseUrl,
    "https://creativecommons.org/licenses/by-sa/4.0/",
  );
  assert.equal(
    cardDocuments.find((document) =>
      document.url.endsWith("cartao-sem-licenca.pdf"),
    )?.licenseUrl,
    undefined,
  );
  assert.equal(
    cardDocuments.find((document) =>
      document.url.endsWith("cartao-aninhado.pdf"),
    )?.licenseUrl,
    "https://creativecommons.org/licenses/by/4.0/",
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

/** Confirma que a política permite transferir PDFs autorizados pelo robots.txt. */
test("a política robots permite um PDF autorizado e válido", async () => {
  const pdfBytes = Buffer.from("%PDF-1.4 conteúdo de teste");
  const { fetcher, requests } = createFetchQueue([
    makeResponse("User-agent: *\nAllow: /\nCrawl-delay: 0", "text/plain"),
    new Response(pdfBytes, {
      status: 200,
      headers: { "content-type": "application/pdf" },
    }),
  ]);
  const client = await createRobotsAwareSourceClient(
    "https://iave.pt/provas-e-exames/arquivo/",
    fetcher,
  );

  const downloaded = await client.fetchPdf("https://iave.pt/docs/prova.pdf");

  assert.deepEqual(Buffer.from(downloaded), pdfBytes);
  assert.deepEqual(requests, [
    "https://iave.pt/robots.txt",
    "https://iave.pt/docs/prova.pdf",
  ]);
});

/** Confirma que robots.txt pode bloquear um PDF sem o transferir. */
test("a política robots não transfere PDFs bloqueados", async () => {
  const { fetcher, requests } = createFetchQueue([
    makeResponse(
      "User-agent: *\nDisallow: /docs/prova.pdf\nCrawl-delay: 0",
      "text/plain",
    ),
  ]);
  const client = await createRobotsAwareSourceClient(
    "https://iave.pt/provas-e-exames/arquivo/",
    fetcher,
  );

  await assert.rejects(
    client.fetchPdf("https://iave.pt/docs/prova.pdf"),
    /robots\.txt não permite/,
  );
  assert.deepEqual(requests, ["https://iave.pt/robots.txt"]);
});
