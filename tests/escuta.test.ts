import { describe, expect, it, vi } from "vitest";
import { Escuta } from "../src/lib/escuta";
import { contextoDaEscuta, definirEnvelope, escutaAtiva, taxaDaEscuta } from "../src/lib/escutaOperacoes";
import {
  Contexto, Gravador, No, aguardar, contextos, fluxos, getUserMedia, gravadores, instalarNavegadorFalso, modulo, nos, novoFluxo, pedido,
  trocarModulo, trocarPedido,
} from "./escutaFalsos";

// A escuta com o navegador falso (tests/escutaFalsos.ts): AudioContext, getUserMedia, AudioWorkletNode e MediaRecorder são fakes controláveis. O áudio real fica no e2e.
// Cancelar (soltar), a interrupção e a corrida de cancelar durante o iniciar estão em tests/escutaCancelar.test.ts.
instalarNavegadorFalso();

describe("iniciar", () => {
  it("abre o microfone cru, liga o detector e a gravação", async () => {
    const e = new Escuta();
    const p = e.iniciar({ sensibilidade: 0.5 });
    pedido.ok(novoFluxo());
    await p;
    expect(getUserMedia).toHaveBeenCalledWith({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    expect(escutaAtiva(e)).toBe(true);
    expect(taxaDaEscuta(e)).toBe(48000);
    expect(contextoDaEscuta(e)).toBe(contextos[0]);
    expect(e.filtrosDesligados).toBe(true);
    expect(gravadores[0].state).toBe("recording");
  });

  it("filtros ligados ou desconhecidos", async () => {
    const e = new Escuta();
    const f = novoFluxo();
    f.trilha.settings = { echoCancellation: true, noiseSuppression: false, autoGainControl: false };
    pedido.ok(f);
    await e.iniciar();
    expect(e.filtrosDesligados).toBe(false);
    e.soltar();
    trocarPedido();
    const g = novoFluxo();
    g.trilha.settings = {};
    pedido.ok(g);
    await e.iniciar();
    expect(e.filtrosDesligados).toBeNull();
  });

  it("entrega eventos e envelope do worklet, com o tempo no relógio do contexto", async () => {
    const e = new Escuta();
    const eventos: unknown[] = [];
    const picos: number[][] = [];
    e.aoEvento = (x) => eventos.push(x);
    definirEnvelope(e, (p) => picos.push(p));
    pedido.ok(novoFluxo());
    await e.iniciar();
    nos[0].port.onmessage!({ data: { t: "evento", tipo: "disparo", quadro: 96000 } });
    nos[0].port.onmessage!({ data: { t: "envelope", picos: [0.1, 0.2] } });
    expect(eventos).toEqual([{ tipo: "disparo", quadro: 96000, tempo: 2 }]);
    expect(picos).toEqual([[0.1, 0.2]]);
  });

  it("só liga o envelope no worklet se alguém o consome (CONS-048)", async () => {
    const e = new Escuta();
    pedido.ok(novoFluxo());
    await e.iniciar();
    expect(nos[0].mensagens).not.toContainEqual(expect.objectContaining({ t: "envelope" }));
    definirEnvelope(e, () => {});
    expect(nos[0].mensagens).toContainEqual({ t: "envelope", ligado: true });
    definirEnvelope(e, null);
    expect(nos[0].mensagens).toContainEqual({ t: "envelope", ligado: false });
  });

  it("aoEnvelope definido antes de iniciar liga o envelope assim que o nó existe", async () => {
    const e = new Escuta();
    definirEnvelope(e, () => {});
    pedido.ok(novoFluxo());
    await e.iniciar();
    expect(nos[0].mensagens).toContainEqual({ t: "envelope", ligado: true });
  });

  it("atribuir aoEnvelope direto avisa o worklet (R6), com a escuta ativa ou antes de iniciar", async () => {
    const e = new Escuta();
    const f = () => {};
    e.aoEnvelope = f;
    expect(e.aoEnvelope).toBe(f);
    pedido.ok(novoFluxo());
    await e.iniciar();
    expect(nos[0].mensagens).toContainEqual({ t: "envelope", ligado: true });
    nos[0].mensagens.length = 0;
    e.aoEnvelope = null;
    expect(nos[0].mensagens).toEqual([{ t: "envelope", ligado: false }]);
    e.aoEnvelope = f;
    expect(nos[0].mensagens).toEqual([{ t: "envelope", ligado: false }, { t: "envelope", ligado: true }]);
  });

  it("segunda chamada com a escuta ativa não faz nada", async () => {
    const e = new Escuta();
    pedido.ok(novoFluxo());
    await e.iniciar();
    await e.iniciar();
    expect(contextos).toHaveLength(1);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it("sem getUserMedia: NotSupportedError", async () => {
    vi.stubGlobal("navigator", {});
    await expect(new Escuta().iniciar()).rejects.toMatchObject({ name: "NotSupportedError" });
    expect(contextos).toHaveLength(0);
  });

  it("sem MediaRecorder: escuta ativa, sem áudio", async () => {
    vi.stubGlobal("MediaRecorder", undefined);
    const e = new Escuta();
    pedido.ok(novoFluxo());
    await e.iniciar();
    expect(escutaAtiva(e)).toBe(true);
    expect(await e.parar()).toBeNull();
  });
});

describe("erro de permissão", () => {
  it("negada: propaga o erro e deixa tudo solto", async () => {
    const e = new Escuta();
    const p = e.iniciar();
    pedido.falha(new DOMException("negado", "NotAllowedError"));
    await expect(p).rejects.toMatchObject({ name: "NotAllowedError" });
    expect(escutaAtiva(e)).toBe(false);
    expect(contextoDaEscuta(e)).toBeNull();
    expect(contextos[0].fechado).toBe(true);
  });

  it("falha do gravador no último passo: propaga o erro e solta nó, microfone e contexto", async () => {
    vi.spyOn(Gravador.prototype, "start").mockImplementation(() => {
      throw new Error("gravador quebrou");
    });
    const e = new Escuta();
    const p = e.iniciar();
    const f = novoFluxo();
    pedido.ok(f);
    await expect(p).rejects.toThrow("gravador quebrou");
    expect(escutaAtiva(e)).toBe(false);
    expect(contextoDaEscuta(e)).toBeNull();
    expect(e.inicioDaGravacaoMs).toBeNull();
    expect(e.fluxoDoMicrofone).toBeNull();
    expect(nos[0].desconectado).toBe(true);
    expect(nos[0].mensagens).toContainEqual({ t: "parar" });
    expect(f.trilha.parada).toBe(true);
    expect(contextos[0].fechado).toBe(true);
    expect(e.filtrosDesligados).toBe(true); // o que se soube dos filtros fica
    vi.restoreAllMocks();
  });

  it("falha ao carregar o worklet também solta o contexto", async () => {
    trocarModulo();
    const e = new Escuta();
    const p = e.iniciar();
    modulo.falha(new Error("sem módulo"));
    await expect(p).rejects.toThrow("sem módulo");
    expect(contextos[0].fechado).toBe(true);
    expect(getUserMedia).not.toHaveBeenCalled();
  });
});

describe("parar", () => {
  it("entrega o áudio da tentativa e devolve o microfone", async () => {
    const e = new Escuta();
    pedido.ok(novoFluxo());
    await e.iniciar();
    const t = await e.parar();
    expect(t).not.toBeNull();
    expect(t!.tipo).toBe("audio/webm");
    expect(t!.blob.size).toBe(3);
    expect(t!.inicioCtx).toBe(1.5);
    expect(t!.segundos).toBeGreaterThanOrEqual(0);
    expect(escutaAtiva(e)).toBe(false);
    expect(fluxos[0].trilha.parada).toBe(true);
    expect(contextos[0].fechado).toBe(true);
    expect(nos[0].mensagens).toContainEqual({ t: "parar" });
    expect(nos[0].desconectado).toBe(true);
  });

  it("gravador que nunca avisa o fim: sai pelo limite de 4 s", async () => {
    vi.useFakeTimers();
    try {
      const e = new Escuta();
      pedido.ok(novoFluxo());
      await e.iniciar();
      gravadores[0].travar = true;
      const p = e.parar();
      await vi.advanceTimersByTimeAsync(4000);
      expect((await p)?.blob.size).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("sem nada gravado devolve nulo", async () => {
    vi.spyOn(Gravador.prototype, "start").mockImplementation(function (this: Gravador) {
      this.state = "recording";
    });
    const e = new Escuta();
    pedido.ok(novoFluxo());
    await e.iniciar();
    expect(await e.parar()).toBeNull();
    vi.restoreAllMocks();
  });

  it("sem escuta iniciada não quebra", async () => {
    expect(await new Escuta().parar()).toBeNull();
  });
});

describe("fábricas injetadas", () => {
  it("a Escuta usa as fábricas que recebe, não os globais do navegador", async () => {
    const ctx = new Contexto();
    const f = novoFluxo();
    const no = new No();
    const fab = {
      temMicrofone: () => true,
      contexto: () => ctx as unknown as AudioContext,
      abrirMicrofone: async () => f as unknown as MediaStream,
      no: () => no as unknown as AudioWorkletNode,
      gravador: () => null,
      erro: (m: string, n: string) => Object.assign(new Error(m), { name: n }),
    };
    vi.stubGlobal("AudioContext", undefined);
    const e = new Escuta(fab);
    await e.iniciar();
    expect(escutaAtiva(e)).toBe(true);
    expect(contextos).toHaveLength(1); // só o criado aqui, pela própria fábrica
    expect(await e.parar()).toBeNull(); // sem gravador
    expect(f.trilha.parada).toBe(true);
  });

  it("sem microfone: o erro vem da fábrica", async () => {
    const fab = { temMicrofone: () => false, erro: (m: string, n: string) => Object.assign(new Error(m), { name: n }) };
    await expect(new Escuta(fab as never).iniciar()).rejects.toMatchObject({ name: "NotSupportedError" });
  });
});

