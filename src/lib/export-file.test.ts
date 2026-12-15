/**
 * Testes da entrega do arquivo exportado (share no iOS, download, cópia).
 * Rodar: node --test src/lib/export-file.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chooseExportMethod,
  deliverExportFile,
  exportFileName,
  type ExportEnvironment,
} from "./export-file.ts";

const content = JSON.stringify({ app: "CabeNoBolso", tipo: "simulacoes-salvas", simulacoes: [] });

function fakeEnv(overrides: Partial<ExportEnvironment> = {}) {
  const calls: string[] = [];
  const env: ExportEnvironment = {
    canShareFiles: () => true,
    share: async (file) => {
      calls.push(`share:${file.name}:${file.type}`);
    },
    download: (_blob, fileName) => {
      calls.push(`download:${fileName}`);
    },
    copyText: async (text) => {
      calls.push(`copy:${text.length}`);
    },
    preferShare: true,
    canDownload: true,
    ...overrides,
  };
  return { env, calls };
}

test("nome do arquivo leva a data local", () => {
  assert.equal(exportFileName(new Date(2026, 11, 15)), "cabenobolso-simulacoes-2026-12-15.json");
  assert.equal(exportFileName(new Date(2027, 0, 5)), "cabenobolso-simulacoes-2027-01-05.json");
});

test("escolha do método: toque compartilha, computador baixa, sem nada copia", () => {
  assert.equal(
    chooseExportMethod({ canShareFiles: true, preferShare: true, canDownload: true }),
    "share",
  );
  assert.equal(
    chooseExportMethod({ canShareFiles: true, preferShare: false, canDownload: true }),
    "download",
  );
  assert.equal(
    chooseExportMethod({ canShareFiles: false, preferShare: true, canDownload: true }),
    "download",
  );
  assert.equal(
    chooseExportMethod({ canShareFiles: false, preferShare: true, canDownload: false }),
    "copy",
  );
});

test("celular/tablet: compartilha o arquivo .json, sem baixar nem copiar", async () => {
  const { env, calls } = fakeEnv();
  const outcome = await deliverExportFile(
    { content, fileName: "cabenobolso-simulacoes-2026-12-15.json" },
    env,
  );
  assert.equal(outcome, "shared");
  assert.deepEqual(calls, ["share:cabenobolso-simulacoes-2026-12-15.json:application/json"]);
});

test("computador: baixa o arquivo com o nome amigável", async () => {
  const { env, calls } = fakeEnv({ preferShare: false });
  const outcome = await deliverExportFile(
    { content, fileName: "cabenobolso-simulacoes-2026-12-15.json" },
    env,
  );
  assert.equal(outcome, "downloaded");
  assert.deepEqual(calls, ["download:cabenobolso-simulacoes-2026-12-15.json"]);
});

test("cancelar a folha de compartilhamento não vira erro nem download", async () => {
  const abort = new Error("Share canceled");
  abort.name = "AbortError";
  const { env, calls } = fakeEnv({
    share: async () => {
      throw abort;
    },
  });
  const outcome = await deliverExportFile({ content, fileName: "x.json" }, env);
  assert.equal(outcome, "cancelled");
  assert.deepEqual(calls, []);
});

test("share falhando por outro motivo cai para download", async () => {
  const { env, calls } = fakeEnv({
    share: async () => {
      throw new Error("NotAllowedError");
    },
  });
  const outcome = await deliverExportFile({ content, fileName: "x.json" }, env);
  assert.equal(outcome, "downloaded");
  assert.deepEqual(calls, ["download:x.json"]);
});

test("sem share e sem download, copia o conteúdo; se nem isso, falha limpa", async () => {
  const { env, calls } = fakeEnv({ canShareFiles: () => false, canDownload: false });
  assert.equal(await deliverExportFile({ content, fileName: "x.json" }, env), "copied");
  assert.deepEqual(calls, [`copy:${content.length}`]);

  const broken = fakeEnv({
    canShareFiles: () => false,
    canDownload: false,
    copyText: async () => {
      throw new Error("denied");
    },
  });
  assert.equal(await deliverExportFile({ content, fileName: "x.json" }, broken.env), "failed");
});
