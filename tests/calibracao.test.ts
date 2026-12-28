import { describe, expect, it } from "vitest";
import { SENSIBILIDADES, calibrarSensibilidade } from "../src/lib/calibracao";

const porLista = (contagens: number[]) => (s: number) => contagens[SENSIBILIDADES.indexOf(s)];

describe("calibração da sensibilidade", () => {
  it("vai de 10% a 100% de 10 em 10", () => {
    expect(SENSIBILIDADES).toEqual([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]);
  });
  it("fica no meio da maior faixa que acha o número de tiros", () => {
    expect(calibrarSensibilidade(porLista([0, 5, 2, 5, 5, 5, 5, 5, 9, 12]), 5)).toBe(0.6);
    expect(calibrarSensibilidade(porLista([0, 1, 3, 5, 5, 8, 9, 9, 9, 9]), 5)).toBe(0.4);
  });
  it("nulo se nenhuma acha", () => {
    expect(calibrarSensibilidade(() => 3, 5)).toBeNull();
  });
});
