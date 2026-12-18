import assert from "node:assert/strict";
import test from "node:test";
import {
  discoverEduqaPdfLinks,
  parseEduqaArchiveIndexUrl,
} from "../../src/modules/ingestion/connectors/eduqa.connector.js";
import { parseSameOriginPdfLinks } from "../../src/modules/ingestion/connectors/pdf-link-parser.js";
import { createRobotsAwareSourceClient } from "../../src/modules/ingestion/connectors/robots-policy.js";
import { createFetchQueue, makeResponse } from "./connector-test-utils.js";

/** URL oficial da página de arquivo e do índice externo da EduQA. */
const EDUQA_ARCHIVE_URL = "https://eduqa.pt/arquivo-de-provas-e-exames/";

/** Confirma que o parser conserva apenas PDFs HTTPS do domínio indicado. */
test("o parser comum filtra PDFs externos e deduplica URLs", () => {
  const html = `
    <a href="/provas/prova.pdf">Prova final</a>
    <a href="https://eduqa.pt/provas/prova.pdf">Duplicado</a>
    <a href="https://outro.pt/prova.pdf">Origem externa</a>
    <a href="/provas/pagina.html">Página HTML</a>
  `;

  assert.deepEqual(
    parseSameOriginPdfLinks(html, EDUQA_ARCHIVE_URL),
    [
      {
        title: "Prova final",
        url: "https://eduqa.pt/provas/prova.pdf",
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
      <article>
        <a href="/provas/cartao-aberto.pdf">Documento aberto</a>
        <a rel="license" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA</a>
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
    EDUQA_ARCHIVE_URL,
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
    documents.find((document) => document.url.endsWith("cartao-aberto.pdf"))
      ?.licenseUrl,
    "https://creativecommons.org/licenses/by-sa/4.0/",
  );
  assert.equal(
    documents.find((document) => document.url.endsWith("cartao-aninhado.pdf"))
      ?.licenseUrl,
    "https://creativecommons.org/licenses/by/4.0/",
  );
});

/** Confirma que o salto para o arquivo só aceita o host S3 oficial esperado. */
test("o parser do arquivo EduQA rejeita índices de outros hosts", () => {
  assert.equal(
    parseEduqaArchiveIndexUrl(
      '<a href="https://arquivo-provas.s3.eu-west-1.amazonaws.com/index.html">Arquivo</a>',
    ),
    "https://arquivo-provas.s3.eu-west-1.amazonaws.com/index.html",
  );

  assert.throws(
    () =>
      parseEduqaArchiveIndexUrl(
        '<a href="https://outro.example/index.html">Arquivo</a>',
      ),
    /não indicou o índice esperado/,
  );
});

/** Confirma que ambos os hosts validam robots.txt antes da descoberta dos PDFs. */
test("o conector EduQA valida as regras do site e do arquivo S3", async () => {
  const indexUrl = "https://arquivo-provas.s3.eu-west-1.amazonaws.com/index.html";
  const { fetcher, requests } = createFetchQueue([
    makeResponse("User-agent: *\nAllow: /\nCrawl-delay: 0", "text/plain"),
    makeResponse(
      `<a href="${indexUrl}">Consulte o arquivo</a>`,
      "text/html",
    ),
    makeResponse("User-agent: *\nAllow: /\nCrawl-delay: 0", "text/plain"),
    makeResponse(
      `<article>
        <a href="/provas/prova.pdf">Prova EduQA</a>
        <a rel="license" href="https://creativecommons.org/licenses/by/4.0/">CC BY</a>
      </article>`,
      "text/html",
    ),
  ]);

  const documents = await discoverEduqaPdfLinks(fetcher);

  assert.deepEqual(requests, [
    "https://eduqa.pt/robots.txt",
    EDUQA_ARCHIVE_URL,
    "https://arquivo-provas.s3.eu-west-1.amazonaws.com/robots.txt",
    indexUrl,
  ]);
  assert.deepEqual(documents, [
    {
      title: "Prova EduQA",
      url: "https://arquivo-provas.s3.eu-west-1.amazonaws.com/provas/prova.pdf",
      mimeType: "application/pdf",
      licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    },
  ]);
});

/** Confirma que um robots.txt inacessível no arquivo impede consultar o índice. */
test("o conector não abre o arquivo S3 se robots.txt não estiver disponível", async () => {
  const indexUrl = "https://arquivo-provas.s3.eu-west-1.amazonaws.com/index.html";
  const { fetcher, requests } = createFetchQueue([
    makeResponse("User-agent: *\nAllow: /\nCrawl-delay: 0", "text/plain"),
    makeResponse(
      `<a href="${indexUrl}">Consulte o arquivo</a>`,
      "text/html",
    ),
    new Response("Forbidden", { status: 403 }),
  ]);

  await assert.rejects(discoverEduqaPdfLinks(fetcher), /HTTP 403/);
  assert.deepEqual(requests, [
    "https://eduqa.pt/robots.txt",
    EDUQA_ARCHIVE_URL,
    "https://arquivo-provas.s3.eu-west-1.amazonaws.com/robots.txt",
  ]);
});

/** Confirma que robots.txt que bloqueia a página oficial impede a consulta. */
test("o conector não consulta a página EduQA bloqueada", async () => {
  const { fetcher, requests } = createFetchQueue([
    makeResponse("User-agent: *\nDisallow: /", "text/plain"),
  ]);

  await assert.rejects(discoverEduqaPdfLinks(fetcher), /robots\.txt não permite/);
  assert.deepEqual(requests, ["https://eduqa.pt/robots.txt"]);
});

/** Confirma que um Crawl-delay não representável falha antes de consultar a página. */
test("o conector interrompe a recolha perante um Crawl-delay não representável", async () => {
  const { fetcher, requests } = createFetchQueue([
    makeResponse(
      "User-agent: *\nAllow: /\nCrawl-delay: 2147484",
      "text/plain",
    ),
  ]);

  await assert.rejects(
    discoverEduqaPdfLinks(fetcher),
    /Crawl-delay demasiado elevado/,
  );
  assert.deepEqual(requests, ["https://eduqa.pt/robots.txt"]);
});

/** Confirma que erros ao obter robots.txt interrompem a recolha explicitamente. */
test("a consulta falha se robots.txt não estiver disponível", async () => {
  const { fetcher, requests } = createFetchQueue([
    new Response("Not found", { status: 404 }),
  ]);

  await assert.rejects(
    createRobotsAwareSourceClient(EDUQA_ARCHIVE_URL, fetcher),
    /HTTP 404/,
  );
  assert.deepEqual(requests, ["https://eduqa.pt/robots.txt"]);
});

/** Confirma que a política permite transferir PDFs autorizados e válidos. */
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
    "https://arquivo-provas.s3.eu-west-1.amazonaws.com/index.html",
    fetcher,
  );

  const downloaded = await client.fetchPdf(
    "https://arquivo-provas.s3.eu-west-1.amazonaws.com/provas/prova.pdf",
  );

  assert.deepEqual(Buffer.from(downloaded), pdfBytes);
  assert.deepEqual(requests, [
    "https://arquivo-provas.s3.eu-west-1.amazonaws.com/robots.txt",
    "https://arquivo-provas.s3.eu-west-1.amazonaws.com/provas/prova.pdf",
  ]);
});

/** Confirma que robots.txt pode bloquear um PDF sem o transferir. */
test("a política robots não transfere PDFs bloqueados", async () => {
  const { fetcher, requests } = createFetchQueue([
    makeResponse(
      "User-agent: *\nDisallow: /provas/prova.pdf\nCrawl-delay: 0",
      "text/plain",
    ),
  ]);
  const client = await createRobotsAwareSourceClient(
    "https://arquivo-provas.s3.eu-west-1.amazonaws.com/index.html",
    fetcher,
  );

  await assert.rejects(
    client.fetchPdf(
      "https://arquivo-provas.s3.eu-west-1.amazonaws.com/provas/prova.pdf",
    ),
    /robots\.txt não permite/,
  );
  assert.deepEqual(requests, [
    "https://arquivo-provas.s3.eu-west-1.amazonaws.com/robots.txt",
  ]);
});
