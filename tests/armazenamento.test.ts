import { describe, expect, it } from "vitest";
import { TAMANHO_DA_PAGINA } from "../src/lib/armazenamento";
import { ranking } from "../src/lib/ranking";
import { lerBackup, montarBackup, novidades, paraImportavel } from "../src/lib/documento";
import { audio, novo, percurso, tentativa } from "./armazenamentoFalsos";

// O armazenamento (IndexedDB falso, tests/armazenamentoFalsos.ts): percursos, tentativas, pontuação e troca de percurso.
// Importação e backup estão em tests/armazenamentoImportacao.test.ts; os avatares e a migração do banco, em tests/armazenamentoAvatares.test.ts.

describe("percursos", () => {
  it("guarda, lista (do mais novo ao mais antigo) e atualiza pelo id", async () => {
    const a = novo();
    await a.salvarPercurso(percurso("p1", 1000));
    await a.salvarPercurso(percurso("p2", 2000));
    expect((await a.percursos()).map((p) => p.id)).toEqual(["p2", "p1"]);
    await a.salvarPercurso({ ...percurso("p1", 1000), nome: "Renomeado" });
    expect((await a.percursos()).find((p) => p.id === "p1")!.nome).toBe("Renomeado");
    expect(await a.percursos()).toHaveLength(2);
  });

  it("apagar o percurso leva as tentativas e os áudios dele, e só dele", async () => {
    const a = novo();
    await a.salvarPercurso(percurso("p1"));
    await a.salvarPercurso(percurso("p2"));
    const t1 = await a.salvarTentativa(tentativa("p1", 1), audio(100));
    const t2 = await a.salvarTentativa(tentativa("p2", 2), audio(100));
    await a.salvarTentativa(tentativa("p1", 3));
    expect(await a.apagarPercurso("p1")).toBe(2);
    expect((await a.percursos()).map((p) => p.id)).toEqual(["p2"]);
    expect((await a.tentativas("p1")).itens).toEqual([]);
    expect(await a.audio(t1.id)).toBeNull();
    expect(await a.audio(t2.id)).not.toBeNull();
  });
});

describe("tentativas", () => {
  it("guarda a tentativa com o áudio e devolve os dois", async () => {
    const a = novo();
    const t = await a.salvarTentativa(tentativa("p1", 1000), audio(1000));
    expect(t.audio).toEqual({ tipo: "audio/webm", segundos: 5, bytes: 1000 });
    const lida = (await a.tentativas("p1")).itens[0];
    expect(lida).toEqual(t);
    expect((await a.audio(t.id))?.size).toBe(1000);
  });

  it("sem áudio, não há áudio guardado", async () => {
    const a = novo();
    const t = await a.salvarTentativa(tentativa("p1", 1000));
    expect(t.audio).toBeUndefined();
    expect(await a.audio(t.id)).toBeNull();
  });

  it("a lista de um percurso vem da mais nova para a mais antiga e não mistura percursos", async () => {
    const a = novo();
    const x = await a.salvarTentativa(tentativa("p1", 1000));
    const y = await a.salvarTentativa(tentativa("p1", 3000));
    const z = await a.salvarTentativa(tentativa("p1", 2000));
    await a.salvarTentativa(tentativa("p2", 2500));
    expect((await a.tentativas("p1")).itens.map((t) => t.id)).toEqual([y.id, z.id, x.id]);
  });

  it("pagina sem repetir nem pular, inclusive com o mesmo instante, e diz quando acabou", async () => {
    const a = novo();
    const ids: string[] = [];
    for (let i = 0; i < TAMANHO_DA_PAGINA + 5; i++) ids.push((await a.salvarTentativa(tentativa("p1", 1000 + Math.floor(i / 2) * 10))).id); // pares com o mesmo instante
    const p1 = await a.tentativas("p1", { limite: 10 });
    expect(p1.itens).toHaveLength(10);
    expect(p1.temMais).toBe(true);
    const u = p1.itens[9];
    const p2 = await a.tentativas("p1", { limite: 10, antes: { quando: u.quando, id: u.id } });
    const u2 = p2.itens[9];
    const p3 = await a.tentativas("p1", { limite: 10, antes: { quando: u2.quando, id: u2.id } });
    const vistos = [...p1.itens, ...p2.itens, ...p3.itens].map((t) => t.id);
    expect(new Set(vistos).size).toBe(ids.length);
    expect(vistos).toHaveLength(ids.length);
    expect(p3.temMais).toBe(false);
    expect((await a.todasDoPercurso("p1")).map((t) => t.id)).toEqual(vistos);
  });

  it("apagar uma tentativa leva o áudio dela", async () => {
    const a = novo();
    const t = await a.salvarTentativa(tentativa("p1", 1), audio(10));
    await a.apagarTentativa(t.id);
    expect((await a.tentativas("p1")).itens).toEqual([]);
    expect(await a.audio(t.id)).toBeNull();
  });

  it("resumo por percurso: quantas, a última e o melhor tempo total", async () => {
    const a = novo();
    await a.salvarTentativa(tentativa("p1", 1000, { disparos_ms: [1000, 2500] }));
    await a.salvarTentativa(tentativa("p1", 5000, { disparos_ms: [900, 2000] }));
    await a.salvarTentativa(tentativa("p1", 3000, { disparos_ms: [] }));
    expect(await a.resumoPorPercurso()).toEqual({ p1: { tentativas: 3, ultima: 5000, melhorMs: 2000 } });
  });

  it("resumo geral soma percursos, tentativas e bytes de áudio", async () => {
    const a = novo();
    await a.salvarPercurso(percurso("p1"));
    await a.salvarTentativa(tentativa("p1", 1), audio(300));
    await a.salvarTentativa(tentativa("p1", 2), audio(200));
    expect(await a.resumo()).toEqual({ percursos: 1, tentativas: 2, bytesDeAudio: 500 });
  });
});

describe("pontuação de uma tentativa já salva", () => {
  const pontos = { A: 5, C: 1, D: 0, M: 0, NS: 0, procedimentais: 0, fator: "minor" as const };
  it("define, troca e tira a pontuação, sem mexer no áudio nem nos outros campos", async () => {
    const a = novo();
    const t = await a.salvarTentativa(tentativa("p1", 1000), audio(100));
    const com = await a.definirPontos(t.id, pontos);
    expect(com?.pontos).toEqual(pontos);
    expect(com?.audio).toEqual(t.audio);
    expect((await a.audio(t.id))?.size).toBe(100);
    expect((await a.tentativas("p1")).itens[0].pontos).toEqual(pontos);
    expect((await a.definirPontos(t.id, { ...pontos, A: 6 }))?.pontos?.A).toBe(6);
    const sem = await a.definirPontos(t.id, null);
    expect(sem).not.toHaveProperty("pontos");
    expect((await a.tentativas("p1")).itens[0]).not.toHaveProperty("pontos");
  });
  it("tentativa que não existe devolve nulo e nada é criado", async () => {
    const a = novo();
    expect(await a.definirPontos("nao-existe", pontos)).toBeNull();
    expect((await a.resumo()).tentativas).toBe(0);
  });
  it("a pontuação vai e volta pelo backup", async () => {
    const a = novo();
    const t = await a.salvarTentativa(tentativa("p1", 1000));
    await a.definirPontos(t.id, pontos);
    const { percursos, tentativas } = await a.tudo();
    const doc = lerBackup(JSON.stringify(montarBackup("x", { atirador: { id: "a", nome: "A" }, percursos: [percurso("p1"), ...percursos], tentativas })));
    expect(doc.tentativas[0].pontos).toEqual(pontos);
  });
});

describe("trocar o percurso de uma tentativa salva", () => {
  it("move a tentativa (mesmo id, áudio e pontos intactos) e o índice, o resumo e as listas acompanham", async () => {
    const a = novo();
    await a.salvarPercurso(percurso("p1"));
    await a.salvarPercurso(percurso("p2"));
    const t = await a.salvarTentativa(tentativa("p1", 1000, { pontos: { A: 5, C: 0, D: 0, M: 0, NS: 0, procedimentais: 0, fator: "minor" } }), audio(100));
    const fica = await a.salvarTentativa(tentativa("p1", 2000));
    const nova = await a.trocarPercurso(t.id, "p2");
    expect(nova).toMatchObject({ id: t.id, percurso_id: "p2", pontos: t.pontos, audio: t.audio });
    expect((await a.tentativas("p1")).itens.map((x) => x.id)).toEqual([fica.id]);
    expect((await a.tentativas("p2")).itens.map((x) => x.id)).toEqual([t.id]);
    expect((await a.todasDoPercurso("p2")).map((x) => x.id)).toEqual([t.id]);
    const r = await a.resumoPorPercurso();
    expect([r.p1.tentativas, r.p2.tentativas]).toEqual([1, 1]);
    expect((await a.audio(t.id))?.size).toBe(100);
    expect((await a.resumo()).tentativas).toBe(2);
  });
  it("o backup leva a tentativa já no percurso novo, com o mesmo id (a importação deduplica por ele)", async () => {
    const a = novo();
    await a.salvarPercurso(percurso("p1"));
    await a.salvarPercurso(percurso("p2"));
    const t = await a.salvarTentativa(tentativa("p1", 1000));
    await a.trocarPercurso(t.id, "p2");
    const { percursos, tentativas } = await a.tudo();
    const doc = lerBackup(JSON.stringify(montarBackup("x", { atirador: { id: "a", nome: "A" }, percursos, tentativas })));
    expect(doc.tentativas.map((x) => [x.id, x.percurso_id])).toEqual([[t.id, "p2"]]);
    expect(novidades(paraImportavel(doc), { aqui: await a.ids(), meuId: "a" })).toMatchObject({ tentativas: [], jaExistiam: 1 });
  });
  it("o ranking do percurso de destino passa a contar a tentativa movida, e o de origem deixa de contá-la", async () => {
    const a = novo();
    await a.salvarPercurso(percurso("p1"));
    await a.salvarPercurso(percurso("p2"));
    const rapida = await a.salvarTentativa(tentativa("p1", 1000, { disparos_ms: [800, 1500] }));
    await a.salvarTentativa(tentativa("p2", 2000, { disparos_ms: [900, 3000] }));
    const eu = { id: "eu", nome: "Eu" };
    const melhor = async (id: string) => ranking(await a.todasDoPercurso(id), { eu, outros: [] }).linhas[0]?.melhorMs;
    expect(await melhor("p2")).toBe(3000);
    await a.trocarPercurso(rapida.id, "p2");
    expect(await melhor("p2")).toBe(1500);
    expect(await melhor("p1")).toBeUndefined();
  });
  it("devolve nulo (sem criar nada) se a tentativa ou o percurso de destino não existem", async () => {
    const a = novo();
    await a.salvarPercurso(percurso("p1"));
    const t = await a.salvarTentativa(tentativa("p1", 1000));
    expect(await a.trocarPercurso("nao-existe", "p1")).toBeNull();
    expect(await a.trocarPercurso(t.id, "fantasma")).toBeNull();
    expect((await a.tentativas("p1")).itens.map((x) => x.id)).toEqual([t.id]);
    expect((await a.resumoPorPercurso()).fantasma).toBeUndefined();
  });
  it("mover para o mesmo percurso não muda nada", async () => {
    const a = novo();
    await a.salvarPercurso(percurso("p1"));
    const t = await a.salvarTentativa(tentativa("p1", 1000));
    expect(await a.trocarPercurso(t.id, "p1")).toEqual(t);
  });
});
