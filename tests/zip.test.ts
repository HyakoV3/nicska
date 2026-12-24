import { describe, expect, it } from "vitest";
import { ErroDeZip, atualizarCrc, conferirCrc, crcDe, dadosDe, listarZip, montarZip, parecidoComZip } from "../src/lib/zip";

// O ZIP do backup completo (src/lib/zip.ts): sem compressão, só o que o app precisa. Os dados são `Blob`s e não são copiados para a memória.

const texto = (s: string) => new TextEncoder().encode(s);
const ler = async (b: Blob) => new TextDecoder().decode(await b.arrayBuffer());
const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

describe("CRC-32", () => {
  it("bate com o valor conhecido de '123456789' (0xCBF43926) e dá o mesmo em blocos", () => {
    expect(atualizarCrc(0, texto("123456789"))).toBe(0xcbf43926);
    expect(atualizarCrc(atualizarCrc(0, texto("12345")), texto("6789"))).toBe(0xcbf43926);
    expect(atualizarCrc(0, new Uint8Array(0))).toBe(0);
  });

  it("de um Blob, em blocos de 1 MiB: o mesmo que de uma vez só", async () => {
    const grande = new Uint8Array(2 * 1024 * 1024 + 123).map((_, i) => (i * 31) % 251);
    expect(await crcDe(new Blob([grande]))).toBe(atualizarCrc(0, grande));
  });
});

describe("montarZip e listarZip", () => {
  const entradas = [
    { nome: "nicska-backup.json", dados: texto('{"formato":"nicska-backup/1"}') },
    { nome: "audios/a1.webm", dados: new Blob([new Uint8Array([1, 2, 3, 4, 5])]) },
    { nome: "videos/ação ü.webm", dados: new Blob([]) }, // nome com acento e entrada vazia
  ];

  it("ida e volta: nomes, tamanhos e conteúdo; o CRC confere", async () => {
    const zip = await montarZip(entradas);
    expect(zip.type).toBe("application/zip");
    const lidas = await listarZip(zip);
    expect(lidas.map((e) => [e.nome, e.tamanho])).toEqual([["nicska-backup.json", 29], ["audios/a1.webm", 5], ["videos/ação ü.webm", 0]]);
    expect(await ler(await dadosDe(zip, lidas[0]))).toBe('{"formato":"nicska-backup/1"}');
    expect(await bytes(await dadosDe(zip, lidas[1]))).toEqual(new Uint8Array([1, 2, 3, 4, 5]));
    for (const e of lidas) await conferirCrc(await dadosDe(zip, e), e);
  });

  it("um ZIP sem entradas é válido", async () => {
    expect(await listarZip(await montarZip([]))).toEqual([]);
  });

  it("reconhece um ZIP pelos primeiros bytes", async () => {
    expect(await parecidoComZip(await montarZip(entradas))).toBe(true);
    expect(await parecidoComZip(new Blob(['{"formato":"nicska-backup/1"}']))).toBe(false);
    expect(await parecidoComZip(new Blob([]))).toBe(false);
  });

  it("um byte trocado nos dados faz o CRC falhar", async () => {
    const zip = await montarZip(entradas);
    const [, audio] = await listarZip(zip);
    const dados = await bytes(zip);
    const ondeComecam = dados.indexOf(1, audio.deslocamento + 30); // o 1º byte dos dados do áudio (1, 2, 3, 4, 5)
    dados[ondeComecam] = 9;
    const adulterado = new Blob([dados]);
    const e = (await listarZip(adulterado))[1];
    await expect(conferirCrc(await dadosDe(adulterado, e), e)).rejects.toMatchObject({ codigo: "crc" });
  });
});

describe("arquivos que não são do app", () => {
  const codigo = (p: Promise<unknown>) => p.then(() => "ok", (e) => (e instanceof ErroDeZip ? e.codigo : "outro"));

  it("texto, arquivo vazio e ZIP cortado ao meio são inválidos", async () => {
    expect(await codigo(listarZip(new Blob(["isto não é um zip"])))).toBe("invalido");
    expect(await codigo(listarZip(new Blob([])))).toBe("invalido");
    const zip = await montarZip([{ nome: "a", dados: texto("conteúdo") }]);
    expect(await codigo(listarZip(zip.slice(0, zip.size - 10)))).toBe("invalido");
  });

  it("recusa nome com .. ou começando em /, e nomes repetidos", async () => {
    expect(await codigo(listarZip(await montarZip([{ nome: "../fora", dados: texto("x") }])))).toBe("invalido");
    expect(await codigo(listarZip(await montarZip([{ nome: "/abs", dados: texto("x") }])))).toBe("invalido");
    expect(await codigo(listarZip(await montarZip([{ nome: "a", dados: texto("x") }, { nome: "a", dados: texto("y") }])))).toBe("invalido");
  });

  it("recusa ZIP comprimido (só o armazenado é lido) trocando o método no diretório central", async () => {
    const zip = await montarZip([{ nome: "a", dados: texto("x") }]);
    const dados = await bytes(zip);
    const central = dados.length - 22 - (46 + 1); // o diretório central tem uma entrada de 46 + 1 bytes
    dados[central + 10] = 8; // método 8 = deflate
    expect(await codigo(listarZip(new Blob([dados])))).toBe("metodo");
  });

  it("recusa a entrada cujos dados passam do fim do arquivo", async () => {
    const zip = await montarZip([{ nome: "a", dados: texto("conteúdo") }]);
    const [e] = await listarZip(zip);
    expect(await codigo(dadosDe(zip, { ...e, tamanho: zip.size }))).toBe("invalido");
  });
});
