import { IDBObjectStore } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import { lerBackup, lerCompartilhado, montarBackup, montarCompartilhado, novidades, paraImportavel } from "../src/lib/documento";
import { audio, novo, percurso, tentativa } from "./armazenamentoFalsos";

// O armazenamento (IndexedDB falso, tests/armazenamentoFalsos.ts): tentativas de outras pessoas, backup de ida e volta e importarDocumento.

describe("tentativas de outras pessoas (Etapa 8)", () => {
  const outro = { id: "o1", nome: "Ana", divisao: "Open" };
  const dela = [tentativa("p1", 5000, { id: "x1", disparos_ms: [1000, 1300] }), tentativa("p1", 6000, { id: "x2", disparos_ms: [900, 1250] })];
  const compartilhado = () => lerCompartilhado(JSON.stringify(montarCompartilhado("x", { atirador: outro, percurso: percurso("p1"), tentativas: dela })));

  it("importa o percurso e as tentativas dela, guarda quem é, e importar de novo não duplica", async () => {
    const a = novo();
    const n = novidades(compartilhado(), { aqui: await a.ids(), meuId: "eu" });
    expect(n.atiradores).toEqual([outro]);
    await a.importar(n);
    expect((await a.percursos()).map((p) => p.id)).toEqual(["p1"]);
    expect(await a.atiradores()).toEqual([outro]);
    expect((await a.tentativas("p1")).itens.map((t) => [t.id, t.atirador_id])).toEqual([["x2", "o1"], ["x1", "o1"]]);
    const de_novo = novidades(compartilhado(), { aqui: await a.ids(), meuId: "eu" });
    expect(de_novo).toMatchObject({ atiradores: [], percursos: [], tentativas: [], jaExistiam: 2 });
    await a.importar(de_novo);
    expect((await a.resumo()).tentativas).toBe(2);
  });

  it("as minhas listas (histórico, resumo, gráficos) não misturam as dela; quem pede por dono só vê as dele", async () => {
    const a = novo();
    await a.salvarTentativa(tentativa("p1", 1000, { id: "m1", disparos_ms: [1500] }));
    await a.importar(novidades(compartilhado(), { aqui: await a.ids(), meuId: "eu" }));
    expect((await a.tentativas("p1")).itens).toHaveLength(3); // sem dono: tudo (o ranking precisa disso)
    expect((await a.tentativas("p1", { limite: 10, donoId: "eu" })).itens.map((t) => t.id)).toEqual(["m1"]);
    expect((await a.todasDoPercurso("p1", "eu")).map((t) => t.id)).toEqual(["m1"]);
    expect(await a.resumoPorPercurso("eu")).toEqual({ p1: { tentativas: 1, ultima: 1000, melhorMs: 1500 } });
    expect((await a.resumoPorPercurso()).p1.tentativas).toBe(3);
    expect((await a.tentativas("p1", { limite: 10, donoId: "o1" })).itens.map((t) => t.id)).toEqual(["x2", "x1", "m1"]); // as dele e as sem dono (que são "minhas" para qualquer dono)
  });

  it("o backup leva as tentativas e as pessoas importadas, e restaura tudo igual", async () => {
    const a = novo();
    await a.salvarTentativa(tentativa("p1", 1000, { id: "m1" }));
    await a.importar(novidades(compartilhado(), { aqui: await a.ids(), meuId: "eu" }));
    const tudo = await a.tudo();
    const texto = JSON.stringify(montarBackup("x", { atirador: { id: "eu", nome: "Eu" }, percursos: tudo.percursos, tentativas: tudo.tentativas, outros: tudo.atiradores }, new Date("2026-11-22T12:00:00Z")));
    await a.apagarTudo();
    expect(await a.atiradores()).toEqual([]);
    const doc = paraImportavel(lerBackup(texto));
    await a.importar(novidades(doc, { aqui: await a.ids(), meuId: "eu" }));
    const volta = await a.tudo();
    expect(volta.atiradores).toEqual([outro]);
    expect(volta.tentativas.map((t) => [t.id, t.atirador_id])).toEqual(tudo.tentativas.map((t) => [t.id, t.atirador_id]));
  });
});

describe("backup: exportar, limpar os dados e importar devolve exatamente o mesmo", () => {
  it("ida e volta, e importar de novo não duplica", async () => {
    const a = novo();
    await a.salvarPercurso(percurso("p1", 1000));
    await a.salvarPercurso(percurso("p2", 2000));
    await a.salvarTentativa(tentativa("p1", 1000), audio(50));
    await a.salvarTentativa(tentativa("p1", 2000, { pontos: { A: 5, C: 1, D: 0, M: 0, NS: 0, procedimentais: 0, fator: "minor" } }));
    await a.salvarTentativa(tentativa("p2", 3000, { inicio: "estimado", editada: { apagados: 1, inseridos: 2 } }));
    const atirador = { id: "a1", nome: "Atirador Teste" };
    const { percursos, tentativas } = await a.tudo();
    const texto = JSON.stringify(montarBackup("0.1.0", { atirador, percursos, tentativas }, new Date("2026-11-22T12:00:00Z")));

    await a.apagarTudo(); // "limpar os dados do app"
    expect(await a.resumo()).toEqual({ percursos: 0, tentativas: 0, bytesDeAudio: 0 });

    const doc = lerBackup(texto);
    const ids = await a.ids();
    const n = novidades(paraImportavel(doc), { aqui: ids });
    expect(n.tentativas).toHaveLength(3);
    await a.importar(n);

    const depois = await a.tudo();
    const semAudio = tentativas.map(({ audio: _a, ...r }) => r);
    expect(depois.percursos).toEqual(percursos);
    expect(depois.tentativas).toEqual(semAudio);
    expect(JSON.stringify(montarBackup("0.1.0", { atirador, percursos: depois.percursos, tentativas: depois.tentativas }, new Date("2026-11-22T12:00:00Z")))).toBe(texto);

    const ids2 = await a.ids();
    const outra = novidades(paraImportavel(doc), { aqui: ids2 });
    expect(outra).toEqual({ atiradores: [], percursos: [], tentativas: [], jaExistiam: 3 });
    await a.importar(outra);
    expect((await a.resumo()).tentativas).toBe(3);
  });

  it("importar não sobrescreve o que já existe no aparelho (por id)", async () => {
    const a = novo();
    await a.salvarPercurso({ ...percurso("p1"), nome: "O meu" });
    const doc = lerBackup(JSON.stringify(montarBackup("x", { atirador: { id: "a", nome: "A" }, percursos: [{ ...percurso("p1"), nome: "O do arquivo" }], tentativas: [] })));
    const ids = await a.ids();
    await a.importar(novidades(paraImportavel(doc), { aqui: ids }));
    expect((await a.percursos())[0].nome).toBe("O meu");
  });
});

describe("importarDocumento: ler os ids e gravar numa transação só (CONS-044)", () => {
  const outra = { id: "ana", nome: "Ana" };
  const arquivo = () => lerCompartilhado(JSON.stringify(montarCompartilhado("x", { atirador: outra, percurso: percurso("p1"), tentativas: [tentativa("p1", 1000, { id: "t1" }), tentativa("p1", 2000, { id: "t2" })] })));

  it("importa o novo e devolve o que entrou; importar de novo não duplica", async () => {
    const a = novo();
    const n = await a.importarDocumento(arquivo(), "eu");
    expect([n.percursos.length, n.tentativas.length, n.atiradores.length, n.jaExistiam]).toEqual([1, 2, 1, 0]);
    expect((await a.resumo()).tentativas).toBe(2);
    expect((await a.atiradores()).map((x) => x.id)).toEqual(["ana"]);
    const de_novo = await a.importarDocumento(arquivo(), "eu");
    expect(de_novo).toEqual({ atiradores: [], percursos: [], tentativas: [], jaExistiam: 2 });
    expect((await a.resumo()).tentativas).toBe(2);
  });

  it("duas importações ao mesmo tempo: a segunda já vê os ids da primeira (nada é contado em dobro)", async () => {
    const a = novo();
    const [x, y] = await Promise.all([a.importarDocumento(arquivo(), "eu"), a.importarDocumento(arquivo(), "eu")]);
    expect(x.tentativas.length + y.tentativas.length).toBe(2);
    expect(x.jaExistiam + y.jaExistiam).toBe(2);
    expect((await a.resumo()).tentativas).toBe(2);
  });

  it("não sobrescreve o que já existe e, se a gravação falha, não fica nada pela metade", async () => {
    const a = novo();
    await a.salvarPercurso({ ...percurso("p1"), nome: "O meu" });
    const imp = arquivo();
    const original = IDBObjectStore.prototype.put;
    let chamadas = 0;
    const espiao = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (this: IDBObjectStore, ...args: Parameters<typeof original>) {
      if (++chamadas === 3) throw new Error("cota estourada");
      return original.apply(this, args);
    });
    await expect(a.importarDocumento(imp, "eu")).rejects.toThrow("cota estourada");
    espiao.mockRestore();
    expect((await a.resumo()).tentativas).toBe(0);
    expect(await a.atiradores()).toEqual([]);
    await a.importarDocumento(imp, "eu");
    expect((await a.percursos())[0].nome).toBe("O meu");
    expect((await a.resumo()).tentativas).toBe(2);
  });
});
