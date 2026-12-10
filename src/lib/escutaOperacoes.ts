// As operações da escuta sobre o estado dela (o contexto, o microfone, o nó do worklet, o gravador e a geração). A classe `Escuta` (src/lib/escuta.ts) é só a
// fachada: cada método dela chama uma destas funções com a própria instância. A ordem das chamadas (e o que cada espera deixa para trás) é a de sempre: não mexa
// nela sem os testes de cancelar e de iniciar (tests/escutaCancelar.test.ts, tests/escuta.test.ts).

import type { OpcoesDetector, TipoEvento } from "./detector";
import { abrirEscuta, type EstadoDaEscuta, type OuvintesDaEscuta } from "./escutaAbertura";
import { GravadorDaEscuta } from "./escutaGravador";
import type { Fabricas } from "./escutaNavegador";

/** Um evento do detector: `tempo` em segundos no relógio do `AudioContext` da escuta (`contexto.currentTime`). */
export type EventoEscuta = { tipo: TipoEvento; quadro: number; tempo: number };

/** O áudio da tentativa. `inicioCtx`: o instante (s, no relógio do AudioContext da escuta) em que a gravação começou; serve para achar o zero no áudio quando o apito não foi ouvido. */
export type Tentativa = { blob: Blob; tipo: string; segundos: number; inicioCtx: number | null };

/** O estado da escuta: o que ela segura (`EstadoDaEscuta`, o mesmo objeto a vida toda), mais a fábrica do navegador, o gravador e a geração. */
export type EstadoDaEscutaCompleto = EstadoDaEscuta & {
  fabricas: Fabricas;
  gravador: GravadorDaEscuta;
  /** Muda a cada `iniciar` e a cada `soltar`: um `iniciar` que ainda esperava (permissão, módulo) vê o número mudado, solta só o que é dele e desiste. */
  geracao: number;
};

/** O que as operações precisam da escuta: o estado e os ouvintes (a própria `Escuta` os tem). */
export type NucleoDaEscuta = Omit<OuvintesDaEscuta, "aoEnvelope"> & {
  aoEnvelope: ((picos: number[]) => void) | null;
  readonly estado: EstadoDaEscutaCompleto;
};

export function novoEstadoDaEscuta(fabricas: Fabricas): EstadoDaEscutaCompleto {
  return { ctx: null, fluxo: null, no: null, inicio: 0, inicioCtx: null, fabricas, gravador: new GravadorDaEscuta(fabricas), geracao: 0 };
}

/**
 * Abre o microfone e liga o detector. Chamar a partir de um toque (o áudio só inicia depois de um gesto).
 * Se `soltar` (cancelar) ou outro `iniciar` vierem enquanto isto espera, este termina com `AbortError` sem mexer no que é da tentativa nova.
 */
export async function iniciarEscuta(e: NucleoDaEscuta, opcoes: Partial<OpcoesDetector> = {}): Promise<void> {
  const s = e.estado;
  if (escutaAtiva(e)) return;
  if (!s.fabricas.temMicrofone()) throw s.fabricas.erro("sem microfone", "NotSupportedError");
  if (s.ctx) soltarEscuta(e); // um iniciar anterior ainda esperando: este o substitui
  const minha = ++s.geracao;
  // O contexto nasce AGORA, no toque, e não depois da espera pela permissão.
  const ctx = s.fabricas.contexto();
  s.ctx = ctx;
  try {
    await abrirEscuta({
      ctx, opcoes, fabricas: s.fabricas, gravador: s.gravador, estado: s, ouvintes: e,
      vigente: () => minha === s.geracao,
    });
  } catch (err) {
    if (minha !== s.geracao) throw err; // já foi solta (por quem cancelou): não há nada nosso a soltar
    soltarEscuta(e);
    throw err;
  }
}

/** Para a escuta e entrega o áudio da tentativa (ou nulo se não há gravador). O microfone é devolvido ao aparelho. */
export async function pararEscuta(e: NucleoDaEscuta): Promise<Tentativa | null> {
  const s = e.estado;
  const segundos = (performance.now() - s.inicio) / 1000;
  const audio = await s.gravador.parar();
  const inicioCtx = s.inicioCtx;
  soltarEscuta(e);
  if (!audio || audio.blob.size === 0) return null;
  return { blob: audio.blob, tipo: audio.tipo, segundos, inicioCtx };
}

/** Pede ao detector que volte a procurar o apito (o que ele achou foi descartado como falso). */
export function reabrirApitoDaEscuta(e: NucleoDaEscuta): void {
  e.estado.no?.port.postMessage({ t: "reabrir-apito" });
}

/** Devolve o microfone e o áudio ao aparelho e esquece tudo. Também cancela um `iniciar` que ainda espera. */
export function soltarEscuta(e: NucleoDaEscuta): void {
  const s = e.estado;
  s.geracao++;
  soltarNo(s.no);
  s.no = null;
  s.fluxo?.getTracks().forEach((t) => t.stop());
  s.fluxo = null;
  s.gravador.soltar();
  s.inicioCtx = null;
  fecharContexto(s.ctx);
  s.ctx = null;
}

/** Instala em `e.aoEnvelope` o acessor que avisa o worklet a cada atribuição (liga com uma função, desliga com nulo): atribuir direto nunca deixa o cálculo fora de sincronia (CONS-048). */
export function instalarEnvelope(e: NucleoDaEscuta): void {
  Object.defineProperty(e, "aoEnvelope", { enumerable: true, get: lerEnvelope, set: gravarEnvelope });
}

type OuvinteDoEnvelope = ((picos: number[]) => void) | null;
const envelopes = new WeakMap<object, OuvinteDoEnvelope>();

function lerEnvelope(this: NucleoDaEscuta): OuvinteDoEnvelope {
  return envelopes.get(this) ?? null;
}

function gravarEnvelope(this: NucleoDaEscuta, f: OuvinteDoEnvelope): void {
  envelopes.set(this, f);
  this.estado.no?.port.postMessage({ t: "envelope", ligado: f !== null });
}

/** Liga (ou desliga, com nulo) o envelope: quem o recebe passa a receber os picos, e o worklet só os calcula com alguém ouvindo (CONS-048). */
export function definirEnvelope(e: NucleoDaEscuta, f: ((picos: number[]) => void) | null): void {
  e.aoEnvelope = f; // o setter da `Escuta` é que avisa o worklet
}

/** O contexto de áudio da escuta, ou nulo. O apito deve ser agendado nele, para o instante agendado e os eventos terem o mesmo relógio. */
export function contextoDaEscuta(e: NucleoDaEscuta): AudioContext | null {
  return e.estado.ctx;
}

/** A taxa de amostragem em que o detector roda (Hz); 0 antes de `iniciar`. */
export function taxaDaEscuta(e: NucleoDaEscuta): number {
  return e.estado.ctx?.sampleRate ?? 0;
}

/** Há um nó do detector ligado (a escuta está ouvindo)? */
export function escutaAtiva(e: NucleoDaEscuta): boolean {
  return e.estado.no !== null;
}

function soltarNo(no: AudioWorkletNode | null): void {
  if (!no) return;
  no.port.postMessage({ t: "parar" });
  no.port.onmessage = null;
  no.disconnect();
}

function fecharContexto(ctx: AudioContext | null): void {
  if (!ctx) return;
  ctx.onstatechange = null;
  if (ctx.state !== "closed") void ctx.close().catch(() => {});
}
