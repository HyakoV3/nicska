import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A entrada dos motores da exportação com os tempos (video/exportarComTempos.ts): o vídeo, os dados do overlay pelo mesmo caminho do player, as preferências,
// os textos no idioma da tela, o tema e as imagens decodificadas (foto e logo) que o `soltar` fecha. Escrito antes de dividir `prepararEntrada` em passos.

const banco = { metaDoVideo: vi.fn(), lerAvatar: vi.fn() };
const prefs = { ligado: true, avatar: true, nome: true, cabecalho: true, splits: true, marca: true };
vi.mock("../src/lib/armazenamento", () => ({ armazenamento: banco }));
vi.mock("../src/lib/compartilhar", () => ({ videoParaEnviar: vi.fn(async () => new Blob(["v"], { type: "video/webm" })) }));
vi.mock("../src/lib/preferencias", () => ({ lerOverlay: () => ({ ...prefs }) }));
vi.mock("../src/lib/registro", () => ({ lerAtirador: (padrao: string) => ({ id: "eu", nome: padrao }) }));
vi.mock("../src/lib/i18n/index.svelte", () => ({
  i18n: { idioma: "pt-BR", t: (c: string, p?: Record<string, unknown>) => (p ? `${c} ${JSON.stringify(p)}` : c) },
}));

const { prepararEntrada, textosDoOverlay } = await import("../src/lib/video/exportarComTempos");

let log: unknown[][] = [];
const META = { tipo: "video/webm", pedacos: 1, bytes: 10, parcial: false, fixado: false, atualizadoEm: 0, inicioDoVideoMs: 250, zeroNoAudioMs: 1500 };
const fonte = { disparosMs: [800, 1100], atirador: null, percurso: "El Presidente", divisao: "Open", data: "2026-11-23T12:00:00Z" };

beforeEach(() => {
  log = [];
  Object.assign(prefs, { avatar: true, marca: true });
  banco.metaDoVideo.mockResolvedValue(META);
  banco.lerAvatar.mockImplementation(async (id: string) => (log.push(["lerAvatar", id]), { dados: new Blob(["foto"]) }));
  vi.stubGlobal("createImageBitmap", async (b: Blob) => {
    const nome = await b.text();
    log.push(["decodificar", nome]);
    return { nome, close: () => log.push(["fechar", nome]) };
  });
  vi.stubGlobal("fetch", async (url: string) => (log.push(["fetch", typeof url]), { blob: async () => new Blob(["logo"]) }));
  vi.stubGlobal("document", { documentElement: { dataset: { tema: "alto-contraste" } }, fonts: { load: async (f: string) => void log.push(["fonte", f]) } });
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: (n: string) => (n === "--texto" ? " #123456 " : "") }));
});
afterEach(() => vi.unstubAllGlobals());

describe("textos do overlay no idioma da tela", () => {
  it("rótulos, segundos, pontos, HF com 4 casas e data", () => {
    const t = textosDoOverlay();
    expect([t.marca, t.standby, t.apito, t.total, t.primeiro, t.nDisparos, t.incompleta]).toEqual(["overlay.marca", "timer.standby_grande", "overlay.apito", "timer.total", "timer.primeiro", "timer.n_disparos", "overlay.incompleta"]);
    expect([t.seg(1234), t.pontos(42), t.hf(5.5), t.data("2026-11-23T12:00:00Z")]).toMatchSnapshot();
  });
});

describe("prepararEntrada", () => {
  it("sem vídeo guardado, ou sem zero conhecido: nulo (nada decodificado)", async () => {
    banco.metaDoVideo.mockResolvedValueOnce(null);
    expect(await prepararEntrada({ id: "t1", fonte }, new AbortController().signal)).toBeNull();
    banco.metaDoVideo.mockResolvedValueOnce({ ...META, zeroNoAudioMs: undefined });
    expect(await prepararEntrada({ id: "t1", fonte }, new AbortController().signal)).toBeNull();
    expect(log).toEqual([]);
  });

  it("monta o desenho: dados do encaixe, preferências, tema, foto e logo; `soltar` fecha as duas imagens", async () => {
    const e = await prepararEntrada({ id: "t1", fonte, zeroNoAudioS: 2 }, new AbortController().signal);
    expect(e).not.toBeNull();
    const { desenho } = e!;
    expect(await e!.video.text()).toBe("v");
    expect(desenho.dados).toEqual({ zeroNoVideoS: 1.75, disparosMs: [800, 1100], pontos: null, incompleta: false, atirador: { id: "eu", nome: "atirador.padrao" }, percurso: "El Presidente", divisao: "Open", data: "2026-11-23T12:00:00Z" });
    expect(desenho.prefs).toEqual(prefs);
    expect(desenho.paleta.texto).toBe("#123456");
    expect(desenho.altoContraste).toBe(true);
    expect([(desenho.avatar as unknown as { nome: string }).nome, (desenho.logo as unknown as { nome: string }).nome]).toEqual(["foto", "logo"]);
    expect(Object.keys(desenho).sort()).toEqual(["altoContraste", "avatar", "dados", "logo", "paleta", "prefs", "textos"]);
    expect(log).toEqual([["lerAvatar", "eu"], ["decodificar", "foto"], ["fetch", "string"], ["decodificar", "logo"], ["fonte", "700 40px Sora"], ["fonte", "800 40px Sora"]]);
    e!.soltar!();
    expect(log.slice(-2)).toEqual([["fechar", "foto"], ["fechar", "logo"]]);
  });

  it("sem avatar e sem marca nas preferências: não lê foto nem logo; fora do alto contraste", async () => {
    Object.assign(prefs, { avatar: false, marca: false });
    vi.stubGlobal("document", { documentElement: { dataset: {} }, fonts: undefined });
    const e = await prepararEntrada({ id: "t1", fonte: { ...fonte, atirador: { id: "a", nome: "Ana" } } }, new AbortController().signal);
    expect([e!.desenho.avatar, e!.desenho.logo, e!.desenho.altoContraste]).toEqual([null, null, false]);
    expect(e!.desenho.dados!.zeroNoVideoS).toBe(1.25);
    expect(log).toEqual([]);
  });

  it("cancelada enquanto preparava: fecha as imagens e joga AbortError", async () => {
    const c = new AbortController();
    banco.lerAvatar.mockImplementationOnce(async () => (c.abort(), { dados: new Blob(["foto"]) }));
    const erro = await prepararEntrada({ id: "t1", fonte }, c.signal).catch((x: unknown) => x);
    expect((erro as DOMException).name).toBe("AbortError");
    expect(log.filter((x) => x[0] === "fechar")).toEqual([["fechar", "foto"], ["fechar", "logo"]]);
  });
});
