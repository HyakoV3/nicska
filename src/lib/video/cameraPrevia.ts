// Os passos de vídeo que o Diagnóstico da câmera repete em todo pedido: ligar o fluxo no <video>, esperar o primeiro quadro, tocar um arquivo gravado e limpar.
// Ficam aqui para a medição e a gravação usarem o mesmo comportamento.

/** Para todas as faixas do fluxo. */
export const pararFluxo = (fluxo: MediaStream | null): void => fluxo?.getTracks().forEach((t) => t.stop());

/** Liga o fluxo ao <video> mudo e dá o play; o play recusado não impede a medição (o quadro pode chegar mesmo assim). */
export async function ligarPrevia(video: HTMLVideoElement, fluxo: MediaStream): Promise<void> {
  video.muted = true;
  video.playsInline = true;
  video.srcObject = fluxo;
  await video.play().catch(() => {});
}

type Espera = { video: HTMLVideoElement; signal?: AbortSignal; ok: (chegou: boolean) => void };

/** Os ganchos de uma espera de primeiro quadro, para o `fim` desfazer todos (o `loadeddata` e o rVFC ficariam no <video> compartilhado e disparariam no pedido seguinte). */
type Ganchos = { limite?: ReturnType<typeof setTimeout>; aoCarregar: () => void; aoAbortar: () => void; idQuadro: number | null };

function desfazer({ video, signal }: Espera, g: Ganchos): void {
  clearTimeout(g.limite);
  video.removeEventListener("loadeddata", g.aoCarregar);
  signal?.removeEventListener("abort", g.aoAbortar);
  if (g.idQuadro !== null) video.cancelVideoFrameCallback?.(g.idQuadro);
}

const temCallbackDeQuadro = (video: HTMLVideoElement): boolean => typeof video.requestVideoFrameCallback === "function";

function ligarGanchos(e: Espera): void {
  let fechado = false;
  const g: Ganchos = { aoCarregar: () => fim(true), aoAbortar: () => fim(false), idQuadro: null };
  const fim = (chegou: boolean): void => {
    if (fechado) return;
    fechado = true;
    desfazer(e, g);
    e.ok(chegou);
  };
  g.limite = setTimeout(() => fim(false), 4000);
  e.video.addEventListener("loadeddata", g.aoCarregar);
  if (temCallbackDeQuadro(e.video)) g.idQuadro = e.video.requestVideoFrameCallback(() => fim(true));
  e.signal?.addEventListener("abort", g.aoAbortar);
  if (e.signal?.aborted) fim(false);
}

/** Espera o primeiro quadro (até 4 s, ou até o cancelamento); sem `requestVideoFrameCallback`, o `loadeddata` serve. */
export function esperarPrimeiroQuadro(video: HTMLVideoElement, signal?: AbortSignal): Promise<boolean> {
  return new Promise((ok) => ligarGanchos({ video, signal, ok }));
}

/** Aponta o <video> para o arquivo gravado e espera o primeiro quadro. */
export async function tocarArquivo({ video, url, signal }: { video: HTMLVideoElement; url: string; signal?: AbortSignal }): Promise<void> {
  video.srcObject = null;
  video.src = url;
  await video.play().catch(() => {});
  await esperarPrimeiroQuadro(video, signal);
}

/** Solta o arquivo do <video> e revoga a URL. */
export function limparVideo({ video, url }: { video: HTMLVideoElement; url: string }): void {
  video.pause();
  video.removeAttribute("src");
  video.load();
  URL.revokeObjectURL(url);
}
