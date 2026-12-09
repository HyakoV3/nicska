import { afterEach, describe, expect, it, vi } from "vitest";
import { compartilharVideoDeTeste, nomeComExtensao } from "../src/lib/spike/compartilhar";

afterEach(() => {
  delete (globalThis as Record<string, unknown>).NkCompartilhar;
  vi.restoreAllMocks();
});

describe("compartilharVideoDeTeste (spike)", () => {
  it("entrega o vídeo à ponte como está: MIME de vídeo, extensão certa e nenhum remux para Ogg", async () => {
    const partes: string[] = [];
    const p = { comecar: vi.fn(() => true), parte: vi.fn((b: string) => (partes.push(b), true)), enviar: vi.fn(() => true), cancelar: vi.fn() };
    (globalThis as Record<string, unknown>).NkCompartilhar = p;
    const blob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: "video/webm;codecs=vp9,opus" });
    const r = await compartilharVideoDeTeste(blob, { nome: "teste.ogg" });
    expect(p.comecar).toHaveBeenCalledWith("teste.webm", "video/webm");
    expect(partes.join("")).toBe(btoa(String.fromCharCode(1, 2, 3, 4)));
    expect(r).toMatchObject({ caminho: "ponte", resultado: "ok", mime: "video/webm", nome: "teste.webm", bytes: 4 });
  });
  it("mp4 e json ganham a extensão do tipo", async () => {
    expect(nomeComExtensao("a", "video/mp4")).toBe("a.mp4");
    expect(nomeComExtensao("a.mp4", "video/mp4")).toBe("a.mp4");
    expect(nomeComExtensao("r.txt", "application/json")).toBe("r.json");
  });
  it("sem ponte nem Web Share, diz que está indisponível", async () => {
    vi.stubGlobal("navigator", {});
    const r = await compartilharVideoDeTeste(new Blob(["x"], { type: "video/mp4" }), { nome: "v" });
    expect(r.resultado).toBe("indisponivel");
    vi.unstubAllGlobals();
  });
  it("pela Web Share: entrega o arquivo com o título; fechar a folha é cancelado e outra falha é erro", async () => {
    const share = vi.fn(async (_d: ShareData) => {});
    vi.stubGlobal("navigator", { canShare: () => true, share });
    const blob = new Blob(["x"], { type: "video/mp4" });
    expect(await compartilharVideoDeTeste(blob, { nome: "v", titulo: "T" })).toEqual({ mime: "video/mp4", nome: "v.mp4", bytes: 1, caminho: "navegador", resultado: "ok" });
    const dados = share.mock.calls[0][0];
    expect(dados.title).toBe("T");
    expect(dados.files?.map((f) => [f.name, f.type])).toEqual([["v.mp4", "video/mp4"]]);
    share.mockRejectedValueOnce(new DOMException("fechou", "AbortError"));
    expect((await compartilharVideoDeTeste(blob, { nome: "v" })).resultado).toBe("cancelado");
    share.mockRejectedValueOnce(new Error("quebrou"));
    expect((await compartilharVideoDeTeste(blob, { nome: "v" })).resultado).toBe("erro");
    expect(share.mock.calls[1][0].title).toBe("Nicska spike");
    vi.unstubAllGlobals();
  });
  it("a ponte quebrando no meio vira erro com o detalhe", async () => {
    (globalThis as Record<string, unknown>).NkCompartilhar = {
      comecar: () => {
        throw new TypeError("sem ponte");
      },
      parte: () => true,
      enviar: () => true,
      cancelar: () => {},
    };
    expect(await compartilharVideoDeTeste(new Blob(["x"], { type: "video/mp4" }), { nome: "v" })).toEqual({
      mime: "video/mp4",
      nome: "v.mp4",
      bytes: 1,
      caminho: "ponte",
      resultado: "erro",
      detalhe: "TypeError: sem ponte",
    });
  });
  it("a ponte recusando vira erro", async () => {
    (globalThis as Record<string, unknown>).NkCompartilhar = { comecar: () => false, parte: () => true, enviar: () => true, cancelar: () => {} };
    expect((await compartilharVideoDeTeste(new Blob(["x"], { type: "video/mp4" }), { nome: "v" })).resultado).toBe("erro");
  });
});
