import { describe, expect, it } from "vitest";
import { JANELA_PARA_SAIR_MS, acaoDoVoltar } from "../src/lib/botaoVoltar";

const base = { canGoBack: false, naInicio: true, ocupado: false, agora: 10_000, avisadoEm: null };

describe("botão Voltar do Android", () => {
  it("com histórico, volta um passo (mesmo com o timer rodando)", () => {
    expect(acaoDoVoltar({ ...base, canGoBack: true })).toBe("voltar");
    expect(acaoDoVoltar({ ...base, canGoBack: true, ocupado: true })).toBe("voltar");
  });

  it("sem histórico numa tela de dentro, vai para a inicial", () => {
    expect(acaoDoVoltar({ ...base, naInicio: false })).toBe("inicio");
  });

  it("com o timer ou o par time rodando, nunca sai", () => {
    expect(acaoDoVoltar({ ...base, ocupado: true })).toBe("ocupado");
    expect(acaoDoVoltar({ ...base, ocupado: true, avisadoEm: 9_900 })).toBe("ocupado");
  });

  it("na inicial, o primeiro toque avisa e o segundo, dentro da janela, sai", () => {
    expect(acaoDoVoltar(base)).toBe("avisar");
    expect(acaoDoVoltar({ ...base, avisadoEm: base.agora - JANELA_PARA_SAIR_MS })).toBe("sair");
  });

  it("o segundo toque fora da janela avisa de novo", () => {
    expect(acaoDoVoltar({ ...base, avisadoEm: base.agora - JANELA_PARA_SAIR_MS - 1 })).toBe("avisar");
  });
});
