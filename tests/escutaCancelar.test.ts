import { describe, expect, it, vi } from "vitest";
import { Escuta } from "../src/lib/escuta";
import { contextoDaEscuta, escutaAtiva, taxaDaEscuta } from "../src/lib/escutaOperacoes";
import { aguardar, contextos, fluxos, getUserMedia, instalarNavegadorFalso, modulo, nos, novoFluxo, pedido, trocarModulo, trocarPedido } from "./escutaFalsos";

// A escuta com o navegador falso (tests/escutaFalsos.ts): cancelar (soltar), a interrupção do microfone e a corrida de cancelar durante o iniciar.
// O começo e o fim normais da escuta estão em tests/escuta.test.ts.
instalarNavegadorFalso();

describe("cancelar (soltar) e interrupção", () => {
  it("estado público durante e depois da escuta: tempos de início, fluxo e taxa", async () => {
    const e = new Escuta();
    expect(e.inicioDaGravacaoMs).toBeNull();
    expect(e.fluxoDoMicrofone).toBeNull();
    expect(taxaDaEscuta(e)).toBe(0);
    const p = e.iniciar();
    const f = novoFluxo();
    pedido.ok(f);
    await p;
    expect(e.fluxoDoMicrofone).toBe(f);
    expect(typeof e.inicioDaGravacaoMs).toBe("number");
    expect(taxaDaEscuta(e)).toBe(48000);
    e.soltar();
    expect(e.inicioDaGravacaoMs).toBeNull();
    expect(e.fluxoDoMicrofone).toBeNull();
    expect(taxaDaEscuta(e)).toBe(0);
  });

  it("soltar depois de iniciar libera tudo e é idempotente", async () => {
    const e = new Escuta();
    pedido.ok(novoFluxo());
    await e.iniciar();
    e.soltar();
    e.soltar();
    expect(escutaAtiva(e)).toBe(false);
    expect(contextoDaEscuta(e)).toBeNull();
    expect(fluxos[0].trilha.parada).toBe(true);
    expect(contextos[0].fechado).toBe(true);
    expect(nos[0].port.onmessage).toBeNull();
  });

  it("depois de soltar, a escuta pode iniciar de novo", async () => {
    const e = new Escuta();
    pedido.ok(novoFluxo());
    await e.iniciar();
    e.soltar();
    trocarPedido();
    pedido.ok(novoFluxo());
    await e.iniciar();
    expect(escutaAtiva(e)).toBe(true);
    expect(contextos).toHaveLength(2);
  });

  it("trilha que termina ou contexto que sai de running avisam aoInterromper", async () => {
    const e = new Escuta();
    const aviso = vi.fn();
    e.aoInterromper = aviso;
    const f = novoFluxo();
    pedido.ok(f);
    await e.iniciar();
    f.trilha.emitir("ended");
    expect(aviso).toHaveBeenCalledTimes(1);
    contextos[0].state = "interrupted";
    contextos[0].onstatechange!();
    expect(aviso).toHaveBeenCalledTimes(2);
  });

  it("depois de soltar, mudança de estado do contexto antigo não avisa", async () => {
    const e = new Escuta();
    const aviso = vi.fn();
    e.aoInterromper = aviso;
    pedido.ok(novoFluxo());
    await e.iniciar();
    const ctx = contextos[0];
    e.soltar();
    expect(ctx.onstatechange).toBeNull();
    expect(aviso).not.toHaveBeenCalled();
  });

  it("reabrirApito manda a mensagem ao worklet (e é inócuo sem escuta)", async () => {
    const e = new Escuta();
    e.reabrirApito();
    pedido.ok(novoFluxo());
    await e.iniciar();
    e.reabrirApito();
    expect(nos[0].mensagens).toContainEqual({ t: "reabrir-apito" });
  });
});

describe("corrida cancelar durante iniciar", () => {
  it("cancelar com a permissão pendente: o iniciar antigo termina sem ativar a escuta", async () => {
    const e = new Escuta();
    const p = e.iniciar();
    await aguardar();
    e.soltar();
    const f = novoFluxo();
    pedido.ok(f);
    await p.catch(() => {});
    expect(escutaAtiva(e)).toBe(false);
    expect(contextoDaEscuta(e)).toBeNull();
    // o microfone que chegou tarde não pode ficar aberto
    expect(f.trilha.parada).toBe(true);
  });

  // CONS-022 / 07·MOT-001: o iniciar antigo, ao retomar, não pode soltar a escuta NOVA (corrigido com a geração em `Escuta`).
  it("cancelar e iniciar de novo enquanto o primeiro pedido pende: a tentativa nova sobrevive", async () => {
    const e = new Escuta();
    const p1 = e.iniciar();
    p1.catch(() => {});
    await aguardar();
    e.soltar();
    const pedido1 = pedido;
    trocarPedido();
    const p2 = e.iniciar();
    await aguardar();
    const f1 = novoFluxo();
    const f2 = novoFluxo();
    pedido1.ok(f1);
    await aguardar();
    pedido.ok(f2);
    await p1.catch(() => {});
    await p2;
    expect(escutaAtiva(e)).toBe(true);
    expect(contextoDaEscuta(e)).toBe(contextos[1]);
    expect(contextos[1].fechado).toBe(false);
    expect(f2.trilha.parada).toBe(false);
    expect(f1.trilha.parada).toBe(true);
  });
  it("o iniciar cancelado termina com AbortError (e não com um erro espúrio de contexto fechado)", async () => {
    const e = new Escuta();
    const p = e.iniciar();
    await aguardar();
    e.soltar();
    pedido.ok(novoFluxo());
    await expect(p).rejects.toMatchObject({ name: "AbortError" });
  });

  it("cancelar enquanto o módulo do worklet ainda carrega: o iniciar antigo desiste sem pedir o microfone", async () => {
    trocarModulo();
    const e = new Escuta();
    const p = e.iniciar();
    p.catch(() => {});
    await aguardar();
    e.soltar();
    modulo.ok();
    await expect(p).rejects.toMatchObject({ name: "AbortError" });
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(escutaAtiva(e)).toBe(false);
  });

  it("iniciar de novo sem soltar, com o primeiro ainda esperando: o primeiro é substituído e seu contexto é fechado", async () => {
    const e = new Escuta();
    const p1 = e.iniciar();
    p1.catch(() => {});
    await aguardar();
    const pedido1 = pedido;
    trocarPedido();
    const p2 = e.iniciar();
    await aguardar();
    const f1 = novoFluxo();
    const f2 = novoFluxo();
    pedido1.ok(f1);
    pedido.ok(f2);
    await expect(p1).rejects.toMatchObject({ name: "AbortError" });
    await p2;
    expect(contextos[0].fechado).toBe(true);
    expect(contextos[1].fechado).toBe(false);
    expect(f1.trilha.parada).toBe(true);
    expect(f2.trilha.parada).toBe(false);
    expect(escutaAtiva(e)).toBe(true);
  });

  it("falha real da tentativa vigente continua chegando como o erro original", async () => {
    const e = new Escuta();
    const p = e.iniciar();
    p.catch(() => {});
    pedido.falha(new DOMException("sem aparelho", "NotFoundError"));
    await expect(p).rejects.toMatchObject({ name: "NotFoundError" });
  });
});
