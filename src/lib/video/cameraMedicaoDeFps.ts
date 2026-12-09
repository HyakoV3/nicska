// A medição dos quadros que o <video> APRESENTA, pelo `requestVideoFrameCallback`: é o que a WebView mostra na tela, depois de receber e compor cada quadro.
// A coleta fica em `cameraColeta.ts`; a faixa de vídeo (o que a câmera entrega antes da apresentação) fica em `cameraTrilha.ts`.
import { coletar, type Registrar, type TempoDeMedicao } from "./cameraColeta";
import type { QuadrosMedidos } from "./cameraQuadros";

export type { Medida, QuadrosMedidos } from "./cameraQuadros";
export type { TempoDeMedicao } from "./cameraColeta";

const temCallbackDeQuadro = (video: HTMLVideoElement): boolean => typeof video.requestVideoFrameCallback === "function";

/** Assina o `requestVideoFrameCallback` do <video>; o `ativo` impede a corrente de continuar depois do fim. */
function assinarVideo(video: HTMLVideoElement, registrar: Registrar): () => void {
  let ativo = true;
  const passo = (agora: number) => {
    if (!ativo) return;
    registrar(agora);
    if (ativo) video.requestVideoFrameCallback(passo);
  };
  video.requestVideoFrameCallback(passo);
  return () => {
    ativo = false;
  };
}

/** Conta os quadros apresentados no <video> por `ms`; nulo se o navegador não tem `requestVideoFrameCallback`. */
export function medirQuadrosDoVideo(o: { video: HTMLVideoElement } & TempoDeMedicao): Promise<QuadrosMedidos | null> {
  return temCallbackDeQuadro(o.video) ? coletar(o, (registrar) => assinarVideo(o.video, registrar)) : Promise.resolve(null);
}
