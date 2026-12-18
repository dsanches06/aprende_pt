import assert from "node:assert/strict";
import test from "node:test";
import { parseDgePdfLinks } from "../../src/modules/ingestion/connectors/dge.connector.js";

/** Confirma que só são devolvidos PDFs HTTPS do domínio oficial da DGE. */
test("o conector DGE filtra e deduplica referências PDF", () => {
  const html = `
    <a>Sem destino</a>
    <a href="/docs/matematica.pdf"><strong>Matemática A</strong></a>
    <a href="https://www.dge.mec.pt/docs/matematica.pdf">Duplicado</a>
    <a href="https://example.org/outro.pdf">Externo</a>
    <a href="/docs/pagina.html">HTML</a>
    <a href="/docs/ciencias.pdf"></a>
  `;

  assert.deepEqual(parseDgePdfLinks(html), [
    {
      title: "Matemática A",
      url: "https://www.dge.mec.pt/docs/matematica.pdf",
      mimeType: "application/pdf",
    },
    {
      title: "ciencias",
      url: "https://www.dge.mec.pt/docs/ciencias.pdf",
      mimeType: "application/pdf",
    },
  ]);
});
