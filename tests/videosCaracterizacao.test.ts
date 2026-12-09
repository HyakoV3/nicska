import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Armazenamento } from "../src/lib/armazenamento";
import { DIA_MS } from "../src/lib/video/politica";

// Caracterização do armazenamento de vídeos (src/lib/armazenamento/videos.ts): o conteúdo EXATO das lojas `videos` e `videos_pedacos` e o que cada
// método devolve, depois de uma sequência que passa por todos eles, com o relógio fixo. Gravado antes da refatoração da Q4.

vi.stubGlobal("IDBKeyRange", IDBKeyRange);
const bloco = (bytes: number, tipo = "video/webm") => new Blob([new Uint8Array(bytes).fill(7)], { type: tipo });

let agora = 1_000 * DIA_MS;
afterEach(() => vi.restoreAllMocks());

/** As duas lojas inteiras: as metas por id e, de cada pedaço, a chave e o tamanho. */
async function lojas(a: Armazenamento) {
  const b = await (a as unknown as { abrir(): Promise<IDBDatabase> }).abrir();
  const t = b.transaction(["videos", "videos_pedacos"], "readonly");
  const ler = <T,>(r: IDBRequest<T>) => new Promise<T>((ok) => (r.onsuccess = () => ok(r.result)));
  const [ids, metas, chaves, pedacos] = await Promise.all([
    ler(t.objectStore("videos").getAllKeys()),
    ler(t.objectStore("videos").getAll()),
    ler(t.objectStore("videos_pedacos").getAllKeys()),
    ler(t.objectStore("videos_pedacos").getAll() as IDBRequest<Blob[]>),
  ]);
  return { videos: ids.map((id, i) => [id, metas[i]]), pedacos: chaves.map((k, i) => [k, pedacos[i].size]) };
}

describe("armazenamento de vídeos (caracterização)", () => {
  it("cada método, na ordem de uma vida inteira de vídeos", async () => {
    vi.spyOn(Date, "now").mockImplementation(() => agora);
    const a = new Armazenamento(() => new IDBFactory());
    const passos: unknown[] = [];
    const anotar = async (nome: string, p: Promise<unknown>) => passos.push([nome, await p.then((r) => r, (e: Error) => `erro: ${e.message}`)]);

    await anotar("iniciar a", a.iniciarVideo("a", { tipo: "video/webm" }));
    agora += 1000;
    await anotar("iniciar b", a.iniciarVideo("b", { tipo: "video/mp4", inicioDoVideoMs: 340 }));
    for (let n = 0; n < 3; n++) {
      agora += 10;
      await anotar(`pedaço a${n}`, a.gravarPedaco({ id: "a", n, dados: bloco(100 + n) }));
    }
    await anotar("pedaço b fora de ordem", a.gravarPedaco({ id: "b", n: 4, dados: bloco(9, "video/mp4") }));
    await anotar("pedaço b1", a.gravarPedaco({ id: "b", n: 1, dados: bloco(5, "video/mp4") }));
    await anotar("pedaço sem iniciar", a.gravarPedaco({ id: "x", n: 0, dados: bloco(1) }));
    agora += 5;
    await anotar("finalizar a", a.finalizarVideo("a", false));
    await anotar("finalizar b parcial", a.finalizarVideo("b", true));
    await anotar("finalizar x", a.finalizarVideo("x", true));
    await anotar("zero a", a.definirZeroDoVideo("a", 1234.5));
    await anotar("zero x", a.definirZeroDoVideo("x", 1));
    await anotar("fixar b", a.fixarVideo("b", true));
    await anotar("fixar x", a.fixarVideo("x", true));
    await anotar("meta a", a.metaDoVideo("a"));
    await anotar("meta x", a.metaDoVideo("x"));
    await anotar("vídeo b", a.video("b").then((v) => v && [v.size, v.type]));
    await anotar("vídeo x", a.video("x"));
    await anotar("resumo", a.resumoDosVideos());
    passos.push(["lojas depois de gravar", await lojas(a)]);

    agora += 2 * DIA_MS;
    await anotar("iniciar c", a.iniciarVideo("c", { tipo: "video/webm" }));
    await anotar("pedaço c", a.gravarPedaco({ id: "c", n: 0, dados: bloco(400) }));
    await anotar("limpar (espaço)", a.limparVideos({ bytes: 450, dias: null }));
    await anotar("limpar (prazo, preservando c)", a.limparVideos({ bytes: 10_000, dias: 1 }, ["c"]));
    await anotar("reiniciar b", a.iniciarVideo("b", { tipo: "video/webm" }));
    await anotar("apagar c", a.apagarVideo("c"));
    passos.push(["lojas depois de limpar", await lojas(a)]);
    expect(passos).toMatchSnapshot();
  });

  it("limparOrfaos em mais de um lote, com protegidos e pedaços soltos", async () => {
    vi.spyOn(Date, "now").mockImplementation(() => agora);
    const a = new Armazenamento(() => new IDBFactory());
    for (let i = 0; i < 23; i++) {
      const id = `v${String(i).padStart(2, "0")}`;
      await a.iniciarVideo(id, { tipo: "video/webm" });
      if (i % 4 !== 0) await a.gravarPedaco({ id, n: 0, dados: bloco(10 + i) });
      if (i % 3 !== 0) await a.finalizarVideo(id, false);
    }
    await a.fixarVideo("v05", true);
    agora += 3 * DIA_MS;
    const r1 = await a.limparOrfaos(agora - 1000, { protegidos: ["v07", "v08"], agora });
    const r2 = await a.limparOrfaos(agora - 1000, { agora });
    expect({ r1, r2, lojas: await lojas(a) }).toMatchSnapshot();
  });
});
