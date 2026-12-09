import { describe, expect, it } from "vitest";
import { centesimosDe, deveAtualizar, opcoesAoVivo, opcoesEssenciais } from "../src/lib/video/aoVivo";

describe("centesimosDe", () => {
  it("é o valor que o cronômetro mostra (2 casas) e -1 no STAND BY", () => {
    expect(centesimosDe(1.484)).toBe(148);
    expect(centesimosDe(1.486)).toBe(149);
    expect(centesimosDe(0)).toBe(0);
    expect(centesimosDe(-1)).toBe(-1);
    expect(centesimosDe(Number.NaN)).toBe(-1);
  });
});

describe("deveAtualizar: só se o centésimo mudou E passou o intervalo da taxa", () => {
  it("valor igual nunca atualiza, por mais tempo que tenha passado", () => {
    expect(deveAtualizar({ ultimoMostradoCs: 148, novoCs: 148, ultimoTs: 0, agoraTs: 10_000, taxaHz: 30 })).toBe(false);
  });
  it("valor novo antes do intervalo não atualiza; depois, sim", () => {
    expect(deveAtualizar({ ultimoMostradoCs: 148, novoCs: 149, ultimoTs: 1000, agoraTs: 1010, taxaHz: 30 })).toBe(false); // 10 ms < ~28 ms
    expect(deveAtualizar({ ultimoMostradoCs: 148, novoCs: 149, ultimoTs: 1000, agoraTs: 1034, taxaHz: 30 })).toBe(true);
  });
  it("a folga deixa passar um quadro de 60 Hz a 30 Hz (jitter) sem cair para 20 Hz", () => {
    expect(deveAtualizar({ ultimoMostradoCs: 1, novoCs: 2, ultimoTs: 1000, agoraTs: 1000 + 1000 / 60 * 2 - 1, taxaHz: 30 })).toBe(true); // 2 quadros menos 1 ms
    expect(deveAtualizar({ ultimoMostradoCs: 1, novoCs: 2, ultimoTs: 1000, agoraTs: 1000 + 1000 / 60, taxaHz: 30 })).toBe(false); // 1 quadro só
  });
  it("a 60 Hz basta um quadro; a 10 Hz, uns 85 ms", () => {
    expect(deveAtualizar({ ultimoMostradoCs: 1, novoCs: 2, ultimoTs: 1000, agoraTs: 1000 + 16.7, taxaHz: 60 })).toBe(true);
    expect(deveAtualizar({ ultimoMostradoCs: 1, novoCs: 2, ultimoTs: 1000, agoraTs: 1050, taxaHz: 10 })).toBe(false);
    expect(deveAtualizar({ ultimoMostradoCs: 1, novoCs: 2, ultimoTs: 1000, agoraTs: 1090, taxaHz: 10 })).toBe(true);
  });
  it("a primeira vez (nada mostrado) sempre passa", () => {
    expect(deveAtualizar({ ultimoMostradoCs: Number.NaN, novoCs: 0, ultimoTs: Number.NEGATIVE_INFINITY, agoraTs: 5, taxaHz: 10 })).toBe(true);
  });
  it("taxa inválida vale sem limite de taxa", () => {
    expect(deveAtualizar({ ultimoMostradoCs: 1, novoCs: 2, ultimoTs: 1000, agoraTs: 1000, taxaHz: 0 })).toBe(true);
    expect(deveAtualizar({ ultimoMostradoCs: 1, novoCs: 1, ultimoTs: 1000, agoraTs: 2000, taxaHz: 0 })).toBe(false);
  });
});

describe("opcoesEssenciais (modo leve)", () => {
  it("só o STAND BY e o cronômetro: nada de avatar, nome, cabeçalho, splits nem marca", () => {
    expect(opcoesEssenciais()).toEqual({ ligado: true, avatar: false, nome: false, cabecalho: false, splits: false, marca: false });
  });
  it("é o mesmo que opcoesAoVivo devolve com o overlay desligado em Ajustes", () => {
    expect(opcoesAoVivo({ ligado: false, avatar: true, nome: true, cabecalho: true, splits: true, marca: true })).toEqual(opcoesEssenciais());
  });
});
