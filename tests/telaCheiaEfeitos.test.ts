import { afterEach, describe, expect, it, vi } from "vitest";
import type { ContextoDoRelatorio, RelatorioDeDesempenho } from "../src/lib/video/desempenhoTipos";
import { DICA_MS, aoFecharMedicao, comecarMedicao, criarDica, liberarToques, soltarJuntos } from "../src/lib/video/telaCheiaEfeitos";

// Os efeitos da tela cheia do modo vídeo fora do componente (TelaCheia.svelte): soltar o que foi preso, liberar os toques, a dica que some sozinha e o
// ciclo do medidor de desempenho, que nunca deixa uma falha sair.

afterEach(() => vi.useRealTimers());

describe("soltarJuntos e liberarToques", () => {
  it("solta todos, na ordem", () => {
    const ordem: string[] = [];
    soltarJuntos({ soltar: () => ordem.push("tela") }, { soltar: () => ordem.push("barras") })();
    expect(ordem).toEqual(["tela", "barras"]);
  });
  it("marca o <html> e tira a marca ao desfazer", () => {
    const raiz = { dataset: {} as Record<string, string> } as unknown as HTMLElement;
    const desfazer = liberarToques(raiz);
    expect(raiz.dataset.semBloqueiosDeToque).toBe("");
    desfazer();
    expect("semBloqueiosDeToque" in raiz.dataset).toBe(false);
  });
});

describe("criarDica", () => {
  it("fica à vista por DICA_MS; mostrar de novo recomeça o prazo; soltar cancela o prazo", () => {
    vi.useFakeTimers();
    const vistos: boolean[] = [];
    const dica = criarDica((v) => vistos.push(v));
    dica.mostrar();
    vi.advanceTimersByTime(DICA_MS - 1);
    dica.mostrar();
    vi.advanceTimersByTime(DICA_MS - 1);
    expect(vistos).toEqual([true, true]);
    vi.advanceTimersByTime(1);
    expect(vistos).toEqual([true, true, false]);
    dica.mostrar();
    dica.soltar();
    vi.advanceTimersByTime(DICA_MS * 2);
    expect(vistos).toEqual([true, true, false, true]);
  });
});

describe("medição", () => {
  const contexto = { app: "teste" } as unknown as ContextoDoRelatorio;
  const relatorio = { versao: 1 } as unknown as RelatorioDeDesempenho;

  it("começa com o contexto lido na hora e engole a falha do medidor (ou do contexto)", () => {
    const iniciar = vi.fn();
    comecarMedicao({ iniciar }, () => contexto);
    expect(iniciar).toHaveBeenCalledWith(contexto);
    expect(() => comecarMedicao({ iniciar: () => { throw new Error("x"); } }, () => contexto)).not.toThrow();
    expect(() => comecarMedicao({ iniciar }, () => { throw new Error("y"); })).not.toThrow();
  });
  it("ao fechar, solta os pedaços antes de parar e guarda o relatório que saiu", () => {
    const ordem: string[] = [];
    const guardar = vi.fn(() => ordem.push("guardar"));
    aoFecharMedicao({ parar: () => (ordem.push("parar"), relatorio) }, { soltarPedacos: () => ordem.push("pedacos"), guardar })();
    expect(ordem).toEqual(["pedacos", "parar", "guardar"]);
    expect(guardar).toHaveBeenCalledWith(relatorio);
  });
  it("sem relatório não guarda; sem gravador segue; falha ao parar ou guardar não sai daqui", () => {
    const guardar = vi.fn();
    aoFecharMedicao({ parar: () => null }, { guardar })();
    expect(guardar).not.toHaveBeenCalled();
    expect(() => aoFecharMedicao({ parar: () => { throw new Error("x"); } }, { guardar })()).not.toThrow();
    expect(() => aoFecharMedicao({ parar: () => relatorio }, { guardar: () => { throw new Error("y"); } })()).not.toThrow();
  });
});
