import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Energia, EstadoDeBateria } from "../src/lib/energia";
import type { AvisoDaEnergia, PlanoDeAdaptacao } from "../src/lib/video/adaptacao";
import { DURACAO_DO_AVISO_MS, INTERVALO_DO_TERMICO_MS, PRAZO_DA_BATERIA_MS, abrirAdaptacao, qualidadeDaSessao, type DepsDaAdaptacao } from "../src/lib/video/adaptacaoDaTela";
import type { Qualidade } from "../src/lib/video/formato";

const QUATRO_K: Qualidade = { altura: 2160, fps: 30 };

function montar(o: { bateria?: EstadoDeBateria | null; demora?: boolean; falha?: boolean; energia?: Energia; adaptar?: boolean; qualidade?: Qualidade } = {}) {
  let energia: Energia = o.energia ?? { economia: false, termico: 0 };
  let enquadrando = true;
  const planos: PlanoDeAdaptacao[] = [];
  const avisos: (AvisoDaEnergia | null)[] = [];
  const d: DepsDaAdaptacao = {
    bateria: () => (o.falha ? Promise.reject(new Error("x")) : o.demora ? new Promise(() => {}) : Promise.resolve(o.bateria === undefined ? null : () => o.bateria ?? null)),
    energia: () => energia,
  };
  const fechar = abrirAdaptacao({ adaptar: o.adaptar ?? true, qualidade: o.qualidade ?? QUATRO_K }, { aoDecidir: (p) => planos.push(p), aoAvisar: (a) => avisos.push(a), enquadrando: () => enquadrando, deps: d });
  return {
    planos,
    avisos,
    fechar,
    mudarEnergia: (e: Energia) => void (energia = e),
    sairDoEnquadrar: () => void (enquadrando = false),
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("abrirAdaptacao", () => {
  it("bateria baixa: decide adaptar, avisa por 6 s e o gravador pede a qualidade com o teto; ao fechar, volta à escolhida", async () => {
    const a = montar({ bateria: { nivel: 0.1, carregando: false } });
    await vi.advanceTimersByTimeAsync(0);
    expect(a.planos).toEqual([{ motivos: ["bateria"], leve: true, previaSemImagem: true, qualidade: { altura: 1080, fps: 30 } }]);
    expect(a.avisos).toEqual([{ adaptada: true, motivo: "bateria" }]);
    expect(qualidadeDaSessao(QUATRO_K)).toEqual({ altura: 1080, fps: 30 });
    await vi.advanceTimersByTimeAsync(DURACAO_DO_AVISO_MS);
    expect(a.avisos.at(-1)).toBeNull();
    a.fechar();
    expect(qualidadeDaSessao(QUATRO_K)).toEqual(QUATRO_K);
  });
  it("energia boa: decide sem adaptar e não avisa", async () => {
    const a = montar({ bateria: { nivel: 0.8, carregando: false } });
    await vi.advanceTimersByTimeAsync(0);
    expect(a.planos).toEqual([{ motivos: [], leve: false, previaSemImagem: false, qualidade: QUATRO_K }]);
    expect(a.avisos).toEqual([]);
    a.fechar();
  });
  it("chave desligada e economia ligada: não adapta, mas o aviso antigo aparece", async () => {
    const a = montar({ adaptar: false, energia: { economia: true, termico: 0 } });
    await vi.advanceTimersByTimeAsync(0);
    expect(a.planos[0].motivos).toEqual([]);
    expect(a.avisos).toEqual([{ adaptada: false }]);
    a.fechar();
  });
  it("a bateria que não responde não prende a câmera: passado o prazo, decide sem ela", async () => {
    const a = montar({ demora: true, energia: { economia: null, termico: 3 } });
    await vi.advanceTimersByTimeAsync(PRAZO_DA_BATERIA_MS - 1);
    expect(a.planos).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(a.planos.map((p) => p.motivos)).toEqual([["termico"]]);
    a.fechar();
  });
  it("a bateria que falha vale nulo", async () => {
    const a = montar({ falha: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(a.planos.map((p) => p.motivos)).toEqual([[]]);
    a.fechar();
  });
  it("o térmico sobe no enquadrar: reavalia uma vez, adapta e avisa", async () => {
    const a = montar({ bateria: { nivel: 0.8, carregando: true } });
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(INTERVALO_DO_TERMICO_MS);
    expect(a.planos).toHaveLength(1);
    a.mudarEnergia({ economia: false, termico: 2 });
    await vi.advanceTimersByTimeAsync(INTERVALO_DO_TERMICO_MS);
    expect(a.planos.map((p) => p.motivos)).toEqual([[], ["termico"]]);
    expect(a.planos[1].qualidade).toEqual({ altura: 1080, fps: 30 });
    expect(a.avisos).toEqual([{ adaptada: true, motivo: "termico" }]);
    expect(qualidadeDaSessao(QUATRO_K)).toEqual({ altura: 1080, fps: 30 });
    // Já adaptada: o térmico baixando ou subindo mais não muda nada.
    a.mudarEnergia({ economia: true, termico: 0 });
    await vi.advanceTimersByTimeAsync(INTERVALO_DO_TERMICO_MS * 3);
    expect(a.planos).toHaveLength(2);
    a.fechar();
  });
  it("depois do Começar (fora do enquadrar) o térmico não muda mais a gravação", async () => {
    const a = montar({ bateria: null });
    await vi.advanceTimersByTimeAsync(0);
    a.sairDoEnquadrar();
    a.mudarEnergia({ economia: false, termico: 5 });
    await vi.advanceTimersByTimeAsync(INTERVALO_DO_TERMICO_MS * 5);
    expect(a.planos).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
    a.fechar();
  });
  it("uma falha inesperada na leitura decide sem adaptar (a câmera só abre com um plano)", async () => {
    const planos: PlanoDeAdaptacao[] = [];
    const deps: DepsDaAdaptacao = { bateria: async () => null, energia: () => { throw new Error("ponte quebrada"); } };
    const fechar = abrirAdaptacao({ adaptar: true, qualidade: QUATRO_K }, { aoDecidir: (p) => planos.push(p), aoAvisar: () => {}, enquadrando: () => true, deps });
    await vi.advanceTimersByTimeAsync(0);
    expect(planos).toEqual([{ motivos: [], leve: false, previaSemImagem: false, qualidade: QUATRO_K }]);
    expect(qualidadeDaSessao(QUATRO_K)).toEqual(QUATRO_K);
    fechar();
  });
  it("fechada antes de decidir: não decide, não avisa e não deixa relógio", async () => {
    const a = montar({ demora: true });
    a.fechar();
    await vi.advanceTimersByTimeAsync(PRAZO_DA_BATERIA_MS * 2);
    expect(a.planos).toEqual([]);
    expect(a.avisos).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
    expect(qualidadeDaSessao(QUATRO_K)).toEqual(QUATRO_K);
  });
  it("fechada com o aviso na tela: solta o relógio dele e o da reavaliação", async () => {
    const a = montar({ bateria: { nivel: 0.1, carregando: false } });
    await vi.advanceTimersByTimeAsync(0);
    a.fechar();
    expect(vi.getTimerCount()).toBe(0);
  });
});
