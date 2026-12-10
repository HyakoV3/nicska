import { afterEach, describe, expect, it, vi } from "vitest";

// R20: se uma ligação lançar ao montar o Timer da aba, o que já foi ligado é solto (nada vaza).
const desligarEsconder = vi.fn();
const desligarServico = vi.fn();
vi.mock("../src/lib/timerCicloDeVida", () => ({
  cancelarAoEsconder: vi.fn(() => desligarEsconder),
  ligarServicoAndroid: vi.fn(() => desligarServico),
  interromperVideoAoEsconder: vi.fn(() => { throw new Error("falhou ao ligar o vídeo"); }),
}));
const { ligarTimerDaAba } = await import("../src/lib/timerLigacao");

afterEach(() => vi.clearAllMocks());

describe("ligarTimerDaAba", () => {
  it("interromperVideoAoEsconder lança: solta os ouvintes já ligados e propaga o erro", () => {
    expect(() => ligarTimerDaAba(() => {}, () => {}, () => false)).toThrow("falhou ao ligar o vídeo");
    expect(desligarEsconder).toHaveBeenCalledTimes(1);
    expect(desligarServico).toHaveBeenCalledTimes(1);
  });
});
