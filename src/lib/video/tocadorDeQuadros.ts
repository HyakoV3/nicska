// O laço de quadros do <video> escondido da exportação (videoEscondido.ts): toca de ponta a ponta, entrega cada quadro novo ao motor pelo
// `requestVideoFrameCallback`, pausa com o app escondido ou com a fila do motor cheia, desiste se travar e sempre solta os eventos ao terminar.
import { conferirSinal, exportacaoCancelada } from "./cancelamento";
import { ouvir } from "./ouvintes";
import type { QuadroDoVideo, VideoComQuadros, VideoEscondido } from "./videoEscondido";

/** Sem quadro novo por este tempo com o vídeo tocando e o app à vista, a exportação desiste (em vez de ficar presa para sempre). */
const ESPERA_MAXIMA_MS = 15_000;

/** Um quadro novo: o motor desenha/codifica e, se devolver uma promessa (fila cheia), o vídeo pausa até ela cumprir. */
export type AoQuadro = (mediaTimeS: number) => void | Promise<void>;
/** Avisos ao motor quando o vídeo pausa (app escondido, fila cheia) e retoma: o motor B pausa e retoma o gravador junto. */
export type AoPausar = { pausou?: () => void; retomou?: () => void };

/** Toca o vídeo do começo ao fim, chamando `aoQuadro` a cada quadro novo; cumpre no `ended`. Cancelar, erro do elemento ou travar rejeitam. */
export function tocarAteOFim(v: VideoEscondido, aoQuadro: AoQuadro, sinal: AbortSignal, avisos: AoPausar = {}): Promise<void> {
  conferirSinal(sinal);
  return new Promise((ok, falha) => new Tocador(v.el, { aoQuadro, avisos, sinal, ok, falha }).comecar());
}

type Fim = { aoQuadro: AoQuadro; avisos: AoPausar; sinal: AbortSignal; ok: () => void; falha: (e: unknown) => void };

/** O laço de quadros de uma exportação: pede quadros, pausa ao esconder ou com a fila cheia, desiste se travar, e sempre solta os eventos ao terminar. */
class Tocador {
  private pedido: number | null = null;
  private esperando = false;
  private acabou = false;
  private ultimo = -1;
  private relogio: ReturnType<typeof setInterval> | null = null;
  private visto = Date.now();
  private soltarEventos = () => {};

  constructor(
    private readonly el: VideoComQuadros,
    private readonly f: Fim,
  ) {}

  comecar(): void {
    this.soltarEventos = ouvir([
      [this.el, "ended", () => this.terminar(null)],
      [this.el, "error", () => this.terminar(new Error(`exportar: o vídeo falhou ao tocar (${this.el.error?.code ?? "?"})`))],
      [this.f.sinal, "abort", () => this.terminar(exportacaoCancelada())],
      [document, "visibilitychange", () => (document.hidden ? this.pausar() : this.retomar())],
    ]);
    this.relogio = setInterval(() => this.vigiar(), 1000);
    this.pedir();
    this.el.currentTime = 0;
    if (!document.hidden) this.tocar();
  }

  private tocar(): void {
    this.visto = Date.now();
    // Um `pause()` logo depois (fila cheia, app escondido) rejeita o `play()` com AbortError: não é falha nem cancelamento, só a pausa (o cancelar vem pelo sinal).
    this.el.play().catch((e) => (e instanceof DOMException && e.name === "AbortError" ? undefined : this.terminar(e)));
  }

  private pedir(): void {
    if (!this.acabou && this.pedido === null) this.pedido = this.el.requestVideoFrameCallback(this.aoQuadro);
  }

  private readonly aoQuadro: QuadroDoVideo = (_agora, meta) => {
    this.pedido = null;
    this.visto = Date.now();
    if (this.acabou || meta.mediaTime <= this.ultimo) return this.pedir();
    this.ultimo = meta.mediaTime;
    let fila: void | Promise<void>;
    try {
      fila = this.f.aoQuadro(meta.mediaTime);
    } catch (e) {
      return this.terminar(e);
    }
    this.pedir();
    if (fila) this.esperarFila(fila);
  };

  /** Fila cheia: pausa o vídeo até o motor esvaziar (sem isso, o codificador ficaria para trás e os quadros se acumulariam na memória). */
  private esperarFila(fila: Promise<void>): void {
    this.esperando = true;
    this.pausar();
    fila.then(
      () => {
        this.esperando = false;
        this.retomar();
      },
      (e) => this.terminar(e),
    );
  }

  private pausar(): void {
    if (this.acabou || this.el.paused) return;
    this.el.pause();
    this.f.avisos.pausou?.();
  }

  private retomar(): void {
    if (this.acabou || this.esperando || document.hidden || !this.el.paused || this.el.ended) return;
    this.f.avisos.retomou?.();
    this.tocar();
  }

  /** Tocando, à vista e sem quadro há muito tempo: travou (decodificador do aparelho, arquivo estranho). */
  private vigiar(): void {
    const parado = this.el.paused || document.hidden || this.esperando;
    if (parado) this.visto = Date.now();
    else if (Date.now() - this.visto > ESPERA_MAXIMA_MS) this.terminar(new Error("exportar: o vídeo parou de mandar quadros"));
  }

  /** Uma vez só: cancela o quadro pedido, o relógio e os eventos, pausa e cumpre (`erro` nulo) ou rejeita. */
  private terminar(erro: unknown): void {
    if (this.acabou) return;
    this.acabou = true;
    if (this.pedido !== null) this.el.cancelVideoFrameCallback(this.pedido);
    clearInterval(this.relogio ?? undefined);
    this.soltarEventos();
    this.el.pause();
    if (erro === null) this.f.ok();
    else this.f.falha(erro);
  }
}
