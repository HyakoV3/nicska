import { beforeEach, describe, expect, it, vi } from "vitest";
import { montarZip } from "../src/lib/zip";
import { audio, novo, percurso, tentativa } from "./armazenamentoFalsos";

// O backup completo (src/lib/backupCompleto.ts): exportar o .zip, apagar tudo e importar de volta com o IndexedDB falso. A folha de compartilhamento é trocada por uma
// variável que guarda o arquivo entregue.

vi.stubGlobal("__APP_VERSAO__", "0.0.0");
vi.stubGlobal("__APP_COMMIT__", "teste");
vi.stubGlobal("localStorage", { setItem: vi.fn(), getItem: vi.fn(() => null) });

const estado = { banco: novo(), entregue: null as Blob | null };
vi.mock("../src/lib/armazenamento", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/armazenamento")>()),
  get armazenamento() {
    return estado.banco;
  },
}));
vi.mock("../src/lib/compartilhar", () => ({ podeCompartilhar: () => true, compartilharArquivo: async ({ blob }: { blob: Blob }) => ((estado.entregue = blob), "ok") }));

const { exportarBackupCompleto, NOME_DA_MIDIA, NOME_DO_JSON } = await import("../src/lib/backupCompleto");
const { importarBackupCompleto } = await import("../src/lib/restauracaoDoBackup");
const { lerMidia } = await import("../src/lib/midiaDoBackup");
const { listarZip, dadosDe } = await import("../src/lib/zip");

const eu = { id: "eu", nome: "Eu", divisao: "Open" };
const bytes = async (b: Blob | null) => (b ? Array.from(new Uint8Array(await b.arrayBuffer())) : null);

async function comVideo(id: string, extra: { fixado?: boolean } = {}) {
  const a = estado.banco;
  await a.iniciarVideo(id, { tipo: "video/webm", inicioDoVideoMs: 250 });
  await a.gravarPedaco({ id, n: 0, dados: new Blob([new Uint8Array([1, 2, 3])]) });
  await a.gravarPedaco({ id, n: 1, dados: new Blob([new Uint8Array([4, 5])]) });
  await a.finalizarVideo(id, true);
  await a.definirZeroDoVideo(id, 1500);
  if (extra.fixado) await a.fixarVideo(id, true);
}

async function prepararOrigem() {
  const a = estado.banco;
  await a.salvarPercurso?.(percurso("p1"));
  await a.salvarTentativa(tentativa("p1", 1000, { id: "a" }), audio(40));
  await a.salvarTentativa(tentativa("p1", 2000, { id: "b" }));
  await comVideo("a", { fixado: true });
}

beforeEach(async () => {
  estado.banco = novo();
  estado.entregue = null;
});

describe("exportar", () => {
  it("o .zip leva o JSON, o midia.json e o áudio; o vídeo só se pedido", async () => {
    await prepararOrigem();
    const sem = await exportarBackupCompleto(eu, { videos: false });
    expect(sem).toEqual({ percursos: 1, tentativas: 2, audios: 1, videos: 0 });
    expect((await listarZip(estado.entregue!)).map((e) => e.nome)).toEqual([NOME_DO_JSON, NOME_DA_MIDIA, "audios/1.webm"]);

    const com = await exportarBackupCompleto(eu, { videos: true });
    expect(com.videos).toBe(1);
    const entradas = await listarZip(estado.entregue!);
    expect(entradas.map((e) => e.nome)).toEqual([NOME_DO_JSON, NOME_DA_MIDIA, "audios/1.webm", "videos/1.webm"]);
    const midia = lerMidia(await (await dadosDe(estado.entregue!, entradas[1]!)).text());
    expect(midia.videos.a).toMatchObject({ tipo: "video/webm", parcial: true, fixado: true, inicioDoVideoMs: 250, zeroNoAudioMs: 1500 });
  });
});

describe("importar de volta", () => {
  it("num aparelho vazio, volta tudo: tentativas, áudio (com a duração) e vídeo (com a meta)", async () => {
    await prepararOrigem();
    const original = await bytes(await estado.banco.audio("a"));
    const videoOriginal = await bytes(await estado.banco.video("a"));
    await exportarBackupCompleto(eu, { videos: true });
    const zip = estado.entregue!;

    estado.banco = novo();
    const r = await importarBackupCompleto(zip, { meuId: "eu" });
    expect(r).toMatchObject({ audios: 1, videos: 1, falhas: 0 });
    expect(r.novas.tentativas.length).toBe(2);
    expect(await bytes(await estado.banco.audio("a"))).toEqual(original);
    expect((await estado.banco.tentativaPorId("a"))?.audio).toEqual({ tipo: "audio/webm", segundos: 5, bytes: 40 });
    expect(await estado.banco.tentativaPorId("b")).not.toHaveProperty("audio");
    expect(await bytes(await estado.banco.video("a"))).toEqual(videoOriginal);
    expect(await estado.banco.metaDoVideo("a")).toMatchObject({ tipo: "video/webm", parcial: true, fixado: true, finalizado: true, inicioDoVideoMs: 250, zeroNoAudioMs: 1500 });
  });

  it("importar de novo não duplica nem refaz o que já tem", async () => {
    await prepararOrigem();
    await exportarBackupCompleto(eu, { videos: true });
    const r = await importarBackupCompleto(estado.entregue!, { meuId: "eu" });
    expect(r).toMatchObject({ audios: 0, videos: 0, falhas: 0 });
    expect(r.novas.jaExistiam).toBe(2);
  });

  it("depois de importar só o JSON, o backup completo traz o áudio que faltava (tentativa já existe)", async () => {
    await prepararOrigem();
    await exportarBackupCompleto(eu, { videos: false });
    const zip = estado.entregue!;
    const outro = novo();
    const { lerBackup, novidades, paraImportavel } = await import("../src/lib/documento");
    const json = await (await dadosDe(zip, (await listarZip(zip))[0]!)).text();
    await outro.importar(novidades(paraImportavel(lerBackup(json)), { aqui: await outro.ids(), meuId: "eu" }));
    estado.banco = outro;
    expect(await estado.banco.audio("a")).toBeNull();
    const r = await importarBackupCompleto(zip, { meuId: "eu" });
    expect(r).toMatchObject({ audios: 1, falhas: 0 });
    expect(await estado.banco.audio("a")).not.toBeNull();
  });

  it("áudio com o byte trocado (o CRC do .zip não bate) conta como falha e não entra; o resto entra", async () => {
    await prepararOrigem();
    await exportarBackupCompleto(eu, { videos: false });
    const bruto = new Uint8Array(await estado.entregue!.arrayBuffer());
    const entrada = (await listarZip(estado.entregue!)).find((e) => e.nome === "audios/1.webm")!;
    bruto[entrada.deslocamento + 30 + entrada.nome.length + 3] ^= 0xff;

    estado.banco = novo();
    const r = await importarBackupCompleto(new Blob([bruto]), { meuId: "eu" });
    expect(r).toMatchObject({ audios: 0, falhas: 1 });
    expect(r.novas.tentativas.length).toBe(2);
    expect(await estado.banco.audio("a")).toBeNull();
  });

  it("recusa um .zip que não é do app e um midia.json que aponta para um arquivo que não está lá", async () => {
    await expect(importarBackupCompleto(await montarZip([{ nome: "x.txt", dados: new Uint8Array([1]) }]), { meuId: "eu" })).rejects.toMatchObject({ codigo: "invalido" });
    await expect(importarBackupCompleto(new Blob(["texto"]), { meuId: "eu" })).rejects.toMatchObject({ codigo: "invalido" });
  });

  it("midia.json com formato errado ou campos fora do tipo é recusado", () => {
    expect(() => lerMidia('{"formato":"outro","audios":{},"videos":{}}')).toThrow();
    expect(() => lerMidia('{"formato":"nicska-midia/1","audios":{"a":{"arquivo":"x","tipo":"audio/webm","segundos":"5"}},"videos":{}}')).toThrow();
    expect(lerMidia('{"formato":"nicska-midia/1","audios":{},"videos":{}}')).toEqual({ formato: "nicska-midia/1", audios: {}, videos: {} });
  });
});
