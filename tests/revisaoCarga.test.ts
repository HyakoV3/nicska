// A10: o áudio da Revisão abre com o mesmo resultado de antes, é solto quando a tela cheia abre por cima e volta igual quando ela fecha sem começar.
import { describe, expect, it } from "vitest";
import { envelopeParaTela, reprocessar, type OpcoesReprocesso } from "../src/lib/revisao";
import { CargaDoAudio } from "../src/lib/revisaoCarga.svelte";
import type { TrabalhadorDaRevisao } from "../src/lib/revisaoTrabalho";
import { TrabalhadorFalso, type Anotacao } from "./revisaoTrabalhadorFalso";

const SR = 48000;
function sinal(): Float32Array {
  let s = 7;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0), s / 0xffffffff - 0.5);
  const x = new Float32Array(6 * SR);
  for (let i = 0; i < x.length; i++) x[i] = 0.004 * r();
  for (let i = 0; i < SR / 2; i++) x[SR + i] += 0.5 * Math.min(1, i / 96) * Math.sin((2 * Math.PI * 2700 * i) / SR);
  for (const t of [3.0, 3.3, 4.5]) for (let i = 0; i < SR / 2; i++) x[Math.round(t * SR) + i] += 0.7 * Math.exp(-i / SR / 0.015) * 2 * r();
  return x;
}
const X = sinal();
const O: OpcoesReprocesso = { opcoes: { sensibilidade: 0.5, tempoMortoMs: 80 }, zeroEstimadoS: 1.01, inicioOriginal: "detectado" };
const bytes = (e: Float32Array | null | undefined) => (e ? Buffer.from(e.buffer, e.byteOffset, e.byteLength).toString("base64") : null);

/** Um decodificador que dá sempre uma cópia nova do sinal; `segurarProxima` deixa a próxima decodificação pendente até `soltar()`. */
class Decodificador {
  private n = 0;
  private pendente: (() => void) | null = null;
  private segurar = false;
  decodificar = async () => {
    this.n++;
    if (this.segurar) await new Promise<void>((r) => (this.pendente = r));
    return { amostras: new Float32Array(X), taxa: SR };
  };
  segurarProxima = () => void (this.segurar = true);
  soltar = () => ((this.segurar = false), this.pendente?.());
  vezes = () => this.n;
}
const decodificador = () => new Decodificador();

/** O Worker de mentira, com a resposta num setTimeout; o log guarda só o que foi pedido. */
function trabalhador(log: Anotacao[]): () => TrabalhadorDaRevisao {
  return () => new TrabalhadorFalso(log, (f) => setTimeout(f, 0));
}
const pedidos = (log: Anotacao[]) => log.filter((a) => a === "abrir" || a === "reprocessar" || a === "envelope");

const esperarCarga = async (c: CargaDoAudio) => {
  for (let i = 0; i < 50 && c.carregando; i++) await new Promise((r) => setTimeout(r, 0));
};

describe("CargaDoAudio", () => {
  it("abrir dá o mesmo que a Revisão calculava na thread principal (zero, envelope e amostras, bit a bit)", async () => {
    const log: Anotacao[] = [];
    const c = new CargaDoAudio({ blob: new Blob(), criar: trabalhador(log), decodificar: decodificador().decodificar });
    await c.abrir(O);
    const antes = reprocessar({ amostras: X, taxa: SR }, O)!;
    expect(c.carregando).toBe(false);
    expect(c.audio!.zeroS).toBe(antes.zeroS);
    expect(bytes(c.audio!.envelope)).toBe(bytes(envelopeParaTela({ amostras: X, taxa: SR })));
    expect(bytes(c.audio!.amostras)).toBe(bytes(X));
    expect(pedidos(log)).toEqual(["abrir"]);
  });
  it("sem áudio guardado, só para de carregar", async () => {
    const c = new CargaDoAudio({ blob: null });
    await c.abrir(O);
    expect(c).toMatchObject({ carregando: false, falhou: false, audio: null });
  });
  it("sem zero (sem apito e sem o da escuta), falha como antes", async () => {
    const c = new CargaDoAudio({ blob: new Blob(), decodificar: async () => ({ amostras: new Float32Array(SR), taxa: SR }) });
    await c.abrir({ opcoes: {}, zeroEstimadoS: null });
    expect(c).toMatchObject({ carregando: false, falhou: true, audio: null });
  });
  it("a decodificação que falha marca falhou", async () => {
    const c = new CargaDoAudio({ blob: new Blob(), decodificar: async () => Promise.reject(new Error("x")) });
    const aviso = console.warn;
    console.warn = () => {};
    await c.abrir(O);
    console.warn = aviso;
    expect(c).toMatchObject({ carregando: false, falhou: true });
  });
  it("solta debaixo da tela cheia (o zero fica) e volta igual, sem reprocessar: depois de um reprocesso, o zero novo fica", async () => {
    const log: Anotacao[] = [];
    const dec = decodificador();
    const c = new CargaDoAudio({ blob: new Blob(), criar: trabalhador(log), decodificar: dec.decodificar });
    await c.abrir(O);
    const novo: OpcoesReprocesso = { ...O, opcoes: { sensibilidade: 0.8, tempoMortoMs: 40 }, inicioOriginal: undefined };
    const r = await c.reprocessar(novo);
    expect(r).toEqual(reprocessar({ amostras: X, taxa: SR }, novo));
    const zero = c.audio!.zeroS;
    expect(zero).toBe(r!.zeroS);
    c.soltar();
    expect(c.audio).toBeNull();
    expect(c.zeroS).toBe(zero);
    c.voltar();
    await esperarCarga(c);
    expect(c.audio!.zeroS).toBe(zero);
    expect(bytes(c.audio!.envelope)).toBe(bytes(envelopeParaTela({ amostras: X, taxa: SR })));
    expect(pedidos(log)).toEqual(["abrir", "reprocessar", "envelope"]);
    expect(dec.vezes()).toBe(2);
  });
  it("a tela cheia que abre no meio da abertura descarta o que vinha; ao fechar, a abertura recomeça inteira", async () => {
    const log: Anotacao[] = [];
    const dec = decodificador();
    dec.segurarProxima();
    const c = new CargaDoAudio({ blob: new Blob(), criar: trabalhador(log), decodificar: dec.decodificar });
    const abrindo = c.abrir(O);
    c.soltar();
    dec.soltar();
    await abrindo;
    expect(c.audio).toBeNull();
    expect(pedidos(log)).toEqual([]); // nem chegou ao Worker
    c.voltar();
    await esperarCarga(c);
    expect(c.audio!.zeroS).toBe(reprocessar({ amostras: X, taxa: SR }, O)!.zeroS);
    expect(pedidos(log)).toEqual(["abrir"]);
  });
  it("o reprocesso que termina com a tela cheia aberta não muda nada; sem áudio, nulo", async () => {
    const c = new CargaDoAudio({ blob: new Blob(), criar: trabalhador([]), decodificar: decodificador().decodificar });
    await c.abrir(O);
    const indo = c.reprocessar({ ...O, opcoes: { sensibilidade: 0.9 } });
    c.soltar();
    expect(await indo).toBeNull();
    expect(await c.reprocessar(O)).toBeNull();
  });
  it("soltar ao sair descarta a abertura em curso", async () => {
    const dec = decodificador();
    dec.segurarProxima();
    const c = new CargaDoAudio({ blob: new Blob(), decodificar: dec.decodificar });
    const abrindo = c.abrir(O);
    c.soltar();
    dec.soltar();
    await abrindo;
    expect(c.audio).toBeNull();
  });
});
