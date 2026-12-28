// Motor A da exportação com os tempos (V3, achado 19 da revisão): cada quadro do vídeo (lido do <video> escondido, videoEscondido.ts) vira imagem + overlay
// num canvas, vai ao `VideoEncoder` em H.264 e o MP4 é montado pelo `mp4-muxer` (MIT; carregado só ao exportar). O som sai do próprio arquivo: decodificado
// pelo WebAudio e recodificado em AAC pelo `AudioEncoder` (Opus no MP4 se o aparelho não tiver AAC). MP4 + H.264 + AAC é o que o WhatsApp e os outros apps
// tocam sem conversão. O vídeo toca 1× (o decodificador é o do <video>): não é mais rápido que o tempo real, mas o arquivo é MP4 de verdade.
// Só roda se o codificador aceita H.264 NA RESOLUÇÃO DO VÍDEO; senão joga `MotorIndisponivel` e o motor B tenta. Encoder, decoder, <video> e URL sempre se soltam.
import { codificarAudio, prepararAudio, TAXA_DO_AUDIO, type AudioDoVideo } from "./audioDaExportacao";
import { codificarEFechar, coletorDoMp4, esvaziarSeEncheu, primeiraAceita, usarEFechar, type ColetorDoMp4, type Mux, type Saida } from "./codificadores";
import { conferirSinal } from "./cancelamento";
import { conferirDuracao } from "./conferirDuracao";
import { MotorIndisponivel, bitrateDaExportacao, tamanhoDaExportacao, type AoProgresso, type EntradaDaExportacao, type MotorDeExportacao, type PedidoAoMotor } from "./exportacao";
import { criarDesenhista, criarTela, type Tela } from "./quadroComOverlay";
import { abrirVideoEscondido, tocarAteOFim, type VideoEscondido } from "./videoEscondido";

/** Do mais ao menos desejado: Main e High no nível 4.0 (até 1080p), Baseline 4.0 e Baseline 3.1 (até 720p). A exportação sai em até 1080p (`tamanhoDaExportacao`), então não precisa do nível 5.x. */
export const CODECS_AVC = ["avc1.4d0028", "avc1.640028", "avc1.42e028", "avc1.42001f"] as const;
/** Depois de quantos quadros se confere se o codificador entrega a configuração do vídeo. */
const QUADROS_DA_SONDA = 5;

type TamanhoEBitrate = { width: number; height: number; bitrate: number };
const configH264 = (codec: string, t: TamanhoEBitrate): VideoEncoderConfig => ({ codec, ...t, framerate: 30, latencyMode: "quality", avc: { format: "avc" } });

/** A configuração H.264 que o aparelho aceita para `largura` × `altura`, ou nula. */
export async function configAvc({ largura, altura }: { largura: number; altura: number }, bitrate: number): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === "undefined") return null;
  const t = { width: largura, height: altura, bitrate };
  return primeiraAceita(CODECS_AVC.map((codec) => configH264(codec, t)), (config) => VideoEncoder.isConfigSupported(config));
}

type Codificacao = Saida & { entrada: EntradaDaExportacao; aoProgresso: AoProgresso };

/** O que fazer a cada quadro: desenhar imagem + overlay, codificar (um quadro-chave a cada 2 s: o pulo no arquivo final fica bom) e contar o progresso. */
function aCadaQuadro(v: VideoEscondido, enc: VideoEncoder, c: Codificacao & { tela: Tela; falhou: () => unknown }): (t: number) => Promise<void> | undefined {
  const desenhar = criarDesenhista(c.tela, c.entrada.desenho);
  let ultimaChave = Number.NEGATIVE_INFINITY;
  return (t) => {
    const erro = c.falhou();
    if (erro) throw erro;
    desenhar(v.el, t);
    const quadro = new VideoFrame(c.tela.canvas, { timestamp: Math.round(t * 1e6) });
    const chave = t - ultimaChave >= 2;
    if (chave) ultimaChave = t;
    codificarEFechar(quadro, (q) => enc.encode(q, { keyFrame: chave }));
    c.aoProgresso(v.duracaoS ? Math.min(1, t / v.duracaoS) : null);
    return esvaziarSeEncheu(enc);
  };
}

/** O codificador de vídeo que manda ao muxer e conta o que entregou; `conferir` joga o erro dele, ou `MotorIndisponivel` se não veio a configuração (SPS/PPS).
 * `ateS` é o instante (s) do último quadro que ele entregou, ou nulo. */
type CodificadorDeVideo = { enc: VideoEncoder; erro: () => unknown; conferir: () => void; ateS: () => number | null };
function codificadorDeVideo(mux: Mux): CodificadorDeVideo {
  let erro: unknown = null;
  let quadros = 0;
  let comConfig = false;
  let ate: number | null = null;
  const aoSair = (q: EncodedVideoChunk, m?: EncodedVideoChunkMetadata) => {
    quadros++;
    comConfig ||= !!m?.decoderConfig;
    if (q.timestamp >= 0) ate = Math.max(ate ?? 0, q.timestamp / 1e6);
    mux.addVideoChunk(q, m);
  };
  const enc = new VideoEncoder({ output: aoSair, error: (e) => (erro = e) });
  const conferir = () => {
    if (erro) throw erro;
    if (quadros === 0 || !comConfig) throw new MotorIndisponivel(`o codificador H.264 do aparelho não entregou a configuração do vídeo (${quadros} quadros)`);
  };
  return { enc, erro: () => erro, conferir, ateS: () => ate };
}

// Alguns codificadores de aparelho não entregam a configuração (SPS/PPS) com o 1º quadro: sem ela o MP4 não monta. Não é falha da pessoa: passa ao motor B.
// Confere nos primeiros quadros (e não só no fim), para não processar o vídeo inteiro duas vezes (motor A inteiro e depois o B).
function comSonda(cada: (t: number) => Promise<void> | undefined, cv: CodificadorDeVideo): (t: number) => Promise<void> | undefined {
  let n = 0;
  return (t) => (++n === QUADROS_DA_SONDA ? Promise.resolve(cada(t)).then(() => cv.enc.flush()).then(cv.conferir) : cada(t));
}

/** Toca o vídeo inteiro e codifica cada quadro com o overlay. */
async function codificarVideo(c: Codificacao & { v: VideoEscondido; config: VideoEncoderConfig }): Promise<void> {
  const cv = codificadorDeVideo(c.mux);
  await usarEFechar(cv.enc, async () => {
    cv.enc.configure(c.config);
    const tela = criarTela({ largura: c.config.width, altura: c.config.height }, true);
    const cada = aCadaQuadro(c.v, cv.enc, { ...c, tela, falhou: cv.erro });
    await tocarAteOFim(c.v, comSonda(cada, cv), c.sinal);
    await cv.enc.flush();
    cv.conferir();
    conferirDuracao(cv.ateS(), c.v.duracaoS);
  });
}

/** A configuração H.264 na resolução do arquivo exportado; se o aparelho não aceita, o motor não serve. */
async function configDoVideo(v: VideoEscondido, video: Blob): Promise<VideoEncoderConfig> {
  const config = await configAvc(tamanhoDaExportacao(v.largura, v.altura), bitrateDaExportacao(video.size, v.duracaoS ?? Number.NaN));
  if (!config) throw new MotorIndisponivel(`H.264 não aceita ${v.largura}×${v.altura}`);
  return config;
}

/** O muxer do MP4 (H.264 + o áudio escolhido), com o `moov` no começo (montado na memória no fim) e o arquivo juntado em pedaços (`coletorDoMp4`). */
async function criarMux(config: VideoEncoderConfig, audio: AudioDoVideo): Promise<{ mux: Mux; mp4: ColetorDoMp4 }> {
  const { Muxer, StreamTarget } = await import("mp4-muxer");
  const mp4 = coletorDoMp4();
  const audioDoMux = { codec: audio.codec, numberOfChannels: audio.config.numberOfChannels, sampleRate: TAXA_DO_AUDIO };
  const target = new StreamTarget({ onData: mp4.onData });
  const mux = new Muxer({ target, video: { codec: "avc", width: config.width, height: config.height }, audio: audioDoMux, fastStart: "in-memory", firstTimestampBehavior: "cross-track-offset" });
  return { mux, mp4 };
}

type PedidoDeExportacao = Omit<Codificacao, "mux">;

/**
 * O som decodificado, o muxer e o som já codificado nele. O som decodificado (~38 MB por canal em 200 s) só existe aqui dentro: ao voltar ele se solta,
 * antes da imagem (A5), em vez de ficar preso até o fim da exportação.
 */
async function muxComSom(config: VideoEncoderConfig, c: PedidoDeExportacao): Promise<{ mux: Mux; mp4: ColetorDoMp4 }> {
  const audio = await prepararAudio(c.entrada.video);
  conferirSinal(c.sinal);
  const saida = await criarMux(config, audio);
  await codificarAudio(audio, { mux: saida.mux, sinal: c.sinal });
  return saida;
}

/** Monta o MP4: a configuração do vídeo, o som, o muxer, o som codificado e depois a imagem quadro a quadro. */
async function montarMp4(v: VideoEscondido, c: PedidoDeExportacao): Promise<Blob> {
  const config = await configDoVideo(v, c.entrada.video);
  const { mux, mp4 } = await muxComSom(config, c);
  await codificarVideo({ ...c, v, config, mux });
  mux.finalize();
  c.aoProgresso(1);
  return mp4.blob("video/mp4");
}

async function exportar({ entrada, aoProgresso, sinal }: PedidoAoMotor): Promise<Blob> {
  const c = { entrada, aoProgresso, sinal };
  const v = await abrirVideoEscondido(entrada.video, { mudo: true, sinal });
  try {
    return await montarMp4(v, c);
  } finally {
    v.soltar();
  }
}

export const motorWebCodecs: MotorDeExportacao = { id: "webcodecs", exportar };
