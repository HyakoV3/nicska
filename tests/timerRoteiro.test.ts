import { describe, expect, it, vi } from "vitest";
import type { Dependencias, VideoLike } from "../src/lib/timer";
import { timerPadrao } from "../src/lib/preferencias";
import { montar, nl } from "./timerFalsos";

// Caracterização do Timer: o roteiro EXATO de cada tentativa, isto é, a ordem de todas as chamadas às dependências (escuta, apito, vídeo, serviço,
// aviso, relógio) entremeada com os estados que a tela recebe. Gravado com o código de antes da refatoração da Q4; qualquer mudança de ordem falha.

const VIDEO = { camera: "traseira" as const, qualidade: { altura: 720 as const, fps: 30 as const } };

function videoFalso(motivo: Awaited<ReturnType<VideoLike["iniciar"]>> = null): VideoLike {
  return { iniciar: vi.fn(async () => motivo), parar: vi.fn(async () => {}), cancelar: vi.fn(async () => {}) };
}

/** Troca cada função das dependências (e da escuta, do apito e do vídeo) por uma que anota a chamada em `roteiro` antes de chamar a original. */
function gravarRoteiro(d: Dependencias, roteiro: string[]): void {
  const objeto = (x: unknown) => x as Record<string, unknown>;
  embrulhar(roteiro, { alvo: objeto(d), prefixo: "", nomes: Object.keys(d).filter((k) => !["escuta", "apito", "video"].includes(k)) });
  embrulhar(roteiro, { alvo: objeto(d.escuta), prefixo: "escuta.", nomes: ["iniciar", "parar", "soltar", "reabrirApito"] });
  embrulhar(roteiro, { alvo: objeto(d.apito), prefixo: "apito.", nomes: ["agendar", "cancelar"] });
  if (d.video) embrulhar(roteiro, { alvo: objeto(d.video), prefixo: "video.", nomes: ["iniciar", "parar", "cancelar"] });
}

function embrulhar(roteiro: string[], { alvo, prefixo, nomes }: { alvo: Record<string, unknown>; prefixo: string; nomes: string[] }): void {
  for (const nome of nomes) {
    const f = alvo[nome];
    if (typeof f === "function") alvo[nome] = anotando(roteiro, { nome: `${prefixo}${nome}`, f: f as (...args: unknown[]) => unknown });
  }
}

function anotando(roteiro: string[], { nome, f }: { nome: string; f: (...args: unknown[]) => unknown }) {
  return (...args: unknown[]) => {
    roteiro.push(`${nome}(${args.map((a) => (typeof a === "function" ? "fn" : JSON.stringify(a))).join(", ")})`);
    return f(...args);
  };
}

function cenario(opc: Parameters<typeof montar>[0] = {}, ajustar: (d: Dependencias) => void = () => {}) {
  const m = montar(opc);
  const roteiro: string[] = [];
  m.d.vibrarPartida = () => {};
  m.d.pararVibracao = () => {};
  ajustar(m.d);
  gravarRoteiro(m.d, roteiro);
  m.t.aoMudar = (i) => roteiro.push(`→ ${JSON.stringify(i)}`);
  return { ...m, roteiro };
}

describe("Timer: roteiro de cada tentativa (caracterização)", () => {
  it("completa, com vídeo, apito detectado e dois disparos", async () => {
    const c = cenario({ sorteio: 0.5, aviso: 300, video: videoFalso() });
    await c.t.iniciar(timerPadrao(), VIDEO);
    await nl();
    await c.r.avancar(2800);
    c.evento("apito", 12.82);
    c.evento("disparo", 14);
    c.evento("disparo", 14.5);
    await c.t.parar();
    c.t.descartar();
    expect(c.roteiro).toMatchSnapshot();
  });

  it("com fone: início estimado e fim pelo silêncio", async () => {
    const c = cenario({ fone: true, sorteio: 0 });
    await c.t.iniciar(timerPadrao());
    await nl();
    await c.r.avancar(5000);
    c.evento("disparo", 12);
    await c.r.avancar(16000);
    await nl();
    expect(c.roteiro).toMatchSnapshot();
  });

  it("apito não ouvido: estimado depois da espera; tom fora da janela reabre o detector", async () => {
    const c = cenario({ sorteio: 0 });
    await c.t.iniciar(timerPadrao());
    await nl();
    c.evento("apito", 10.2);
    await c.r.avancar(5000);
    await c.r.avancar(60000);
    await nl();
    expect(c.roteiro).toMatchSnapshot();
  });

  it("permissão negada, depois cancelar", async () => {
    const c = cenario({ falhaNoMicrofone: Object.assign(new Error("x"), { name: "NotAllowedError" }), video: videoFalso() });
    await c.t.iniciar(timerPadrao(), VIDEO);
    c.t.descartar();
    expect(c.roteiro).toMatchSnapshot();
  });

  it("câmera negada; cancelar no atraso", async () => {
    const c = cenario({ video: videoFalso("negada") });
    await c.t.iniciar(timerPadrao(), VIDEO);
    await nl();
    c.t.cancelar();
    await c.r.avancar(10000);
    expect(c.roteiro).toMatchSnapshot();
  });

  it("áudio perdido com disparos (incompleta) e sem disparos (erro)", async () => {
    const c = cenario({ sorteio: 0 });
    await c.t.iniciar(timerPadrao());
    await nl();
    await c.r.avancar(1000);
    c.evento("apito", 11.01);
    c.evento("disparo", 12);
    c.d.escuta.aoInterromper!();
    await nl();
    c.t.descartar();
    await c.t.iniciar(timerPadrao());
    await nl();
    c.d.escuta.aoInterromper!();
    c.d.escuta.aoInterromper!();
    expect(c.roteiro).toMatchSnapshot();
  });

  it("cancelada enquanto a câmera abria e enquanto o aviso tocava", async () => {
    let abrir!: (m: null) => void;
    const video = { ...videoFalso(), iniciar: vi.fn(() => new Promise<null>((ok) => (abrir = ok))) };
    let avisou: ((ms: number) => void) | null = null;
    let aviso = () => Promise.resolve(0);
    const c = cenario({ video }, (d) => (d.avisar = () => aviso()));
    const p = c.t.iniciar(timerPadrao(), VIDEO);
    await nl();
    c.t.cancelar();
    abrir(null);
    await p;
    await nl();
    aviso = () => new Promise<number>((ok) => (avisou = ok));
    const q = c.t.iniciar(timerPadrao());
    await nl();
    c.t.parar();
    avisou!(200);
    await q;
    await nl();
    expect(c.roteiro).toMatchSnapshot();
  });

  it("iniciar duas vezes e tom em preparando", async () => {
    let liberar!: () => void;
    const c = cenario({}, (d) => (d.escuta.iniciar = vi.fn(() => new Promise<void>((ok) => (liberar = ok)))));
    const p = c.t.iniciar(timerPadrao());
    void c.t.iniciar(timerPadrao());
    c.evento("apito", 1);
    liberar();
    await p;
    await nl();
    expect(c.roteiro).toMatchSnapshot();
  });
});
