// As peças do som do apito: as constantes (tom, ganho, saturação), a curva do saturador, a latência de saída, o tom com o envelope, a voz do Standby e
// como soltar uma fonte. O `Apito` (apito.ts) só as liga no contexto de áudio na ordem certa; estas não guardam estado.

import vozUrl from "./audio/voz-standby.ogg?url";

/**
 * O apito padrão: 2700 Hz por 0,5 s, medido no áudio de dois vídeos reais de treino (9 mm e .22, 2026-11-21): o tom estava em 2700 Hz
 * (bin de 50 Hz) e durava cerca de 0,5 s. Não há frequência ou duração mandada pelas regras da IPSC (só o atraso de 1 a 4 s depois do "Stand by"),
 * nem publicada pelos fabricantes de timers que consultei; confirmar com gravação crua do app (docs/calibracao.md).
 */
export const FREQUENCIA_PADRAO = 2700;
export const DURACAO_PADRAO = 0.5;
/** Pico do apito: o fundo de escala. O digital não passa daqui; quem ajusta o resto é o volume de mídia do celular. */
export const GANHO = 1.0;
/** O bipe de aviso do Standby: 1000 Hz, 0,15 s, bem abaixo do apito em volume para nunca parecer o sinal. */
export const FREQUENCIA_AVISO = 1000;
export const DURACAO_AVISO = 0.15;
export const GANHO_AVISO = 0.5;
/**
 * A senoide de 2700 Hz entra num saturador (tanh) com esta pré-amplificação: o pico continua em 1,0, mas o sinal vira quase uma onda quadrada, com
 * RMS de ~0,93 em vez de 0,71 (+2,4 dB sobre uma senoide de pico cheio e ~+4 dB sobre os 0,8 de antes). A frequência fundamental é a mesma, então
 * o detector (Goertzel em 2700 Hz) continua achando o apito: ~80% da energia de uma quadrada está na fundamental.
 */
export const SATURACAO = 4;

/** A curva do saturador: tanh(SATURACAO · x) normalizada para que o pico de uma senoide de amplitude 1 seja exatamente 1. */
export function curvaDeSaturacao(pontos = 1024, saturacao = SATURACAO): Float32Array {
  const curva = new Float32Array(pontos);
  const norma = Math.tanh(saturacao);
  for (let i = 0; i < pontos; i++) curva[i] = Math.tanh((saturacao * (2 * i)) / (pontos - 1) - saturacao) / norma;
  return curva;
}

/** Quanto o som demora a sair do aparelho depois de agendado (s). Fone Bluetooth: 100 a 300 ms. Zero se o contexto não está rodando. */
export function atrasoDeSaida(ctx: Pick<AudioContext, "state" | "outputLatency">): number {
  const l = ctx.outputLatency;
  return ctx.state === "running" && Number.isFinite(l) ? Math.max(0, l) : 0;
}

/** O arquivo da voz embutido no app. */
export const vozEmbutida = async (): Promise<ArrayBuffer> => {
  const r = await fetch(vozUrl);
  if (!r.ok) throw new Error(`voz: HTTP ${r.status}`);
  return r.arrayBuffer();
};

/** Depois do fim da voz do Standby, esta folga (ms) antes de o atraso sorteado começar a contar: a sala ainda ressoa e a pessoa precisa do instante para ouvir o "pronto". */
export const FOLGA_DEPOIS_DA_VOZ_MS = 300;

/** O tom de um apito: frequência (Hz) e duração (s). */
export type Tom = { frequencia: number; duracao: number };
/** Um tom no relógio do áudio: começa em `quando`, sobe até `ganho` em `subida` s e volta a zero nos últimos `descida` s. */
type Envelope = Tom & { quando: number; ganho: number; subida: number; descida: number };

/** O oscilador (senoide na frequência) e o ganho com o envelope do tom; quem chama liga os dois na saída. */
export function montarTom(ctx: AudioContext, e: Envelope): { osc: OscillatorNode; env: GainNode } {
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.value = e.frequencia;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, e.quando);
  env.gain.linearRampToValueAtTime(e.ganho, e.quando + e.subida);
  env.gain.setValueAtTime(e.ganho, e.quando + e.duracao - e.descida);
  env.gain.linearRampToValueAtTime(0, e.quando + e.duracao);
  return { osc, env };
}

/** O saturador do apito (a curva tanh, com sobreamostragem 2×). */
export function saturador(ctx: AudioContext): WaveShaperNode {
  const s = ctx.createWaveShaper();
  s.curve = curvaDeSaturacao() as Float32Array<ArrayBuffer>;
  s.oversample = "2x";
  return s;
}

/** Os bytes da voz decodificados no contexto; null (com um aviso no console) se não carregou ou não decodificou. */
export async function decodificarVoz(ctx: AudioContext, voz: () => Promise<ArrayBuffer>): Promise<AudioBuffer | null> {
  try {
    const bytes = await voz();
    return await ctx.decodeAudioData(bytes.slice(0));
  } catch (e) {
    console.warn("apito: não foi possível carregar a voz do Standby", e);
    return null;
  }
}

/** Para (se ainda toca) e desliga uma fonte de som. */
export function soltarFonte(fonte: AudioScheduledSourceNode | null): void {
  try {
    fonte?.stop();
  } catch {
    /* já tinha parado */
  }
  fonte?.disconnect();
}
