// As contas de TETO de fps do hardware, para o Diagnóstico da câmera: o que a WebView pode alcançar no pipeline normal (o menor entre a maior faixa do ajuste
// automático de exposição e o fps máximo do tamanho de saída) e o que ela deixa na mesa (a sessão de alta velocidade). Os dados vêm de `cameraFisica.ts`.
import type { CameraFisica, Faixa, Tamanho } from "./cameraFisica";

/** A maior ponta de cima das faixas do ajuste automático de exposição; nulo se não há faixa. */
export const fpsMaximoDoAe = (camera: CameraFisica): number | null => (camera.faixasAe.length ? Math.max(...camera.faixasAe.map((f) => f[1])) : null);

const mesmoTamanho = (a: Tamanho) => (b: Tamanho): boolean =>
  (b.largura === a.largura && b.altura === a.altura) || (b.largura === a.altura && b.altura === a.largura);

const temTamanhos = (camera: CameraFisica): boolean => camera.superficie.length + camera.yuv.length > 0;

/** O tamanho (em pé ou deitado) está entre as saídas de `SurfaceTexture` ou de YUV da câmera? */
export const ofereceTamanho = (camera: CameraFisica, tamanho: Tamanho): boolean => [...camera.superficie, ...camera.yuv].some(mesmoTamanho(tamanho));

/** O fps máximo do tamanho (em pé ou deitado) na primeira saída de `SurfaceTexture` ou, sem fps nela, de YUV que diga um; nulo se o tamanho não existe ou nenhuma saída diz. */
export function fpsMaximoDoTamanho(camera: CameraFisica, tamanho: Tamanho): number | null {
  return [...camera.superficie, ...camera.yuv].filter(mesmoTamanho(tamanho)).find((t) => t.fpsMax !== null)?.fpsMax ?? null;
}

/**
 * O teto do pipeline normal (o que a WebView usa) no tamanho: o menor entre a maior faixa do AE e o fps máximo do tamanho. Tamanho que a câmera NÃO oferece (ela lista
 * tamanhos e este não está entre eles) não tem teto: nulo, em vez de herdar o do AE. Tamanho que existe sem fps, ou câmera sem lista de tamanhos: vale o que for conhecido.
 */
export function fpsMaximoNo(camera: CameraFisica, tamanho: Tamanho): number | null {
  if (temTamanhos(camera) && !ofereceTamanho(camera, tamanho)) return null;
  const tetos = [fpsMaximoDoAe(camera), fpsMaximoDoTamanho(camera, tamanho)].filter((x): x is number => x !== null);
  return tetos.length ? Math.min(...tetos) : null;
}

/** O maior fps da sessão de alta velocidade no tamanho (que a WebView não usa); nulo se não há. */
export const fpsDeAltaVelocidadeNo = (camera: CameraFisica, tamanho: Tamanho): number | null => {
  const t = camera.altaVelocidade.find(mesmoTamanho(tamanho));
  return t?.faixas.length ? Math.max(...t.faixas.map((f) => f[1])) : null;
};

/** A câmera da `lente` que a WebView abriria: a de mais tamanhos de saída (a lógica, que junta as físicas; ultrawide e tele têm menos), a primeira da lista no empate; nula se não há. */
export function cameraDaLente(cameras: readonly CameraFisica[], lente: CameraFisica["lente"]): CameraFisica | null {
  const daLente = cameras.filter((c) => c.lente === lente);
  return daLente.reduce<CameraFisica | null>((melhor, c) => (melhor === null || c.superficie.length > melhor.superficie.length ? c : melhor), null);
}

/** As faixas do ajuste automático de exposição que chegam a `fps` (ex.: [30, 60] e [60, 60] para 60); vazia se o hardware não declara nenhuma. */
export const faixasQueChegamA = (camera: CameraFisica, fps: number): Faixa[] => camera.faixasAe.filter((f) => f[1] >= fps);
