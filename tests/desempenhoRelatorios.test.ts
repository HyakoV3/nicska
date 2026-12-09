import { describe, expect, it } from "vitest";
import { acrescentarRelatorio, arquivoDeRelatorios, energiaFracaNoInicio, fpsConfigurado, fpsRealDaFase, relatoriosDoTexto, resumoDaFase, type RelatorioDeDesempenho } from "../src/lib/video/desempenho";
import { contexto, montar, relatorioFalso } from "./desempenhoFalsos";

// Os relatórios de desempenho guardados: a lista, a robustez da leitura, relatórios antigos e novos e a energia fraca no início. Falsos em tests/desempenhoFalsos.ts.

describe("a lista guardada", () => {
  it("o novo vai ao topo, no máximo 10", () => {
    let l: RelatorioDeDesempenho[] = [];
    for (let i = 0; i < 12; i++) l = acrescentarRelatorio(l, relatorioFalso(`2026-11-24T10:${String(i).padStart(2, "0")}:00Z`));
    expect(l).toHaveLength(10);
    expect(l[0].quando).toBe("2026-11-24T10:11:00Z");
    expect(l[9].quando).toBe("2026-11-24T10:02:00Z");
  });
  it("o limite de tamanho tira os mais velhos, mas o novo sempre fica", () => {
    const um = relatorioFalso("2026-11-24T10:00:00Z");
    const tam = JSON.stringify([um]).length;
    const l = acrescentarRelatorio([relatorioFalso("a"), relatorioFalso("b"), relatorioFalso("c")], um, { maximo: 10, maxCaracteres: tam * 2 });
    expect(l.length).toBeLessThanOrEqual(2);
    expect(l[0]).toBe(um);
    expect(acrescentarRelatorio([relatorioFalso("a")], um, { maximo: 10, maxCaracteres: 10 })).toEqual([um]);
  });
  it("a leitura é tolerante a lixo", () => {
    const bom = relatorioFalso("2026-11-24T10:00:00Z");
    expect(relatoriosDoTexto(null)).toEqual([]);
    expect(relatoriosDoTexto("{não é json")).toEqual([]);
    expect(relatoriosDoTexto('{"a":1}')).toEqual([]);
    expect(relatoriosDoTexto(JSON.stringify([bom, 1, null, { versao: 1 }, { ...bom, versao: 2 }, { ...bom, fases: {} }]))).toEqual([bom]);
  });
  it("resumo da fase (p95 e quadros acima de 50 ms) e o arquivo de exportação", () => {
    const m = montar();
    m.m.iniciar(contexto());
    [0, 20, 90].forEach(m.quadro);
    const r = m.m.parar()!;
    expect(resumoDaFase(r, "standby")).toEqual({ n: 2, p95Ms: 70, acima50: 1 });
    const arq = arquivoDeRelatorios([r], { app: "v", exportadoEm: "2026-11-24T11:00:00Z" });
    expect(arq).toEqual({ formato: "nicska-desempenho/1", app: "v", exportadoEm: "2026-11-24T11:00:00Z", relatorios: [r] });
  });
});

describe("robustez dos relatórios guardados", () => {
  const base = { versao: 1, quando: "2026-11-24T10:00:00.000Z", qualidadePedida: { altura: 720, fps: 30 }, fases: { standby: { n: 3, p95Ms: 20, acima: { "50": 1 } }, correndo: { n: 5, p95Ms: 30, acima: { "50": 2 } } } };
  it("descarta relatórios com a mesma data", () => {
    const lista = relatoriosDoTexto(JSON.stringify([base, base, { ...base, quando: "2026-11-24T11:00:00.000Z" }]));
    expect(lista.map((r) => r.quando)).toEqual(["2026-11-24T10:00:00.000Z", "2026-11-24T11:00:00.000Z"]);
  });
  it("o resumo ignora valores que não são números", () => {
    const r = { ...base, fases: { ...base.fases, correndo: { n: 5, p95Ms: "lento", acima: { "50": {} } } } } as never;
    expect(resumoDaFase(r, "correndo")).toEqual({ n: 5, p95Ms: 0, acima50: 0 });
  });
});

describe("relatórios antigos e novos", () => {
  const antigo = { versao: 1, quando: "2026-11-24T10:00:00.000Z", qualidadePedida: { altura: 720, fps: 30 }, cameraReal: { largura: 1280, altura: 720, fps: 30 }, quadrosDoVideo: { descartados: 1, total: 100 }, fases: { standby: { n: 3, p95Ms: 20, acima: { "50": 1 } }, correndo: { n: 5, p95Ms: 30, acima: { "50": 2 } } } };
  it("o relatório antigo (sem os campos novos) é lido e não mostra fps real", () => {
    const [r] = relatoriosDoTexto(JSON.stringify([antigo]));
    expect(r).toBeDefined();
    expect(fpsRealDaFase(r, "correndo")).toBeNull();
    expect(fpsConfigurado(r)).toBe(30);
  });
  it("o novo mostra o fps entregue por fase; sem ele, o do <video> pela medição; lixo vira nulo", () => {
    const fase = (fps: unknown) => ({ n: 9, duracaoMs: 1000, fps, p50Ms: 0, p95Ms: 0, maxMs: 0, lentos: 0, limiarMs: 66.7 });
    const novo = { ...antigo, quadrosDoVideo: { descartados: 0, total: 60, fpsReal: 6.1, fpsPedido: 30 }, cameraEntregue: { fpsPedido: 30, standby: fase(29.8), correndo: fase(null) } };
    const [r] = relatoriosDoTexto(JSON.stringify([novo]));
    expect(fpsRealDaFase(r, "standby")).toBe(29.8);
    expect(fpsRealDaFase(r, "correndo")).toBe(6.1);
    const lixo = { ...novo, cameraEntregue: "x", quadrosDoVideo: { fpsReal: "alto" }, cameraReal: { fps: "x" } } as never;
    expect(fpsRealDaFase(lixo, "standby")).toBeNull();
    expect(fpsConfigurado(lixo)).toBeNull();
  });
  it("prévia sem imagem: o fps da fase \"correndo\" não vale (nem o do <video>); o standby segue", () => {
    const fase = (fps: unknown) => ({ n: 9, duracaoMs: 1000, fps, p50Ms: 0, p95Ms: 0, maxMs: 0, lentos: 0, limiarMs: 66.7 });
    const sem = { ...antigo, previaSemImagem: true, quadrosDoVideo: { descartados: 0, total: 60, fpsReal: 6.1, fpsPedido: 30 }, cameraEntregue: { fpsPedido: 30, standby: fase(29.8), correndo: fase(0.4) } };
    const [r] = relatoriosDoTexto(JSON.stringify([sem]));
    expect(r.previaSemImagem).toBe(true);
    expect(fpsRealDaFase(r, "correndo")).toBeNull();
    expect(fpsRealDaFase(r, "standby")).toBe(29.8);
  });
  it("memória: amostra no início, ao começar a correr (uma vez só) e no fim; sem a função, nulo", () => {
    const MB = 2 ** 20;
    const livres = [1000, 800, 900];
    let n = 0;
    const { m } = montar({ memoria: () => ({ totalBytes: 4 * 2 ** 30, livreBytes: livres[n++] * MB, limiarBytes: null, pouca: false, baixaRam: false }) });
    m.iniciar(contexto());
    m.marcarFase("correndo");
    m.marcarFase("correndo"); // o efeito da tela cheia repete: não amostra de novo
    const r = m.parar()!;
    expect(n).toBe(3);
    expect(r.memoria).toEqual({ ramFaixaGb: 4, livreMinMb: 800, quedaLivreMb: 200, pouca: false, baixaRam: false, amostras: 3 });
    const b = montar();
    b.m.iniciar(contexto());
    expect(b.m.parar()!.memoria).toBeNull();
  });
  it("registra os bloqueios de toque no relatório; sem eles no contexto, o campo não existe (relatórios antigos)", () => {
    const a = montar();
    a.m.iniciar({ ...contexto(), bloqueiosDeToque: false });
    const r = a.m.parar()!;
    expect(r.bloqueiosDeToque).toBe(false);
    expect(r.versao).toBe(1);
    const b = montar();
    b.m.iniciar(contexto());
    expect(b.m.parar()!.bloqueiosDeToque).toBeUndefined();
    const [lido] = relatoriosDoTexto(JSON.stringify([r]));
    expect(lido.bloqueiosDeToque).toBe(false);
  });
  it("registra a latência de áudio da escuta (A12); sem ela no contexto, o campo não existe (relatórios antigos)", () => {
    const a = montar();
    a.m.iniciar({ ...contexto(), latenciaDaEscuta: "balanced" });
    const r = a.m.parar()!;
    expect(r.latenciaDaEscuta).toBe("balanced");
    expect(r.versao).toBe(1);
    const b = montar();
    b.m.iniciar(contexto());
    expect(b.m.parar()!.latenciaDaEscuta).toBeUndefined();
    const [lido] = relatoriosDoTexto(JSON.stringify([r]));
    expect(lido.latenciaDaEscuta).toBe("balanced");
  });
  it("registra a prévia sem imagem no relatório", () => {
    const a = montar();
    a.m.iniciar({ ...contexto(), previaSemImagem: true });
    expect(a.m.parar()!.previaSemImagem).toBe(true);
  });
});

describe("energia fraca no início (bateria baixa fora da tomada ou economia)", () => {
  const base = { versao: 1, quando: "2026-12-08T10:00:00.000Z", qualidadePedida: { altura: 720, fps: 30 }, fases: { standby: { n: 1 }, correndo: { n: 1 } } };
  const ler = (extra: object) => relatoriosDoTexto(JSON.stringify([{ ...base, ...extra }]))[0];
  const en = (economia: unknown) => ({ inicio: { economia, termico: null }, fim: { economia: null, termico: null } });
  it("bateria em 15% ou menos e fora da tomada marca; carregando não; 16% não", () => {
    expect(energiaFracaNoInicio(ler({ bateria: { inicio: { nivel: 0.15, carregando: false }, fim: null } }))).toBe(true);
    expect(energiaFracaNoInicio(ler({ bateria: { inicio: { nivel: 0.08, carregando: true }, fim: null } }))).toBe(false);
    expect(energiaFracaNoInicio(ler({ bateria: { inicio: { nivel: 0.16, carregando: false }, fim: null } }))).toBe(false);
  });
  it("economia ligada no início marca, mesmo com bateria cheia ou sem bateria", () => {
    expect(energiaFracaNoInicio(ler({ bateria: { inicio: { nivel: 0.9, carregando: false }, fim: null }, energia: en(true) }))).toBe(true);
    expect(energiaFracaNoInicio(ler({ energia: en(true) }))).toBe(true);
    expect(energiaFracaNoInicio(ler({ energia: en(false) }))).toBe(false);
  });
  it("só o FIM baixo não conta (é o início que se cruza)", () => {
    expect(energiaFracaNoInicio(ler({ bateria: { inicio: { nivel: 0.5, carregando: false }, fim: { nivel: 0.1, carregando: false } } }))).toBe(false);
  });
  it("sem dado (relatório antigo, aparelho que não diz) ou lixo: nulo", () => {
    expect(energiaFracaNoInicio(ler({}))).toBeNull();
    expect(energiaFracaNoInicio(ler({ bateria: { inicio: null, fim: null }, energia: en(null) }))).toBeNull();
    expect(energiaFracaNoInicio(ler({ bateria: { inicio: { nivel: "baixo", carregando: false } }, energia: "x" }))).toBeNull();
  });
});
