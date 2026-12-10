import { describe, expect, it } from "vitest";
import type { CameraFisica } from "../src/lib/video/cameraFisica";
import type { ResultadoDoTeste } from "../src/lib/video/cameraTeste";
import { resumoDoDiagnostico } from "../src/lib/video/cameraResumo";

const quadros = (fps: number | null) => ({ n: 60, duracaoMs: 1000, fps, p50Ms: 16.67, p95Ms: 17, maxMs: 20, lentos: 0, limiarMs: 33 });
const resultado = (o: Partial<ResultadoDoTeste> = {}): ResultadoDoTeste => ({
  pedido: { altura: 720, fps: 60, estrategia: "ideal", gravador: false },
  nome: "720p60 · ideal",
  ok: true,
  abrirMs: 120,
  configurado: { largura: 1280, altura: 720, fps: 60 },
  capacidadeFpsMax: 60,
  video: quadros(60),
  trilha: quadros(60),
  arquivo: null,
  luminancia: 0.5,
  gravacao: null,
  ...o,
});
const hardware = (o: Partial<CameraFisica> = {}): CameraFisica => ({
  id: "0",
  lente: "traseira",
  nivel: "nivel3",
  faixasAe: [[30, 60]],
  superficie: [{ largura: 1280, altura: 720, fpsMax: 60 }],
  yuv: [],
  altaVelocidade: [],
  ...o,
});
const resumo = (o: { hardware?: CameraFisica[] | null; resultados?: ResultadoDoTeste[] } = {}) =>
  resumoDoDiagnostico({ hardware: o.hardware === undefined ? [hardware()] : o.hardware, camera: "traseira", resultados: o.resultados ?? [resultado()] });

describe("resumoDoDiagnostico", () => {
  it("sem a ponte, não separa hardware de WebView", () => {
    expect(resumo({ hardware: null }).conclusao).toContain("ponte NkCamera");
    expect(resumo({ hardware: null }).linhas[0]).toContain("sem a ponte");
  });
  it("hardware limitado a 30 em 720p: a WebView não tem como entregar 60", () => {
    const hw = hardware({ faixasAe: [[15, 30]], superficie: [{ largura: 1280, altura: 720, fpsMax: 30 }] });
    expect(resumo({ hardware: [hw], resultados: [resultado({ video: quadros(30), trilha: quadros(30) })] }).conclusao).toContain("no máximo 30 fps");
  });
  it("faixa a 60 e <video> a 30: o gargalo é a apresentação da WebView", () => {
    expect(resumo({ resultados: [resultado({ video: quadros(30), trilha: quadros(60) })] }).conclusao).toContain("apresentação da WebView");
  });
  it("faixa e <video> a 30 com hardware declarando 60: o gargalo é o pipeline da WebView", () => {
    expect(resumo({ resultados: [resultado({ video: quadros(30), trilha: quadros(30) })] }).conclusao).toContain("pipeline da WebView");
  });
  it("vídeo a 60 e arquivo a 30: o limite é do gravador/codificador", () => {
    const comGravacao = resultado({ pedido: { altura: 720, fps: 60, estrategia: "ideal", gravador: true }, video: quadros(60), arquivo: quadros(30), gravacao: { tipo: "video/webm", bytes: 1234 } });
    expect(resumo({ resultados: [resultado({ video: quadros(60) }), comGravacao] }).conclusao).toContain("gravador/codificador");
  });
  it("cena escura manda repetir com luz antes de concluir", () => {
    expect(resumo({ resultados: [resultado({ video: quadros(30), trilha: quadros(30), luminancia: 0.05 })] }).conclusao).toContain("escura");
  });
  it("quando entrega 60, diz que nesta rodada foi bem", () => {
    expect(resumo().conclusao).toContain("entregou 60");
  });
  it("todos os pedidos recusados: aponta a tabela de erros", () => {
    const falha = resultado({ ok: false, erro: "NotAllowedError: negado", video: null, trilha: null, luminancia: null });
    expect(resumo({ resultados: [falha] }).conclusao).toContain("Todos os pedidos falharam");
  });
  it("R16: no navegador (sem ponte), todos os pedidos recusados vence o 'rode no APK'", () => {
    const falha = resultado({ ok: false, erro: "NotAllowedError: negado", video: null, trilha: null, luminancia: null });
    const { conclusao } = resumo({ hardware: null, resultados: [falha] });
    expect(conclusao).toContain("Todos os pedidos falharam");
    expect(conclusao).not.toContain("ponte NkCamera");
  });
  it("as linhas trazem o hardware, o 720p60, o arquivo, a luz e os recusados", () => {
    const hw = hardware({ superficie: [{ largura: 1280, altura: 720, fpsMax: 60 }, { largura: 1920, altura: 1080, fpsMax: 30 }], altaVelocidade: [{ largura: 1280, altura: 720, faixas: [[120, 120]] }] });
    const comGravacao = resultado({ pedido: { altura: 720, fps: 60, estrategia: "ideal", gravador: true }, arquivo: quadros(30), gravacao: { tipo: "video/webm", bytes: 1 } });
    const falha = resultado({ ok: false, erro: "OverconstrainedError: x", luminancia: null });
    const linhas = resumo({ hardware: [hw], resultados: [resultado(), comGravacao, falha] }).linhas;
    expect(linhas).toHaveLength(6);
    expect(linhas[0]).toContain("720p até 60 fps");
    expect(linhas[0]).toContain("alta velocidade até 120 fps");
    expect(linhas[1]).toContain("1080p até 30 fps");
    expect(linhas[2]).toContain("o <video> apresentou até 60 fps");
    expect(linhas[3]).toContain("Vídeo gravado: até 30 fps");
    expect(linhas[4]).toContain("Luz média da cena: 0.50");
    expect(linhas[5]).toContain("Pedidos recusados: 1 de 3");
  });
});
