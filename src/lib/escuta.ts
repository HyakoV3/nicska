// A escuta do timer: abre o microfone CRU (sem cancelamento de eco, supressão de ruído nem ganho automático, mono), liga o AudioWorklet que roda o
// detector e, no mesmo fluxo, o MediaRecorder que guarda o áudio da tentativa (para revisar e reprocessar, Etapa 4).
//
// Sem o cancelamento de eco desligado o celular APAGARIA o próprio apito do microfone; sem o ganho automático desligado ele baixaria o ganho depois
// do 1º tiro e perderia os seguintes. Com os filtros desligados, o app confere `getSettings()` da trilha (`filtrosDesligados`).
import type { OpcoesDetector, TipoEvento } from "./detector";
import { abrirEscuta, type EstadoDaEscuta, type OuvintesDaEscuta } from "./escutaAbertura";
import { GravadorDaEscuta } from "./escutaGravador";
import { fabricasDoNavegador, type Fabricas } from "./escutaNavegador";

/** Um evento do detector: `tempo` em segundos no relógio do `AudioContext` da escuta (`contexto.currentTime`). */
export type EventoEscuta = { tipo: TipoEvento; quadro: number; tempo: number };

/** O áudio da tentativa. `inicioCtx`: o instante (s, no relógio do AudioContext da escuta) em que a gravação começou; serve para achar o zero no áudio quando o apito não foi ouvido. */
export type Tentativa = { blob: Blob; tipo: string; segundos: number; inicioCtx: number | null };

export class Escuta implements OuvintesDaEscuta {
  /** Quem recebe os eventos do detector (o apito e cada disparo), na hora em que chegam do worklet. */
  aoEvento: ((e: EventoEscuta) => void) | null = null;
  /** Quem recebe os picos do envelope (um a cada ~5 ms), em lotes, para desenhar a linha do tempo. Sem quem o receba o worklet nem o calcula (CONS-048). */
  get aoEnvelope(): ((picos: number[]) => void) | null {
    return this._aoEnvelope;
  }
  set aoEnvelope(f: ((picos: number[]) => void) | null) {
    this._aoEnvelope = f;
    this.estado.no?.port.postMessage({ t: "envelope", ligado: f !== null });
  }
  private _aoEnvelope: ((picos: number[]) => void) | null = null;
  /** O microfone ou o áudio foram tirados do app (ligação, outro app, permissão revogada): quem usa deve parar e avisar. */
  aoInterromper: (() => void) | null = null;
  /** Os filtros do microfone estão mesmo desligados? Só é conhecido depois de `iniciar`; `null` quando o navegador não diz. */
  filtrosDesligados: boolean | null = null;

  /** O contexto, o microfone, o nó do worklet e o início da gravação (a abertura, em src/lib/escutaAbertura.ts, os preenche). */
  private readonly estado: EstadoDaEscuta = { ctx: null, fluxo: null, no: null, inicio: 0, inicioCtx: null };
  private readonly gravador: GravadorDaEscuta;
  /** Muda a cada `iniciar` e a cada `soltar`: um `iniciar` que ainda esperava (permissão, módulo) vê o número mudado, solta só o que é dele e desiste. */
  private geracao = 0;

  constructor(private readonly fabricas: Fabricas = fabricasDoNavegador) {
    this.gravador = new GravadorDaEscuta(fabricas);
  }

  /** O contexto de áudio da escuta: o apito deve ser agendado nele, para o instante agendado e os eventos terem o mesmo relógio. */
  get contexto(): AudioContext | null {
    return this.estado.ctx;
  }

  /** A taxa de amostragem em que o detector roda (Hz); 0 antes de `iniciar`. */
  get taxa(): number {
    return this.estado.ctx?.sampleRate ?? 0;
  }

  /** O fluxo do microfone (só leitura; nulo antes de `iniciar`): o vídeo da tentativa leva a faixa de áudio dele. Quem o usa não deve parar as faixas. */
  get fluxoDoMicrofone(): MediaStream | null {
    return this.estado.fluxo;
  }

  /** Quando a gravação do áudio começou (`performance.now()`, ms; nulo antes de `iniciar`): o vídeo da tentativa mede o próprio atraso contra isto. */
  get inicioDaGravacaoMs(): number | null {
    return this.estado.inicioCtx === null ? null : this.estado.inicio;
  }

  get ativa(): boolean {
    return this.estado.no !== null;
  }

  /**
   * Abre o microfone e liga o detector. Chamar a partir de um toque (o áudio só inicia depois de um gesto).
   * Se `soltar` (cancelar) ou outro `iniciar` vierem enquanto isto espera, este termina com `AbortError` sem mexer no que é da tentativa nova.
   */
  async iniciar(opcoes: Partial<OpcoesDetector> = {}): Promise<void> {
    if (this.ativa) return;
    if (!this.fabricas.temMicrofone()) throw this.fabricas.erro("sem microfone", "NotSupportedError");
    if (this.estado.ctx) this.soltar(); // um iniciar anterior ainda esperando: este o substitui
    const minha = ++this.geracao;
    // O contexto nasce AGORA, no toque, e não depois da espera pela permissão.
    const ctx = this.fabricas.contexto();
    this.estado.ctx = ctx;
    try {
      await abrirEscuta({
        ctx, opcoes, fabricas: this.fabricas, gravador: this.gravador, estado: this.estado, ouvintes: this,
        vigente: () => minha === this.geracao,
      });
    } catch (e) {
      if (minha !== this.geracao) throw e; // já foi solta (por quem cancelou): não há nada nosso a soltar
      this.soltar();
      throw e;
    }
  }

  /** Para a escuta e entrega o áudio da tentativa (ou nulo se não há gravador). O microfone é devolvido ao aparelho. */
  async parar(): Promise<Tentativa | null> {
    const segundos = (performance.now() - this.estado.inicio) / 1000;
    const audio = await this.gravador.parar();
    const inicioCtx = this.estado.inicioCtx;
    this.soltar();
    if (!audio || audio.blob.size === 0) return null;
    return { blob: audio.blob, tipo: audio.tipo, segundos, inicioCtx };
  }

  /** Pede ao detector que volte a procurar o apito (o que ele achou foi descartado como falso). */
  reabrirApito(): void {
    this.estado.no?.port.postMessage({ t: "reabrir-apito" });
  }

  /** Devolve o microfone e o áudio ao aparelho e esquece tudo. Também cancela um `iniciar` que ainda espera. */
  soltar(): void {
    this.geracao++;
    const e = this.estado;
    soltarNo(e.no);
    e.no = null;
    e.fluxo?.getTracks().forEach((t) => t.stop());
    e.fluxo = null;
    this.gravador.soltar();
    e.inicioCtx = null;
    fecharContexto(e.ctx);
    e.ctx = null;
  }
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
