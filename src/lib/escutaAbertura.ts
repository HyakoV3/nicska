// A abertura da escuta, passo a passo: carrega o worklet, pede o microfone, acorda o contexto e liga o detector e a gravação. Separada da `Escuta`
// (src/lib/escuta.ts), que guarda o estado e cuida de cancelar: aqui, depois de cada espera, a tentativa confere se ainda é a vigente e desiste se não for.
import workletUrl from "./escuta.worklet.ts?worker&url";
import type { OpcoesDetector, TipoEvento } from "./detector";
import { ligarDetector, type Ligacao, type Mensagem } from "./escutaLigacao";
import type { GravadorDaEscuta } from "./escutaGravador";
import type { Fabricas } from "./escutaNavegador";

/** O que a escuta segura enquanto ouve. É o mesmo objeto a vida toda da `Escuta`: uma abertura antiga e a nova veem as mesmas mudanças. */
export type EstadoDaEscuta = {
  ctx: AudioContext | null;
  fluxo: MediaStream | null;
  no: AudioWorkletNode | null;
  /** `performance.now()` (ms) do início da gravação. */
  inicio: number;
  /** O instante (s, no relógio do contexto) do início da gravação; nulo antes de começar e depois de soltar. */
  inicioCtx: number | null;
};

/** Quem recebe o que a escuta ouve (a própria `Escuta`, com os ouvintes que quem a usa definiu). Lidos a cada mensagem, não na abertura. */
export interface OuvintesDaEscuta {
  aoEvento: ((e: { tipo: TipoEvento; quadro: number; tempo: number }) => void) | null;
  readonly aoEnvelope: ((picos: number[]) => void) | null;
  aoInterromper: (() => void) | null;
  filtrosDesligados: boolean | null;
}

export type Abertura = {
  ctx: AudioContext;
  opcoes: Partial<OpcoesDetector>;
  fabricas: Fabricas;
  gravador: GravadorDaEscuta;
  estado: EstadoDaEscuta;
  ouvintes: OuvintesDaEscuta;
  /** Esta abertura ainda é a tentativa vigente (nem `soltar` nem outro `iniciar` vieram no meio)? */
  vigente: () => boolean;
};

/** Desiste (com `AbortError`) se a tentativa não é mais a vigente. */
function desistirSeObsoleta(a: Abertura): void {
  if (!a.vigente()) throw a.fabricas.erro("escuta cancelada", "AbortError");
}

/** Abre o microfone e liga o detector e a gravação, escrevendo em `a.estado` o que vai segurando (para que `soltar` o devolva se algo falhar). */
export async function abrirEscuta(a: Abertura): Promise<void> {
  const { ctx } = a;
  void ctx.resume().catch(() => {});
  await ctx.audioWorklet.addModule(workletUrl);
  desistirSeObsoleta(a);
  const fluxo = await a.fabricas.abrirMicrofone();
  if (!a.vigente()) fluxo.getTracks().forEach((t) => t.stop()); // chegou tarde: o microfone não pode ficar aberto
  desistirSeObsoleta(a);
  a.estado.fluxo = fluxo;
  a.ouvintes.filtrosDesligados = filtrosDesligados(fluxo);
  await ctx.resume();
  desistirSeObsoleta(a);
  // Daqui até o fim não há mais espera: nada pode mudar a geração no meio.
  ligar(a, fluxo);
}

/** Os filtros do microfone estão desligados? `null` quando o navegador não diz. */
function filtrosDesligados(fluxo: MediaStream): boolean | null {
  const s = fluxo.getAudioTracks()[0]?.getSettings?.() ?? {};
  return "echoCancellation" in s ? !s.echoCancellation && !s.noiseSuppression && !s.autoGainControl : null;
}

function ligar(a: Abertura, fluxo: MediaStream): void {
  const no = a.fabricas.no(a.ctx, a.opcoes);
  a.estado.no = no;
  if (a.ouvintes.aoEnvelope) no.port.postMessage({ t: "envelope", ligado: true });
  const ligacao = ligacaoDe(a, { fluxo, no });
  ligarDetector(ligacao);
  a.gravador.iniciar(fluxo, ligacao.aoInterromper);
  a.estado.inicioCtx = a.ctx.currentTime;
  a.estado.inicio = performance.now();
}

/** O fio entre o worklet e quem ouve: as mensagens, as quedas e se a escuta ainda é esta. */
function ligacaoDe(a: Abertura, { fluxo, no }: { fluxo: MediaStream; no: AudioWorkletNode }): Ligacao {
  const { ctx, estado, ouvintes } = a;
  return {
    ctx, fluxo, no,
    aoInterromper: () => ouvintes.aoInterromper?.(),
    ativa: () => estado.no !== null,
    aoMensagem: (m: Mensagem) => repassar(m, { ouvintes, ctx }),
  };
}

/** Entrega cada mensagem do worklet a quem ouve: o evento com o tempo no relógio do contexto, ou os picos do envelope. */
function repassar(m: Mensagem, { ouvintes, ctx }: { ouvintes: OuvintesDaEscuta; ctx: AudioContext }): void {
  if (m.t === "evento") ouvintes.aoEvento?.({ tipo: m.tipo, quadro: m.quadro, tempo: m.quadro / ctx.sampleRate });
  else ouvintes.aoEnvelope?.(m.picos);
}
