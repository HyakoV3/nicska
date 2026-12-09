// Os falsos dos testes do Timer (tests/timer.test.ts e tests/timerRoteiro.test.ts): um relógio que só anda quando o teste manda e as dependências
// do Timer (escuta, apito, aviso, serviço) como vi.fn, montadas por `montar`.
import { vi } from "vitest";
import type { EventoEscuta } from "../src/lib/escuta";
import { Timer, type Dependencias, type Instantaneo, type VideoLike } from "../src/lib/timer";

// Um relógio falso: `avancar(ms)` dispara, em ordem, o que venceu.
class RelogioDeTeste {
  private agora = 0;
  private id = 0;
  private readonly fila = new Map<number, { quando: number; fn: () => void }>();

  /** Agenda `fn` para daqui a `ms` e devolve o cancelamento (arrow: vai solta para as dependências do Timer). */
  readonly em = (ms: number, fn: () => void) => {
    const k = ++this.id;
    this.fila.set(k, { quando: this.agora + ms, fn });
    return () => this.fila.delete(k);
  };

  /** O próximo agendado que vence até `fim` (o mais cedo), ou nada. */
  private proximo(fim: number) {
    return [...this.fila.entries()].filter(([, v]) => v.quando <= fim).sort((a, b) => a[1].quando - b[1].quando)[0];
  }

  async avancar(ms: number) {
    const fim = this.agora + ms;
    for (let prox = this.proximo(fim); prox; prox = this.proximo(fim)) {
      this.fila.delete(prox[0]);
      this.agora = prox[1].quando;
      prox[1].fn();
      await Promise.resolve();
    }
    this.agora = fim;
  }

  get pendentes() {
    return this.fila.size;
  }
}

export function relogio() {
  return new RelogioDeTeste();
}

export const MICROFONE = { microfone: true } as unknown as MediaStream;

export function montar(opc: { fone?: boolean; falhaNoMicrofone?: Error; sorteio?: number; aviso?: number; avisoFalha?: boolean; video?: VideoLike } = {}) {
  const r = relogio();
  const escuta = {
    aoEvento: null as ((e: EventoEscuta) => void) | null,
    aoInterromper: null as (() => void) | null,
    iniciar: vi.fn(async (_o: unknown) => {
      if (opc.falhaNoMicrofone) throw opc.falhaNoMicrofone;
    }),
    parar: vi.fn(async () => ({ blob: new Blob(["x"]), tipo: "audio/webm", segundos: 5, inicioCtx: 10 })),
    soltar: vi.fn(),
    reabrirApito: vi.fn(),
    fluxoDoMicrofone: MICROFONE,
  };
  const apito = {
    agendar: vi.fn(async (_s: number) => ({ quando: 10 + _s, atraso: 0.05 })),
    cancelar: vi.fn(),
  };
  const avisar = vi.fn(async (_p: unknown) => {
    if (opc.avisoFalha) throw new Error("sem vibrar");
    return opc.aviso ?? 0;
  });
  const servico = { armar: vi.fn(() => true), desarmar: vi.fn() };
  const d: Dependencias = {
    escuta,
    apito,
    avisar,
    em: r.em,
    sortear: () => opc.sorteio ?? 0.5,
    armarServico: servico.armar,
    desarmarServico: servico.desarmar,
    foneConectado: () => opc.fone ?? false,
    motivoDoErro: (e) => ((e as Error).name === "NotAllowedError" ? "negada" : "falhou"),
    agoraIso: () => "2026-11-22T10:00:00-03:00",
    novoId: () => "t1",
    video: opc.video,
  };
  const t = new Timer(d);
  const mudancas: Instantaneo[] = [];
  t.aoMudar = (i) => mudancas.push(i);
  const evento = (tipo: "apito" | "disparo", tempo: number) => escuta.aoEvento!({ tipo, tempo, quadro: Math.round(tempo * 48000) });
  return { t, r, d, escuta, apito, servico, mudancas, evento, avisar };
}

export const nl = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};
