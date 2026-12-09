// O fps que a câmera configurou, comparado ao pedido (A3): com economia de energia ou pouca luz o HAL pode cair para 15 fps e, sem isto, ninguém via fora do
// Laboratório. A câmera pede o mínimo de 0,8x (formato.ts, `restricoesDaCamera`) com recuo (camera.ts); aberta, o configurado abaixo disso vira a faixa
// do enquadrar (AvisoDoFps.svelte) e o campo `cameraLenta` do relatório de desempenho.

/** Abaixo de quanto do fps pedido a câmera conta como lenta: 0,8x (24 de 30, 48 de 60). Também é o `min` do frameRate pedido. */
export const TOLERANCIA_DO_FPS = 0.8;

/** O fps que a câmera configurou (`getSettings().frameRate` da primeira faixa de vídeo), ou nulo se o aparelho não diz. */
export function fpsDoFluxo(fluxo: MediaStream | null | undefined): number | null {
  const fps = fluxo?.getVideoTracks()[0]?.getSettings?.().frameRate;
  return typeof fps === "number" && Number.isFinite(fps) && fps > 0 ? fps : null;
}

/** A câmera configurou menos que 0,8x do fps pedido? Sem o dado, não. */
export const fpsAbaixoDoPedido = (pedido: number, configurado: number | null | undefined): boolean =>
  typeof configurado === "number" && Number.isFinite(configurado) && configurado > 0 && configurado < pedido * TOLERANCIA_DO_FPS;

/** O par pedido/configurado para o relatório de desempenho, só quando a câmera está lenta; senão nulo. */
export const cameraLenta = (pedido: number, configurado: number | null | undefined): { fpsPedido: number; fpsConfigurado: number } | null =>
  fpsAbaixoDoPedido(pedido, configurado) ? { fpsPedido: pedido, fpsConfigurado: configurado as number } : null;
