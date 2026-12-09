// As contas de TETO de fps do hardware, para o Diagnóstico da câmera: o que a WebView pode alcançar no pipeline normal (o menor entre a maior faixa do ajuste
// automático de exposição e o fps máximo do tamanho de saída) e o que ela deixa na mesa (a sessão de alta velocidade). Os dados vêm de `cameraFisica.ts`.
import type { CameraFisica, Faixa, Tamanho } from "./cameraFisica";

/** A maior ponta de cima das faixas do ajuste automático de exposição; nulo se não há faixa. */
export const fpsMaximoDoAe = (camera: CameraFisica): number | null => (camera.faixasAe.length ? Math.max(...camera.faixasAe.map((f) => f[1])) : null);

const mesmoTamanho = (a: Tamanho) => (b: Tamanho): boolean =>
  (b.largura === a.largura && b.altura === a.altura) || (b.largura === a.altura && b.altura === a.largura);

/** O fps máximo do tamanho (em pé ou deitado) nas saídas de `SurfaceTexture` ou, sem ele, nas de YUV; nulo se o tamanho não existe ou não diz. */
export function fpsMaximoDoTamanho(camera: CameraFisica, tamanho: Tamanho): number | null {
  const igual = mesmoTamanho(tamanho);
  return (camera.superficie.find(igual) ?? camera.yuv.find(igual))?.fpsMax ?? null;
}

/** O teto do pipeline normal (o que a WebView usa) no tamanho: o menor entre a maior faixa do AE e o fps máximo do tamanho. Só um conhecido, vale ele; nenhum, nulo. */
export function fpsMaximoNo(camera: CameraFisica, tamanho: Tamanho): number | null {
  const tetos = [fpsMaximoDoAe(camera), fpsMaximoDoTamanho(camera, tamanho)].filter((x): x is number => x !== null);
  return tetos.length ? Math.min(...tetos) : null;
}

/** O maior fps da sessão de alta velocidade no tamanho (que a WebView não usa); nulo se não há. */
export const fpsDeAltaVelocidadeNo = (camera: CameraFisica, tamanho: Tamanho): number | null => {
  const t = camera.altaVelocidade.find(mesmoTamanho(tamanho));
  return t?.faixas.length ? Math.max(...t.faixas.map((f) => f[1])) : null;
};

/** A câmera da `lente` que a WebView abriria: a primeira dela na lista (a de id menor costuma ser a principal); nula se não há. */
export const cameraDaLente = (cameras: readonly CameraFisica[], lente: CameraFisica["lente"]): CameraFisica | null => cameras.find((c) => c.lente === lente) ?? null;

/** As faixas do ajuste automático de exposição que chegam a `fps` (ex.: [30, 60] e [60, 60] para 60); vazia se o hardware não declara nenhuma. */
export const faixasQueChegamA = (camera: CameraFisica, fps: number): Faixa[] => camera.faixasAe.filter((f) => f[1] >= fps);
