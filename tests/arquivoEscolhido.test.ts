import { describe, expect, it } from "vitest";
import { tirarArquivoEscolhido } from "../src/lib/arquivoEscolhido";

const evento = (files: unknown[] | null) => {
  const entrada = { files, value: "C:\\fakepath\\a.png" };
  return { entrada, e: { currentTarget: entrada } as unknown as Event };
};

describe("tirarArquivoEscolhido", () => {
  it("devolve o primeiro arquivo e limpa a entrada", () => {
    const arquivo = { name: "a.png" };
    const { entrada, e } = evento([arquivo, { name: "b.png" }]);
    expect(tirarArquivoEscolhido(e)).toBe(arquivo);
    expect(entrada.value).toBe("");
  });

  it("sem arquivo (cancelou) devolve undefined e limpa a entrada do mesmo jeito", () => {
    for (const files of [[], null]) {
      const { entrada, e } = evento(files);
      expect(tirarArquivoEscolhido(e)).toBeUndefined();
      expect(entrada.value).toBe("");
    }
  });
});
