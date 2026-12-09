import { describe, expect, it } from "vitest";
import { aparelhoDoUserAgent, linhaDaTabela, relatoriosDoTexto } from "../src/lib/video/desempenho";
import { laboratorioPadrao, overlayPadrao } from "../src/lib/preferencias";
import { contexto, montar } from "./desempenhoFalsos";

// O relatório de desempenho para fora: a linha da tabela de resultados (Copiar resumo) e a caracterização do JSON. Falsos em tests/desempenhoFalsos.ts.

describe("linha da tabela de resultados (Copiar resumo)", () => {
  const UA = "Mozilla/5.0 (Linux; Android 14; motorola edge 30 pro Build/U1SD34.1; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36";
  it("tira modelo, Android e WebView do userAgent; o reduzido ou vazio vira \"?\"", () => {
    expect(aparelhoDoUserAgent(UA)).toEqual({ modelo: "motorola edge 30 pro", android: "14", webview: "131.0.6778.135" });
    expect(aparelhoDoUserAgent("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36")).toEqual({ modelo: "?", android: "10", webview: "131.0.0.0" });
    expect(aparelhoDoUserAgent("")).toEqual({ modelo: "?", android: "?", webview: "?" });
  });
  it("monta as 9 colunas da seção 5 de docs/medicoes-desempenho.md", () => {
    const fase = (fps: number) => ({ n: 9, duracaoMs: 1000, fps, p50Ms: 0, p95Ms: 0, maxMs: 0, lentos: 0, limiarMs: 66.7 });
    const r = relatoriosDoTexto(JSON.stringify([{
      versao: 1, quando: "2026-12-08T21:49:12.345Z", app: "0.1.7 (abc1234)", ambiente: { userAgent: UA, memoriaGb: 8 }, qualidadePedida: { altura: 720, fps: 30 },
      fases: { standby: { n: 3, p95Ms: 20 }, correndo: { n: 5, p95Ms: 41.25 } },
      quadrosDoVideo: { descartados: 2, total: 1800 }, cameraEntregue: { fpsPedido: 30, standby: fase(29.9), correndo: fase(23.4) },
      bateria: { inicio: { nivel: 0.12, carregando: false }, fim: { nivel: 0.8, carregando: true } },
      energia: { inicio: { economia: true, termico: 1 }, fim: { economia: null, termico: null } },
      memoria: { ramFaixaGb: 8, livreMinMb: 900, quedaLivreMb: 100, pouca: false, baixaRam: false, amostras: 3 },
    }]))[0];
    expect(linhaDaTabela(r, { cenario: "720p30 · 10 Hz · modo leve", observacoes: "bateria baixa ou economia no início" })).toBe(
      "| 2026-12-08 21:49 UTC | motorola edge 30 pro (Android 14) / 8 GB / WebView 131.0.6778.135 | 0.1.7 (abc1234) | 720p30 · 10 Hz · modo leve | 12%, eco 1, T1 → 80%+, eco ?, T? | 23.4 | 41.3 ms | 2/1800 | 2026-12-08T21:49:12.345Z; bateria baixa ou economia no início |",
    );
  });
  it("relatório antigo: o que falta vira \"?\"; barras verticais e quebras no texto não quebram a tabela", () => {
    const r = relatoriosDoTexto(JSON.stringify([{ versao: 1, quando: "2026-11-24T10:00:00.000Z", qualidadePedida: { altura: 1080, fps: 30 }, fases: { standby: { n: 1 }, correndo: { n: 1 } } }]))[0];
    expect(linhaDaTabela(r, { cenario: "a\\b|c", observacoes: "linha\nnova" })).toBe("| 2026-11-24 10:00 UTC | ? (Android ?) / ? / WebView ? | ? | a\\\\b\\|c | ?, eco ?, T? → ?, eco ?, T? | ? | 0.0 ms | ? | 2026-11-24T10:00:00.000Z; linha nova |");
  });
  it("prévia sem imagem: o fps entregue da corrida fica \"?\" (medir o arquivo com ffprobe)", () => {
    const fase = (fps: number) => ({ n: 9, duracaoMs: 1000, fps, p50Ms: 0, p95Ms: 0, maxMs: 0, lentos: 0, limiarMs: 66.7 });
    const r = relatoriosDoTexto(JSON.stringify([{ versao: 1, quando: "2026-12-08T10:00:00.000Z", previaSemImagem: true, qualidadePedida: { altura: 720, fps: 30 }, fases: { standby: { n: 1 }, correndo: { n: 1 } }, cameraEntregue: { fpsPedido: 30, standby: fase(30), correndo: fase(0.5) } }]))[0];
    expect(linhaDaTabela(r, { cenario: "", observacoes: "" }).split(" | ")[5]).toBe("?");
  });
});

describe("o relatório JSON (caracterização: forma e ordem das chaves)", () => {
  it("com todas as dependências, o JSON sai idêntico, com versao 1", async () => {
    const MB = 2 ** 20;
    const livres = [1000, 900, 950];
    let n = 0;
    let longa: (d: number) => void = () => {};
    let entregue: (ms: number, mt: number | null) => void = () => {};
    const q = [{ descartados: 1, total: 10 }, { descartados: 4, total: 70 }];
    const bat = { nivel: 0.5, carregando: true };
    const { m, quadro, avancar } = montar({
      observarTarefasLongas: (f) => ((longa = f), () => {}),
      qualidadeDoVideo: () => q.shift() ?? null,
      cameraReal: () => ({ largura: 1280, altura: 720, fps: 30 }),
      observarQuadrosEntregues: (f) => ((entregue = f), () => {}),
      bateria: async () => () => ({ ...bat }),
      energia: () => ({ economia: false, termico: 0 }),
      memoria: () => ({ totalBytes: 6 * 2 ** 30, livreBytes: livres[n++] * MB, limiarBytes: null, pouca: false, baixaRam: false }),
    });
    m.iniciar({ ...contexto(), qualidadePedida: { altura: 720, fps: 30 }, modoLeve: false, bloqueiosDeToque: true });
    await Promise.resolve();
    await Promise.resolve();
    [0, 16, 50].forEach(quadro);
    entregue(0, null);
    entregue(40, null);
    longa(70);
    m.registrarPedaco(0);
    avancar(1000);
    m.marcarFase("correndo");
    [70, 90].forEach(quadro);
    entregue(1033, 1.0);
    entregue(1066, 1.04);
    m.registrarPedaco(1600);
    avancar(1000);
    bat.nivel = 0.49;
    const r = m.parar()!;
    expect(JSON.stringify(r)).toBe(
      JSON.stringify({
        versao: 1,
        quando: "2026-11-24T10:00:00.000Z",
        duracaoMs: 2000,
        app: "0.1.4 (teste)",
        ambiente: { userAgent: "UA", devicePixelRatio: 2.5, tela: { largura: 1080, altura: 2400 }, nucleos: 8, memoriaGb: 4 },
        qualidadePedida: { altura: 720, fps: 30 },
        cameraPedida: "traseira",
        overlay: overlayPadrao(),
        laboratorio: laboratorioPadrao(),
        modoLeve: false,
        bloqueiosDeToque: true,
        cameraReal: { largura: 1280, altura: 720, fps: 30 },
        fases: {
          standby: { n: 2, mediaMs: 25, p50Ms: 16, p95Ms: 34, p99Ms: 34, maxMs: 34, acima: { "33": 1, "50": 0, "100": 0 } },
          correndo: { n: 2, mediaMs: 20, p50Ms: 20, p95Ms: 20, p99Ms: 20, maxMs: 20, acima: { "33": 0, "50": 0, "100": 0 } },
        },
        tarefasLongas: { suportado: true, n: 1, somaMs: 70, maxMs: 70 },
        quadrosDoVideo: { descartados: 3, total: 60, fpsReal: 30, fpsPedido: 30 },
        cameraEntregue: {
          fpsPedido: 30,
          standby: { n: 2, duracaoMs: 1000, fps: 2, p50Ms: 40, p95Ms: 40, maxMs: 40, lentos: 0, limiarMs: 66.7 },
          correndo: { n: 2, duracaoMs: 1000, fps: 2, p50Ms: 40, p95Ms: 993, maxMs: 993, lentos: 1, limiarMs: 66.7 },
          trocasDoVideo: 0,
        },
        bateria: { inicio: { nivel: 0.5, carregando: true }, fim: { nivel: 0.49, carregando: true } },
        energia: { inicio: { economia: false, termico: 0 }, fim: { economia: false, termico: 0 } },
        memoria: { ramFaixaGb: 6, livreMinMb: 900, quedaLivreMb: 100, pouca: false, baixaRam: false, amostras: 3 },
        pedacosDeVideo: { n: 1, mediaMs: 1600, p50Ms: 1600, p95Ms: 1600, p99Ms: 1600, maxMs: 1600, acima: { "1500": 1, "2000": 0 }, nPedacos: 2 },
      }),
    );
  });
  it("um getBattery que chega depois do fim não mexe na medição seguinte", async () => {
    let soltar: (l: () => { nivel: number; carregando: boolean }) => void = () => {};
    let chamadas = 0;
    const { m } = montar({ bateria: () => (chamadas++ === 0 ? new Promise((r) => (soltar = r)) : Promise.resolve(null)) });
    m.iniciar(contexto());
    m.parar();
    m.iniciar(contexto());
    soltar(() => ({ nivel: 0.9, carregando: false }));
    await Promise.resolve();
    await Promise.resolve();
    expect(m.parar()!.bateria).toEqual({ inicio: null, fim: null });
  });
  it("uma leitura de memória ou de energia que lança não derruba o relatório", () => {
    const { m } = montar({
      memoria: () => {
        throw new Error("x");
      },
      energia: () => {
        throw new Error("y");
      },
    });
    m.iniciar(contexto());
    m.marcarFase("correndo");
    const r = m.parar()!;
    expect(r.memoria).toBeNull();
    expect(r.energia).toEqual({ inicio: { economia: null, termico: null }, fim: { economia: null, termico: null } });
  });
});
