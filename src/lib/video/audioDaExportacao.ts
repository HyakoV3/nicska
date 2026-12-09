// O som do motor A da exportação (motorWebCodecs.ts): sai do próprio arquivo, decodificado pelo WebAudio (48 kHz) e recodificado em AAC pelo `AudioEncoder`
// (Opus no MP4 se o aparelho não tiver AAC). Sem som decodificável ou sem codificador, o motor não serve (`MotorIndisponivel`) e o motor B tenta.
import { conferirSinal } from "./cancelamento";
import { MotorIndisponivel } from "./exportacao";
import { codificarEFechar, esvaziarSeEncheu, primeiraAceita, usarEFechar, type Saida } from "./codificadores";

export const TAXA_DO_AUDIO = 48_000;
/** Os codificadores de áudio para MP4, do preferido ao recuo, com o nome que o muxer usa. */
const CODECS_DE_AUDIO = [
  ["mp4a.40.2", "aac"],
  ["opus", "opus"],
] as const;
export type AudioDoVideo = { buffer: AudioBuffer; codec: "aac" | "opus"; config: AudioEncoderConfig };
type BaseDoAudio = { sampleRate: number; numberOfChannels: number; bitrate: number };

/** Um codificador da lista com a configuração completa (a base + o codec). */
function opcaoDeAudio(base: BaseDoAudio, par: (typeof CODECS_DE_AUDIO)[number]): Omit<AudioDoVideo, "buffer"> {
  const config: AudioEncoderConfig = { ...base, codec: par[0] };
  return { codec: par[1], config };
}

const somQueNaoDecodificou = (cause: unknown) => new MotorIndisponivel("o som do vídeo não decodificou", { cause });

/** O som do vídeo decodificado em 48 kHz; se não decodifica, o motor não serve (a falha de origem fica em `cause`, para o diagnóstico). */
async function decodificarSom(video: Blob): Promise<AudioBuffer> {
  try {
    return await new OfflineAudioContext(1, 1, TAXA_DO_AUDIO).decodeAudioData(await video.arrayBuffer());
  } catch (e) {
    throw somQueNaoDecodificou(e);
  }
}

/**
 * O som do vídeo decodificado (48 kHz) e o codificador de áudio que o aparelho tem (AAC, senão Opus). Sem som ou sem codificador: o motor não serve.
 * Navegador com `VideoEncoder` e sem `AudioEncoder` sai antes de decodificar (nem lê o arquivo).
 */
export async function prepararAudio(video: Blob): Promise<AudioDoVideo> {
  if (typeof AudioEncoder === "undefined") throw new MotorIndisponivel("sem AudioEncoder");
  const buffer = await decodificarSom(video);
  const base = { sampleRate: TAXA_DO_AUDIO, numberOfChannels: Math.min(2, buffer.numberOfChannels), bitrate: 128_000 };
  const escolhida = await primeiraAceita(CODECS_DE_AUDIO.map((par) => opcaoDeAudio(base, par)), (o) => AudioEncoder.isConfigSupported(o.config));
  if (!escolhida) throw new MotorIndisponivel("sem codificador de áudio para MP4");
  return { buffer, ...escolhida };
}

/** O pedaço de som que começa na amostra `i` (até 1 s), planar: um canal depois do outro. */
function pedacoDeAudio(a: AudioDoVideo, i: number): AudioData {
  const canais = a.config.numberOfChannels;
  const n = Math.min(TAXA_DO_AUDIO, a.buffer.length - i);
  const dados = new Float32Array(n * canais);
  for (let c = 0; c < canais; c++) dados.set(a.buffer.getChannelData(c).subarray(i, i + n), c * n);
  return new AudioData({ format: "f32-planar", sampleRate: TAXA_DO_AUDIO, numberOfFrames: n, numberOfChannels: canais, timestamp: Math.round((i / TAXA_DO_AUDIO) * 1e6), data: dados });
}

type SomACodificar = { enc: AudioEncoder; a: AudioDoVideo; sinal: AbortSignal; falhou: () => unknown };

/** Os pedaços de 1 s ao codificador, até o fim ou até ele falhar; cancelar sai antes de cada pedaço. */
async function codificarPedacos(s: SomACodificar): Promise<void> {
  for (let i = 0; i < s.a.buffer.length && !s.falhou(); i += TAXA_DO_AUDIO) {
    conferirSinal(s.sinal);
    const pedaco = pedacoDeAudio(s.a, i);
    codificarEFechar(pedaco, (p) => s.enc.encode(p));
    await esvaziarSeEncheu(s.enc);
  }
}

/** Codifica o som inteiro, de 1 s em 1 s, antes da imagem: é rápido e o muxer guarda tudo até o fim. */
export async function codificarAudio(a: AudioDoVideo, s: Saida): Promise<void> {
  let erro: unknown = null;
  const enc = new AudioEncoder({ output: (c, m) => s.mux.addAudioChunk(c, m), error: (e) => (erro = e) });
  const som: SomACodificar = { enc, a, sinal: s.sinal, falhou: () => erro };
  await usarEFechar(enc, async () => {
    enc.configure(a.config);
    await codificarPedacos(som);
    await enc.flush();
    if (erro) throw erro;
  });
}
