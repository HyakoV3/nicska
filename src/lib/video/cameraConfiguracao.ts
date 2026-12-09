// A leitura do CONFIGURADO da faixa (`getSettings`) e do que o aparelho DIZ que aceita (`getCapabilities`). O `getSettings().frameRate` é o pedido/configurado, não
// o entregue — por isso o Diagnóstico mede os quadros de verdade; estes campos só ajudam a comparar o pedido com a realidade.

export type ConfiguracaoLida = { largura: number | null; altura: number | null; fps: number | null };
type Capacidades = { frameRate?: { max?: unknown } };

const numero = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);
const frameRateMax = (c: Capacidades | undefined): unknown => c?.frameRate?.max;

/** `{largura, altura, fps}` do `getSettings()` da faixa de vídeo, ou nulo. */
export function configuracaoDe(fluxo: MediaStream): ConfiguracaoLida | null {
  const s = fluxo.getVideoTracks()[0]?.getSettings?.();
  return s ? { largura: numero(s.width), altura: numero(s.height), fps: numero(s.frameRate) } : null;
}

/** O `frameRate.max` do `getCapabilities()`, ou nulo. */
export function capacidadeDeFps(fluxo: MediaStream): number | null {
  return numero(frameRateMax(fluxo.getVideoTracks()[0]?.getCapabilities?.() as Capacidades | undefined));
}
