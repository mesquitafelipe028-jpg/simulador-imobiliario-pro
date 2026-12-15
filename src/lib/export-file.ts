/**
 * Entrega de arquivo exportado (simulações salvas) sem abrir o JSON cru.
 *
 * No iPhone/iPad o atributo `download` de um link blob é ignorado por
 * navegadores como o Chrome iOS: o toque navega para o blob e mostra o
 * conteúdo na tela. Por isso, em aparelho de toque com Web Share de
 * arquivo, abrimos a folha de compartilhamento do sistema (salvar em
 * Arquivos, WhatsApp, Drive...). Onde isso não existe, download via blob
 * com o link no DOM e revoke tardio. Último recurso: copiar o conteúdo.
 */

export type ExportMethod = "share" | "download" | "copy";
export type ExportOutcome = "shared" | "downloaded" | "copied" | "cancelled" | "failed";

/** Nome amigável com a data local: cabenobolso-simulacoes-2026-12-15.json */
export function exportFileName(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `cabenobolso-simulacoes-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

export function chooseExportMethod(input: {
  canShareFiles: boolean;
  preferShare: boolean;
  canDownload: boolean;
}): ExportMethod {
  if (input.canShareFiles && input.preferShare) return "share";
  if (input.canDownload) return "download";
  if (input.canShareFiles) return "share";
  return "copy";
}

/** Superfícies do navegador usadas na entrega — injetáveis para testes. */
export interface ExportEnvironment {
  canShareFiles(file: File): boolean;
  share(file: File): Promise<void>;
  download(blob: Blob, fileName: string): void;
  copyText(text: string): Promise<void>;
  /** Aparelho de toque (celular/tablet): compartilhar é o caminho natural. */
  preferShare: boolean;
  canDownload: boolean;
}

function browserEnvironment(): ExportEnvironment {
  const nav = typeof navigator !== "undefined" ? navigator : undefined;
  return {
    canShareFiles: (file) => {
      try {
        return Boolean(nav?.canShare?.({ files: [file] }));
      } catch {
        return false;
      }
    },
    share: async (file) => {
      if (!nav?.share) throw new Error("Compartilhamento indisponível.");
      await nav.share({ files: [file], title: "Simulações do CabeNoBolso" });
    },
    download: (blob, fileName) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      link.rel = "noopener";
      // No DOM: fora dele, alguns navegadores tratam o clique como navegação.
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Revoke tardio: revogar na hora pode cancelar o download no iOS.
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    },
    copyText: async (text) => {
      if (!nav?.clipboard?.writeText) throw new Error("Área de transferência indisponível.");
      await nav.clipboard.writeText(text);
    },
    preferShare: (nav?.maxTouchPoints ?? 0) > 0,
    canDownload: typeof document !== "undefined",
  };
}

const isAbort = (error: unknown) =>
  error instanceof Error && (error.name === "AbortError" || /abort|cancel/i.test(error.message));

/**
 * Entrega o conteúdo como arquivo de verdade. Nunca navega para o JSON.
 * Cancelar a folha de compartilhamento não é erro: devolve "cancelled".
 */
export async function deliverExportFile(
  input: { content: string; fileName: string; mimeType?: string },
  env: ExportEnvironment = browserEnvironment(),
): Promise<ExportOutcome> {
  const mimeType = input.mimeType ?? "application/json";
  const file = new File([input.content], input.fileName, { type: mimeType });
  const method = chooseExportMethod({
    canShareFiles: env.canShareFiles(file),
    preferShare: env.preferShare,
    canDownload: env.canDownload,
  });

  if (method === "share") {
    try {
      await env.share(file);
      return "shared";
    } catch (error) {
      if (isAbort(error)) return "cancelled";
      // Compartilhar falhou por outro motivo: tenta baixar antes de desistir.
    }
  }

  if (method !== "copy") {
    try {
      env.download(new Blob([input.content], { type: mimeType }), input.fileName);
      return "downloaded";
    } catch {
      // Cai para a cópia abaixo.
    }
  }

  try {
    await env.copyText(input.content);
    return "copied";
  } catch {
    return "failed";
  }
}
