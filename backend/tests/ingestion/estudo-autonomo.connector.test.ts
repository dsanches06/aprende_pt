import assert from "node:assert/strict";
import test from "node:test";
import { discoverEstudoAutonomoPdfLinks } from "../../src/modules/ingestion/connectors/estudo-autonomo.connector.js";
import { createFetchQueue, makeResponse } from "./connector-test-utils.js";

/** Confirma que o conector Estudo Autónomo aplica a verificação de acesso. */
test("o conector Estudo Autónomo descobre PDFs apenas após robots.txt", async () => {
  const { fetcher, requests } = createFetchQueue([
    makeResponse(
      "User-agent: *\nAllow: /\nCrawl-delay: 0",
      "text/plain",
    ),
    makeResponse(
      '<a href="/materiais/recurso.pdf">Recurso de estudo</a>',
      "text/html",
    ),
  ]);

  const documents = await discoverEstudoAutonomoPdfLinks(fetcher);

  assert.deepEqual(
    requests,
    [
      "https://estudoautonomo.dge.mec.pt/robots.txt",
      "https://estudoautonomo.dge.mec.pt/",
    ],
  );
  assert.equal(documents[0]?.title, "Recurso de estudo");
});
