import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { Armazenamento } from "../src/lib/armazenamento";
import { novo, percurso, tentativa } from "./armazenamentoFalsos";

// O armazenamento (IndexedDB falso, tests/armazenamentoFalsos.ts): os avatares e a migração do banco v2 para o v3.

describe("avatares", () => {
  const foto = (bytes: number, tipo = "image/webp") => new Blob([new Uint8Array(bytes).fill(7)], { type: tipo });

  it("guarda, lê, troca e apaga a foto de um atirador, cada um com a sua", async () => {
    const a = novo();
    expect(await a.lerAvatar("eu")).toBeNull();
    await a.salvarAvatar("eu", foto(10));
    await a.salvarAvatar("ana", foto(20, "image/jpeg"));
    const lida = await a.lerAvatar("eu");
    expect(lida?.tipo).toBe("image/webp");
    expect(lida?.dados.size).toBe(10);
    expect(lida!.atualizadoEm).toBeGreaterThan(0);
    await a.salvarAvatar("eu", foto(30));
    expect((await a.lerAvatar("eu"))?.dados.size).toBe(30);
    expect((await a.lerAvatar("ana"))?.tipo).toBe("image/jpeg");
    await a.apagarAvatar("eu");
    expect(await a.lerAvatar("eu")).toBeNull();
    expect(await a.lerAvatar("ana")).not.toBeNull();
    await a.apagarAvatar("nao-existe");
  });

  it("apagarTudo leva os avatares também", async () => {
    const a = novo();
    await a.salvarPercurso(percurso("p1"));
    await a.salvarAvatar("eu", foto(10));
    await a.apagarTudo();
    expect(await a.lerAvatar("eu")).toBeNull();
    expect(await a.percursos()).toEqual([]);
  });

  it("o avatar não entra no backup", async () => {
    const a = novo();
    await a.salvarAvatar("eu", foto(10));
    expect(Object.keys(await a.tudo())).toEqual(["atiradores", "percursos", "tentativas"]);
  });

  it("migra do banco v2 para o v3 sem perder nada e cria a loja avatares", async () => {
    const fabrica = new IDBFactory();
    await new Promise<void>((ok, falha) => {
      const r = fabrica.open("nk-dados", 2);
      r.onupgradeneeded = () => {
        const b = r.result;
        b.createObjectStore("percursos", { keyPath: "id" });
        b.createObjectStore("tentativas", { keyPath: "id" }).createIndex("porPercurso", ["percurso_id", "quando", "id"]);
        b.createObjectStore("audios");
        b.createObjectStore("atiradores", { keyPath: "id" });
      };
      r.onsuccess = () => {
        const t = r.result.transaction(["percursos", "tentativas", "atiradores"], "readwrite");
        t.objectStore("percursos").put(percurso("velho"));
        t.objectStore("tentativas").put(tentativa("velho", 5000, { id: "t-velha" }));
        t.objectStore("atiradores").put({ id: "ana", nome: "Ana" });
        t.oncomplete = () => (r.result.close(), ok());
        t.onerror = () => falha(t.error);
      };
      r.onerror = () => falha(r.error);
    });
    const a = new Armazenamento(() => fabrica);
    expect((await a.percursos()).map((p) => p.id)).toEqual(["velho"]);
    expect((await a.atiradores()).map((x) => x.id)).toEqual(["ana"]);
    expect((await a.todasDoPercurso("velho")).map((t) => t.id)).toEqual(["t-velha"]);
    expect(await a.lerAvatar("eu")).toBeNull();
    await a.salvarAvatar("eu", foto(5));
    expect((await a.lerAvatar("eu"))?.dados.size).toBe(5);
    await a.fechar();
  });
});
