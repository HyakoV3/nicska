import { describe, expect, it } from "vitest";
import { Apito, agoraDoApito } from "../src/lib/apito";

// Caracterização (Q6): o grafo de áudio que o apito, o bipe e a voz montam, chamada a chamada e com os números exatos. Uma refatoração que mude a ordem,
// um tempo, um ganho ou a curva do saturador quebra aqui (o som que sai do alto-falante é exatamente o que estas chamadas descrevem).

type Registro = (string | number | boolean | null)[];

/** O que um nó anota quando o apito atribui a uma propriedade; sem entrada aqui, a chave e o valor como vieram. */
const anotacoesDeAtribuicao = new Map<string, (v: unknown) => Registro>([
  ["onended", (v) => ["onended", typeof v]],
  [
    "curve",
    (v) => {
      const c = v as Float32Array;
      return ["curve", c.length, c[0], c[1], c[511], c[512], c[1023], Array.from(c).reduce((a, x) => a + x * x, 0)];
    },
  ],
  ["buffer", (v) => ["buffer", (v as { duration: number }).duration]],
]);

function anotarAtribuicao(chave: string | symbol, v: unknown): Registro {
  const anotar = typeof chave === "string" ? anotacoesDeAtribuicao.get(chave) : undefined;
  return anotar ? anotar(v) : [String(chave), v as string];
}

/** Um `AudioParam` falso que anota cada mudança de valor e cada rampa. */
function paramGravador(anota: (...r: Registro) => number, nome: string) {
  return {
    set value(v: number) {
      anota(`${nome}.value`, v);
    },
    setValueAtTime: (v: number, t: number) => anota(`${nome}.setValueAtTime`, v, t),
    linearRampToValueAtTime: (v: number, t: number) => anota(`${nome}.linearRamp`, v, t),
  };
}

/** Um nó de áudio falso que anota no log cada chamada e cada atribuição (só o `onended` fica guardado no nó). */
function noGravador(log: Registro[], id: string) {
  const anota = (...r: Registro) => log.push([id, ...r]);
  const alvo: Record<string, unknown> = {
    id,
    connect: (d: { id?: string }) => (log.push([id, "connect", d.id ?? "destino"]), d),
    disconnect: () => log.push([id, "disconnect"]),
    start: (t?: number) => log.push([id, "start", t ?? null]),
    stop: (t?: number) => log.push([id, "stop", t ?? null]),
  };
  return new Proxy(alvo, {
    // tezcat:ignore Clean/Params assinatura imposta pelo ProxyHandler.set do JavaScript (alvo, chave, valor)
    set(o, chave, v) {
      if (chave === "onended") o.onended = v;
      log.push([id, ...anotarAtribuicao(chave, v)]);
      return true;
    },
    get(o, chave) {
      if (chave === "frequency" || chave === "gain") return paramGravador(anota, chave);
      return o[chave as string];
    },
  });
}

function contextoGravador() {
  const log: Registro[] = [];
  let n = 0;
  const no = (tipo: string) => noGravador(log, `${tipo}${++n}`);
  const ctx = {
    id: "destino",
    state: "suspended",
    currentTime: 10.25,
    outputLatency: 0.04,
    destination: { id: "destino" },
    resume: async () => {
      log.push(["ctx", "resume"]);
      ctx.state = "running";
    },
    close: async () => {
      log.push(["ctx", "close"]);
      ctx.state = "closed";
    },
    createOscillator: () => (log.push(["ctx", "createOscillator"]), no("osc")),
    createGain: () => (log.push(["ctx", "createGain"]), no("ganho")),
    createWaveShaper: () => (log.push(["ctx", "createWaveShaper"]), no("saturador")),
    createBufferSource: () => (log.push(["ctx", "createBufferSource"]), no("fonte")),
    decodeAudioData: async (b: ArrayBuffer) => (log.push(["ctx", "decodeAudioData", b.byteLength]), { duration: 0.6875 }),
  };
  return { ctx: ctx as unknown as AudioContext, log, nos: () => n };
}

describe("caracterização do som do apito (não pode mudar uma chamada)", () => {
  it("agendar: oscilador, envelope, saturador e as paradas, com os tempos exatos", async () => {
    const { ctx, log } = contextoGravador();
    const apito = new Apito({ contexto: () => ctx });
    expect(await apito.agendar(1.5)).toEqual({ quando: 11.75, atraso: 0.04 });
    expect(await apito.agendar(-1, { frequencia: 2800, duracao: 0.3 })).toEqual({ quando: 10.25, atraso: 0.04 });
    apito.cancelar();
    apito.fechar();
    expect(log).toMatchSnapshot();
  });

  it("avisar: o bipe já, com o envelope do aviso", async () => {
    const { ctx, log } = contextoGravador();
    const apito = new Apito({ contexto: () => ctx });
    expect(await apito.avisar()).toBe(150);
    expect(await apito.avisar(1200, 0.2)).toBe(200);
    expect(log).toMatchSnapshot();
  });

  it("falar: decodifica uma vez, toca a voz e cala ao cancelar; contexto compartilhado não fecha", async () => {
    const { ctx, log } = contextoGravador();
    const apito = new Apito({ contexto: () => ctx, voz: async () => new ArrayBuffer(16), compartilhado: true });
    expect(await apito.falar()).toBe(988);
    expect(await apito.falar()).toBe(988);
    apito.cancelar();
    apito.fechar();
    expect(agoraDoApito(apito.estado)).toBeNull();
    expect(log).toMatchSnapshot();
  });
});
