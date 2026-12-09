// SPIKE S1 (EXPERIMENTAL, descartável): arredondamento e valores que o JSON não aceita.

export const arredondar = (n: number, casas = 2): number => Math.round(n * 10 ** casas) / 10 ** casas;

/** Números não finitos (Infinity do `video.duration`) não sobrevivem ao JSON: viram texto. */
export const numeroOuTexto = (n: number): number | string => (Number.isFinite(n) ? n : String(n));
