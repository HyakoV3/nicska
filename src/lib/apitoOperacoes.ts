// As operações do apito sobre o estado dele (o contexto, o tom agendado, a voz). A classe `Apito` (src/lib/apito.ts) é só a fachada: cada método dela chama uma
// destas funções com o próprio estado e as opções. A ordem das chamadas ao áudio é a mesma de sempre: não mexa nela sem a caracterização (tests/apito-caracterizacao.test.ts).

import { DURACAO_AVISO, DURACAO_PADRAO, FREQUENCIA_AVISO, FREQUENCIA_PADRAO, GANHO, GANHO_AVISO, FOLGA_DEPOIS_DA_VOZ_MS, atrasoDeSaida, decodificarVoz, montarTom, saturador, soltarFonte, vozEmbutida, type Tom } from "./apitoSom";

export type OpcoesApito = {
  /** Entrega os bytes da voz do Standby (o arquivo embutido, `?url`); um falso nos testes. */
  voz?: () => Promise<ArrayBuffer>;
  /** Cria (ou entrega) o contexto de áudio; um falso nos testes. */
  contexto?: () => AudioContext | null;
  /**
   * O contexto é de outra peça (a escuta do timer): o apito agenda nele, para o instante agendado e os eventos do detector terem o mesmo relógio,
   * e NÃO o fecha. Sem isto o apito cria o seu próprio contexto, no toque, e o fecha ao terminar.
   */
  compartilhado?: boolean;
};

export type EstadoDoApito = {
  opcoes: OpcoesApito;
  ctx: AudioContext | null;
  osc: OscillatorNode | null;
  /** Muda a cada `agendarApito()`, `cancelarApito()` e `fecharApito()`: um `agendarApito()` que ainda esperava o áudio e vê o número mudado já não vale. */
  geracao: number;
  voz: AudioBufferSourceNode | null;
  bufferDaVoz: AudioBuffer | null;
  /** A decodificação da voz em andamento: chamadas simultâneas esperam a mesma, não decodificam em duplicata. */
  decodificandoVoz: Promise<AudioBuffer | null> | null;
};

export function novoEstadoDoApito(opcoes: OpcoesApito): EstadoDoApito {
  return { opcoes, ctx: null, osc: null, geracao: 0, voz: null, bufferDaVoz: null, decodificandoVoz: null };
}

/** Prepara o contexto (chamar no toque em "Standby"). */
export async function prepararContexto(e: EstadoDoApito): Promise<void> {
  if (!e.ctx || e.ctx.state === "closed" || e.opcoes.compartilhado) e.ctx = (e.opcoes.contexto ?? (() => new AudioContext()))();
  await e.ctx?.resume(); // contexto de outra peça já solto (nulo): quem chama vê `e.ctx` nulo e desiste
}

/**
 * Agenda o apito para daqui a `emSegundos` (no relógio do áudio). Devolve o instante agendado (`currentTime`) e a latência de saída, para
 * estimar o início quando o microfone não ouvir o apito; ou null se foi cancelado enquanto esperava.
 */
export async function agendarApito(e: EstadoDoApito, { emSegundos, frequencia = FREQUENCIA_PADRAO, duracao = DURACAO_PADRAO }: Partial<Tom> & { emSegundos: number }): Promise<{ quando: number; atraso: number } | null> {
  const minha = ++e.geracao;
  await prepararContexto(e);
  const ctx = e.ctx;
  if (!ctx || minha !== e.geracao) return null;
  pararApito(e);
  const quando = ctx.currentTime + Math.max(0, emSegundos);
  // subida de 2 ms: sem estalo, mas ainda um início nítido para o detector
  const { osc, env } = montarTom(ctx, { frequencia, duracao, quando, ganho: GANHO, subida: 0.002, descida: 0.005 });
  // senoide → saturador (quase quadrada, bem mais forte) → envelope com subida e descida curtas → saída
  osc.connect(saturador(ctx)).connect(env).connect(ctx.destination);
  osc.onended = () => {
    if (e.osc === osc) e.osc = null;
  };
  osc.start(quando);
  osc.stop(quando + duracao + 0.01);
  e.osc = osc;
  return { quando, atraso: atrasoDeSaida(ctx) };
}

/**
 * Um bipe curto AGORA, para avisar que o Standby começou. Tom e duração diferentes do apito de propósito (1000 Hz, longe de 2700 Hz e das harmônicas dele): o
 * detector não o confunde com o apito, e quem ouve não o toma pelo sinal de partida (por isso é opcional e vem desligado). Devolve a duração (ms).
 */
export async function avisarBipe(e: EstadoDoApito, { frequencia = FREQUENCIA_AVISO, duracao = DURACAO_AVISO }: Partial<Tom> = {}): Promise<number> {
  await prepararContexto(e);
  const ctx = e.ctx;
  if (!ctx) return 0;
  const agora = ctx.currentTime;
  const { osc, env } = montarTom(ctx, { frequencia, duracao, quando: agora, ganho: GANHO_AVISO, subida: 0.005, descida: 0.01 });
  osc.connect(env).connect(ctx.destination);
  osc.onended = () => osc.disconnect();
  osc.start(agora);
  osc.stop(agora + duracao + 0.01);
  return Math.round(duracao * 1000);
}

/**
 * Fala "Standing by" AGORA e devolve quanto tempo o aviso dura (ms): a voz mais a folga. A voz é um arquivo curto embutido no app (gerado por voz neural, tratado em
 * `tools/recortar-voz.py`), decodificado uma vez e guardado. Se não der para carregar ou decodificar, devolve 0 e o Standby segue sem voz (a tela e a vibração valem).
 */
export async function falarVoz(e: EstadoDoApito): Promise<number> {
  const minha = e.geracao; // cancelar/fechar durante a espera (contexto, decodificação) invalida esta fala
  await prepararContexto(e);
  const ctx = e.ctx;
  if (!ctx || minha !== e.geracao) return 0;
  const buffer = e.bufferDaVoz ?? (await decodificarVozUmaVez(e, ctx));
  if (!buffer || minha !== e.geracao) return 0;
  const fonte = ctx.createBufferSource();
  fonte.buffer = buffer;
  fonte.connect(ctx.destination);
  fonte.onended = () => fonte.disconnect();
  fonte.start();
  e.voz = fonte;
  return Math.round(buffer.duration * 1000) + FOLGA_DEPOIS_DA_VOZ_MS;
}

/** Decodifica a voz uma só vez por vez: quem chega durante a decodificação espera a mesma Promise. */
function decodificarVozUmaVez(e: EstadoDoApito, ctx: AudioContext): Promise<AudioBuffer | null> {
  e.decodificandoVoz ??= decodificarVoz(ctx, e.opcoes.voz ?? vozEmbutida).then((buffer) => {
    e.bufferDaVoz = buffer;
    e.decodificandoVoz = null;
    return buffer;
  });
  return e.decodificandoVoz;
}

/** O instante atual do relógio do áudio (s), ou null sem contexto. */
export function agoraDoApito(e: EstadoDoApito): number | null {
  return e.ctx?.currentTime ?? null;
}

/** Cancela o apito agendado ou soando, e a voz do Standby se ainda fala. */
export function cancelarApito(e: EstadoDoApito): void {
  e.geracao++;
  pararApito(e);
  const voz = e.voz;
  e.voz = null;
  soltarFonte(voz);
}

/** Cancela e devolve o áudio ao aparelho. */
export function fecharApito(e: EstadoDoApito): void {
  cancelarApito(e);
  const ctx = e.ctx;
  e.ctx = null;
  if (ctx && ctx.state !== "closed" && !e.opcoes.compartilhado) void ctx.close().catch(() => {});
}

export function pararApito(e: EstadoDoApito): void {
  const osc = e.osc;
  e.osc = null;
  soltarFonte(osc);
}
