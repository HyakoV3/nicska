// SPIKE S1, passo 3 (EXPERIMENTAL, descartável): uma execução do teste principal. Áudio pela `Escuta` real (gravador A), vídeo à parte (gravador B), detector contando estalos.
import { definirSonda, estadoDaTrilha } from "./cicloDeVida";
import { evento, liberarCameras, ultimoVideo } from "./estado.svelte";
import type { AmostraDeRelogio } from "./estatisticas";
import { abrirAudio, type AudioAberto } from "./gravacaoAudio";
import { contextoDaEscuta } from "../escutaOperacoes";
import { abrirVideo, contarEnquantoGrava, iniciarGravadorB, vigiarTrilha, type VideoAberto } from "./gravacaoVideo";
import type { Entrada } from "./relatorio";
import { relatarAudioA, relatarBateria, relatarDetector, relatarRelogio, relatarVideoB, type Medido } from "./relatorioDaGravacao";
import { FPS_DO_MODO, type Lado, type Modo } from "./restricoes";
import { testarReproducao } from "./reproducao";
import { lerBateria, porSegundos, simples } from "./util";

export type PedidoGravacao = { modo: Modo; segundos: number; lado: Lado; previa: HTMLVideoElement; aoEstalo: (total: number) => void; aoTempo: (s: number) => void };

/** Deixa passar `segundos`, amostrando o relógio do áudio contra o `performance.now()` a cada segundo. */
async function esperarGravando(p: PedidoGravacao, audio: AudioAberto): Promise<AmostraDeRelogio[]> {
  const amostras: AmostraDeRelogio[] = [];
  const amostrar = () => amostras.push({ perfMs: performance.now(), ctxS: contextoDaEscuta(audio.escuta)?.currentTime ?? 0 });
  amostrar();
  await porSegundos(p.segundos, (s) => {
    amostrar();
    p.aoTempo(s);
  });
  return amostras;
}

/** Grava de verdade: liga o gravador B (se há vídeo), espera, e para tudo. */
async function gravarPor({ p, audio, video }: Execucao): Promise<Medido> {
  const trilhas = [video?.trilha, audio.trilha].filter((t): t is MediaStreamTrack => !!t);
  const gravadorB = video ? iniciarGravadorB(trilhas) : null;
  const contador = video ? contarEnquantoGrava(p.previa) : null;
  const t0 = performance.now();
  const amostras = await esperarGravando(p, audio);
  const segundosB = (performance.now() - t0) / 1000;
  const fps = contador?.parar() ?? null;
  const settingsFim = video?.trilha?.getSettings ? simples(video.trilha.getSettings()) : null;
  return { amostras, blobB: (await gravadorB?.parar()) ?? null, gravadorB, segundosB, fps, settingsFim };
}

function guardarVideo(p: PedidoGravacao, m: Medido): void {
  if (!m.blobB || !m.gravadorB) return;
  Object.assign(ultimoVideo, { blob: m.blobB, pedacos: [...m.gravadorB.pedacos], modo: p.modo, mime: m.blobB.type, segundos: m.segundosB });
}

type Bat = Awaited<ReturnType<typeof lerBateria>>;
/** Uma execução em andamento: o pedido, o áudio e o vídeo abertos e a bateria do começo. */
type Execucao = { p: PedidoGravacao; audio: AudioAberto; video: VideoAberto | null; antes: Bat };

function ligarVigias(audio: AudioAberto, video: VideoAberto | null): void {
  vigiarTrilha(video?.trilha, "video");
  vigiarTrilha(audio.trilha, "audio");
  definirSonda(() => ({ trilhaVideo: estadoDaTrilha(video?.trilha), trilhaAudio: estadoDaTrilha(audio.trilha), ctxAudio: contextoDaEscuta(audio.escuta)?.state ?? null }));
}

/** Grava, para, reproduz o vídeo e monta a entrada do relatório. */
async function medirExecucao(ex: Execucao): Promise<Entrada> {
  const { p, audio, video, antes } = ex;
  evento("gravacao-inicio", { modo: p.modo });
  const m = await gravarPor(ex);
  evento("gravacao-fim", { modo: p.modo });
  const tentativa = await audio.escuta.parar();
  guardarVideo(p, m);
  const reproducao = m.blobB ? await testarReproducao(m.blobB, m.segundosB).catch((e: Error) => ({ erro: e.name })) : null;
  const audioA = relatarAudioA({ t: tentativa, segundosPedidos: p.segundos, filtros: audio.escuta.filtrosDesligados });
  const videoB = video ? relatarVideoB({ p, video, m, reproducao }) : null;
  return {
    passo: "gravacao", modo: p.modo, audioA, videoB, detector: relatarDetector(audio),
    relogio: relatarRelogio(m.amostras), bateria: relatarBateria(antes, await lerBateria()), temperatura: null,
  };
}

/** A câmera do modo pedido (com a prévia ligada), ou null se o modo é só áudio. */
async function abrirVideoDoModo(p: PedidoGravacao): Promise<VideoAberto | null> {
  const fps = FPS_DO_MODO[p.modo];
  return fps ? abrirVideo({ fps, lado: p.lado, previa: p.previa }) : null;
}

/** Roda uma execução completa no `modo` pedido e devolve a entrada do relatório. Chamar a partir de um toque (o áudio só inicia depois de um gesto). */
export async function executarGravacao(p: PedidoGravacao): Promise<Entrada> {
  liberarCameras();
  const audio = await abrirAudio(p.aoEstalo);
  const ex: Execucao = { p, audio, video: null, antes: null };
  try {
    ex.antes = await lerBateria();
    ex.video = await abrirVideoDoModo(p);
    ligarVigias(audio, ex.video);
    return await medirExecucao(ex);
  } finally {
    definirSonda(null);
    ex.video?.fluxo.getTracks().forEach((t) => t.stop());
    audio.escuta.soltar();
  }
}
