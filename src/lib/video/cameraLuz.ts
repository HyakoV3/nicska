// A luz da cena no Diagnóstico da câmera: a luminância média de um quadro do <video> reduzido a 32×32. Serve para não concluir "é a WebView" quando a cena estava
// escura e a exposição automática derrubou o fps. Tudo é opcional: sem imagem ou sem canvas, nulo, e nada lança.

function contextoDeLeitura(): CanvasRenderingContext2D | null {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  return canvas.getContext("2d", { willReadFrequently: true });
}

/** A média de `0,2126 R + 0,7152 G + 0,0722 B` (0 a 255) levada a 0..1, com duas casas. */
function mediaDeLuminancia(dados: Uint8ClampedArray): number {
  let soma = 0;
  for (let i = 0; i < dados.length; i += 4) soma += 0.2126 * dados[i]! + 0.7152 * dados[i + 1]! + 0.0722 * dados[i + 2]!;
  const pixels = dados.length / 4;
  return pixels ? Math.round((soma / pixels / 255) * 100) / 100 : 0;
}

/** A luz média da cena (0 a 1, luminância Rec. 709), lida de um quadro do <video> reduzido a 32×32; nulo sem imagem ou sem canvas. */
export function luminanciaDoVideo({ video }: { video: HTMLVideoElement }): number | null {
  if (!video.videoWidth || !video.videoHeight) return null;
  const ctx = contextoDeLeitura();
  if (!ctx) return null;
  try {
    ctx.drawImage(video, 0, 0, 32, 32);
    return mediaDeLuminancia(ctx.getImageData(0, 0, 32, 32).data);
  } catch {
    return null;
  }
}
