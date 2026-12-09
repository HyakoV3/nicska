// De onde vem a câmera da gravação (V1c): o fluxo da prévia, se ela tem imagem viva (emprestado: o Android não abre a mesma câmera duas vezes), ou uma
// câmera aberta agora pelo gravador, com recuo de qualidade e com limite de tempo (uma câmera que nunca responde prenderia o Standby em "preparando").
import { abrirCameraComRecuo } from "./camera";
import { motivoDaCamera, pararFaixas, type FabricasDeVideo, type MotivoSemVideo } from "./fabricasDeVideo";
import { ladoMenorDoFluxo, qualidadeEntregue, type Camera, type Qualidade } from "./formato";
import type { CameraDaGravacao } from "./gravacaoDeVideo";

/** Quanto se espera a câmera abrir (ms): sem limite, uma câmera que nunca responde prenderia o Standby em "preparando". */
export const LIMITE_DA_CAMERA_MS = 10_000;

/** A câmera escolhida e a qualidade que ela entrega (o bitrate segue ela: um 4K que veio em 1080p grava com o bitrate do 1080p). */
export type CameraEscolhida = { camera: CameraDaGravacao; qualidade: Qualidade };
/** O que se pediu: a câmera, a qualidade e, se ligada, quem lê o fluxo da prévia (lido agora, não quando o Standby foi pedido: A1). */
export type PedidoDeCamera = { camera: Camera; qualidade: Qualidade; fluxoDaPrevia?: () => MediaStream | null };
/** O pedido, mais quem diz se a tentativa ainda é a atual (uma câmera que chega depois de cancelada é solta). */
export type AberturaDaCamera = PedidoDeCamera & { vigente: () => boolean };

/** A câmera da prévia, emprestada, se ela ainda tem imagem viva; senão nulo (aí o gravador abre a câmera ele mesmo). */
export function cameraDaPrevia(p: PedidoDeCamera): CameraEscolhida | null {
  const fluxo = cameraViva(p.fluxoDaPrevia?.());
  if (!fluxo) return null;
  const camera = { fluxo, emprestada: true };
  return { camera, qualidade: qualidadeEntregue(p.qualidade, ladoMenorDoFluxo(fluxo)) };
}

/** Abre a câmera do gravador. Devolve o motivo de seguir só com áudio; cancelada enquanto abria (`vigente` falso), solta a câmera e dá "falhou". */
export async function abrirCameraPropria(f: FabricasDeVideo, a: AberturaDaCamera): Promise<CameraEscolhida | MotivoSemVideo> {
  if (!f.temCamera()) return "sem_camera";
  const aberta = await abrirCameraComRecuo(comLimite(f), a.camera, a.qualidade).catch(motivoDaCamera);
  if (typeof aberta === "string") return aberta;
  const camera = { fluxo: aberta.fluxo, emprestada: false };
  if (a.vigente()) return { camera, qualidade: aberta.entregue };
  pararFaixas(aberta.fluxo); // cancelada enquanto a câmera abria: ela não pode ficar ligada
  return "falhou";
}

/** O `abrirCamera` das fábricas, mas que desiste depois de `LIMITE_DA_CAMERA_MS`; uma câmera que chega depois disso é solta na hora. */
const comLimite = (f: FabricasDeVideo) => (restricoes: MediaStreamConstraints) => abrirComLimite(() => f.abrirCamera(restricoes));

async function abrirComLimite(abrir: () => Promise<MediaStream>): Promise<MediaStream> {
  const pedido = abrir(); // dentro da função assíncrona: uma falha síncrona vira promessa recusada, como antes
  const relogio = prazo(LIMITE_DA_CAMERA_MS);
  const chegou = await Promise.race([pedido, relogio.vencido]).finally(relogio.cancelar);
  if (chegou) return chegou;
  void pedido.then(pararFaixas, () => {});
  throw Object.assign(new Error("a câmera não respondeu"), { name: "TimeoutError" });
}

/** Um relógio de `ms`: `vencido` resolve com nulo quando o tempo acaba; `cancelar` o desarma. */
function prazo(ms: number): { vencido: Promise<null>; cancelar: () => void } {
  let id: ReturnType<typeof setTimeout> | undefined;
  const vencido = new Promise<null>((ok) => (id = setTimeout(ok, ms, null)));
  return { vencido, cancelar: () => clearTimeout(id) };
}

/** O fluxo da prévia, se ainda tem imagem viva (uma faixa encerrada não grava nada). */
function cameraViva(fluxo: MediaStream | null | undefined): MediaStream | null {
  return fluxo?.getVideoTracks().some((t) => t.readyState !== "ended") ? fluxo : null;
}

/** A geração da tentativa: `nova` avança e devolve quem diz se ela ainda é a atual; `avancar` (cancelar) torna obsoleta a que estava. */
export function geracoes(): { nova: () => () => boolean; avancar: () => void } {
  let atual = 0;
  return {
    nova: () => {
      const minha = ++atual;
      return () => minha === atual;
    },
    avancar: () => void atual++,
  };
}
