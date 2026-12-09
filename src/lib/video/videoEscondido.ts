// O <video> escondido que os dois motores de exportação (V3) tocam para ler os quadros: o próprio navegador decodifica o WebM (sem índice, C6, o pulo é ruim;
// tocar de ponta a ponta não depende dele) e o `requestVideoFrameCallback` entrega cada quadro com o `mediaTime` (o tempo DO QUADRO no vídeo, o mesmo
// encaixe que o player usa em sincronia.ts). Com o app escondido não chegam quadros: o vídeo pausa e retoma ao voltar (a janela pede para ficar aberto).
// O laço de quadros fica em tocadorDeQuadros.ts. Tudo que se abre aqui (URL de objeto, elemento) se solta em `soltar`, inclusive se a exportação foi cancelada ou falhou.
import { exportacaoCancelada } from "./cancelamento";
import { ouvir } from "./ouvintes";

export { tocarAteOFim, type AoPausar, type AoQuadro } from "./tocadorDeQuadros";

export type QuadroDoVideo = (agora: number, meta: { mediaTime: number }) => void;
export type VideoComQuadros = HTMLVideoElement & { requestVideoFrameCallback(cb: QuadroDoVideo): number; cancelVideoFrameCallback(h: number): void };
export type VideoEscondido = { el: VideoComQuadros; largura: number; altura: number; duracaoS: number | null; soltar: () => void };

/** O <video> fora da tela com o vídeo (mudo ou não) e o `soltar` que o libera já, com a URL. */
function criarVideo(blob: Blob, mudo: boolean): Pick<VideoEscondido, "el" | "soltar"> {
  const url = URL.createObjectURL(blob);
  const el = document.createElement("video") as VideoComQuadros;
  const soltar = () => {
    el.pause();
    el.removeAttribute("src");
    el.load(); // solta o decodificador do elemento já, sem esperar o coletor
    URL.revokeObjectURL(url);
  };
  Object.assign(el, { muted: mudo, playsInline: true, preload: "auto", src: url });
  return { el, soltar };
}

/** Largura, altura e duração (nula se não se sabe: WebM sem índice) do vídeo já com metadados; sem imagem, joga. */
function comMedidas(v: Pick<VideoEscondido, "el" | "soltar">): VideoEscondido {
  const { el } = v;
  if (!el.videoWidth || !el.videoHeight) throw new Error("exportar: vídeo sem imagem");
  const duracaoS = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null;
  return { el, largura: el.videoWidth, altura: el.videoHeight, duracaoS, soltar: v.soltar };
}

/** Como abrir: mudo ou não (o motor B precisa do som pelo WebAudio) e o cancelar da exportação. */
export type AberturaDoVideo = { mudo: boolean; sinal: AbortSignal };

/** Abre o vídeo num <video> fora da tela, mudo ou não, e espera os metadados. */
export async function abrirVideoEscondido(blob: Blob, { mudo, sinal }: AberturaDoVideo): Promise<VideoEscondido> {
  const video = criarVideo(blob, mudo);
  try {
    await esperarMetadados(video.el, sinal);
    return comMedidas(video);
  } catch (e) {
    video.soltar();
    throw e;
  }
}

/** Espera os metadados do elemento; `error` do elemento ou o cancelamento rejeitam. */
function esperarMetadados(el: HTMLVideoElement, sinal: AbortSignal): Promise<void> {
  return new Promise((ok, falha) => {
    const fim = (f: () => void) => () => (soltar(), f());
    const naoAbriu = () => falha(new Error(`exportar: o vídeo não abriu (${el.error?.code ?? "?"})`));
    const soltar = ouvir(
      [
        [el, "loadedmetadata", fim(ok)],
        [el, "error", fim(naoAbriu)],
        [sinal, "abort", fim(() => falha(exportacaoCancelada()))],
      ],
      true,
    );
  });
}
