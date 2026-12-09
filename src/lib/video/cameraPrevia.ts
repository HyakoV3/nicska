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

/** O `fim` do primeiro quadro: limpa o prazo e resolve a promessa. */
function fimDoPrimeiroQuadro(ok: (chegou: boolean) => void, limite: ReturnType<typeof setTimeout>): (chegou: boolean) => void {
  return (chegou) => {
    clearTimeout(limite);
    ok(chegou);
  };
}

const assinarLoadedData = (video: HTMLVideoElement, fim: (chegou: boolean) => void): void => {
  video.addEventListener("loadeddata", () => fim(true), { once: true });
};

/** Espera o primeiro quadro (até 4 s); sem `requestVideoFrameCallback`, o `loadeddata` serve. */
export function esperarPrimeiroQuadro(video: HTMLVideoElement): Promise<boolean> {
  return new Promise((ok) => {
    const limite = setTimeout(() => ok(false), 4000);
    const fim = fimDoPrimeiroQuadro(ok, limite);
    video.requestVideoFrameCallback(() => fim(true));
    assinarLoadedData(video, fim);
  });
}

/** Aponta o <video> para o arquivo gravado e espera o primeiro quadro. */
export async function tocarArquivo({ video, url }: { video: HTMLVideoElement; url: string }): Promise<void> {
  video.srcObject = null;
  video.src = url;
  await video.play().catch(() => {});
  await esperarPrimeiroQuadro(video);
}

/** Solta o arquivo do <video> e revoga a URL. */
export function limparVideo({ video, url }: { video: HTMLVideoElement; url: string }): void {
  video.pause();
  video.removeAttribute("src");
  video.load();
  URL.revokeObjectURL(url);
}
