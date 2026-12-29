import { afterEach, describe, expect, it, vi } from "vitest";
import { abrirPelaPonte, linksDoSite } from "../src/lib/site";

describe("links do site", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("apontam para as páginas do idioma", () => {
    expect(linksDoSite("pt").politica).toBe("https://nicska.app/privacidade/");
    expect(linksDoSite("en")).toEqual({ site: "https://nicska.app/en/", politica: "https://nicska.app/en/privacy/", contato: "mailto:contato@nicska.app" });
    expect(linksDoSite("es").politica).toBe("https://nicska.app/es/privacidad/");
  });
  it("usa a ponte quando há, e deixa o link seguir quando não há", () => {
    expect(abrirPelaPonte("https://nicska.app/")).toBe(false);
    const abrir = vi.fn(() => true);
    vi.stubGlobal("NkSite", { abrir });
    expect(abrirPelaPonte("https://nicska.app/")).toBe(true);
    expect(abrir).toHaveBeenCalledWith("https://nicska.app/");
  });
});
