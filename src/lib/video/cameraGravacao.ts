// A gravação de um pedido do Diagnóstico da câmera: escolhe um tipo que o MediaRecorder aceite, grava durante a medição e depois reproduz o arquivo para contar os
// quadros que saíram de verdade. Fica separado de `cameraTeste.ts` para cada um cuidar de uma coisa.
import type { PedidoDeTeste } from "./cameraEstrategias";
import { medirQuadrosDoVideo, type Medida, type QuadrosMedidos } from "./cameraMedicaoDeFps";
import { limparVideo, tocarArquivo } from "./cameraPrevia";

export type Gravacao = { tipo: string; bytes: number; blob: Blob };

const FORMATOS_DE_GRAVACAO = ["video/webm;codecs=vp8", "video/webm;codecs=vp9", "video/webm", "video/mp4"] as const;

type Gravando = { gravador: MediaRecorder; pedacos: Blob[]; tipo: string };
type FluxoGravavel = { pedido: PedidoDeTeste; fluxo: MediaStream };
type AlvoDoArquivo = { video: HTMLVideoElement; blob: Blob; limiarMs: number };
type ArquivoEmReproducao = { video: HTMLVideoElement; url: string; limiarMs: number };

/** O tipo de vídeo que o MediaRecorder aceita, ou nulo sem MediaRecorder/nenhum tipo. */
function tipoDeGravacao(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  return FORMATOS_DE_GRAVACAO.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

async function iniciarGravacao({ fluxo, tipo }: { fluxo: MediaStream; tipo: string }): Promise<Gravando> {
  const pedacos: Blob[] = [];
  const gravador = new MediaRecorder(fluxo, { mimeType: tipo });
  gravador.ondataavailable = (e) => {
    if (e.data.size) pedacos.push(e.data);
  };
  gravador.start(250);
  return { gravador, pedacos, tipo };
}

/** Para o gravador e espera o último pedaço; devolve o blob (nulo se nada saiu). */
async function pararGravador({ gravador, pedacos, tipo }: Gravando): Promise<Gravacao | null> {
  await new Promise<void>((ok) => {
    gravador.onstop = () => ok();
    gravador.stop();
  });
  const blob = new Blob(pedacos, { type: tipo });
  return blob.size ? { tipo, bytes: blob.size, blob } : null;
}

const pararSeAtivo = (gravador: MediaRecorder): void => {
  if (gravador.state !== "inactive") gravador.stop();
};

async function medirEGravar({ gravador, pedacos, tipo }: Gravando, durante: () => Promise<Medida>): Promise<{ medida: Medida; gravacao: Gravacao | null }> {
  const medida = await durante();
  const gravacao = await pararGravador({ gravador, pedacos, tipo });
  return { medida, gravacao };
}

async function medidaGravando({ fluxo, tipo }: { fluxo: MediaStream; tipo: string }, durante: () => Promise<Medida>): Promise<{ medida: Medida; gravacao: Gravacao | null }> {
  const { gravador, pedacos } = await iniciarGravacao({ fluxo, tipo });
  const gravando: Gravando = { gravador, pedacos, tipo };
  try {
    return await medirEGravar(gravando, durante);
  } finally {
    pararSeAtivo(gravador);
  }
}

async function medidaSemGravacao(durante: () => Promise<Medida>): Promise<{ medida: Medida; gravacao: Gravacao | null }> {
  return { medida: await durante(), gravacao: null };
}

/** Roda `durante` com o gravador ligado (se o aparelho grava); devolve o resultado da medição e o blob. */
export async function medirComGravacao({ pedido, fluxo }: FluxoGravavel, durante: () => Promise<Medida>): Promise<{ medida: Medida; gravacao: Gravacao | null }> {
  const tipo = pedido.gravador ? tipoDeGravacao() : null;
  return tipo ? medidaGravando({ fluxo, tipo }, durante) : medidaSemGravacao(durante);
}

async function medirUrl({ video, url, limiarMs }: ArquivoEmReproducao): Promise<QuadrosMedidos | null> {
  await tocarArquivo({ video, url });
  return medirQuadrosDoVideo({ video, ms: 1500, limiarMs });
}

/** Reproduz o vídeo GRAVADO no mesmo <video> e conta os quadros dele (1,5 s); nulo se não tocar. */
export async function medirArquivoGravado({ video, blob, limiarMs }: AlvoDoArquivo): Promise<QuadrosMedidos | null> {
  const url = URL.createObjectURL(blob);
  const alvo: ArquivoEmReproducao = { video, url, limiarMs };
  try {
    return await medirUrl(alvo);
  } finally {
    limparVideo({ video, url });
  }
}
