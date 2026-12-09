// A memória do APARELHO, para o relatório do diagnóstico de desempenho do vídeo (L-03). Vem da ponte `PonteMemoria.kt` (`window.NkMemoria`, que devolve um JSON); tudo é
// opcional: sem ponte (navegador, testes) ou com ela falhando, o que não se leu fica nulo, e nada aqui lança.
//
// O que NÃO dá para medir: a memória do processo da WebView, onde rodam a câmera e o gravador (outro processo; o Android não a entrega ao app). A queda da RAM livre do aparelho
// é o substituto honesto: inclui a WebView, mas também o resto do aparelho, e é indício fraco. RAM apertada não prova a causa de um tranco: é contexto para cruzar com o p95,
// as tarefas longas, o térmico e o fps entregue. O total nunca vai CRU para o relatório (só a faixa de 3, 4, 6 ou 8 GB), para não identificar o aparelho.

/** Uma leitura da memória do aparelho, em bytes. Tudo pode faltar. */
export type LeituraDeMemoria = { totalBytes: number | null; livreBytes: number | null; limiarBytes: number | null; pouca: boolean | null; baixaRam: boolean | null };

/** O que o relatório guarda (MB arredondados e a faixa da RAM). */
export type ResumoDeMemoria = {
  /** A RAM total em faixa: 3 (até ~3 GB), 4, 6 ou 8 (8 GB ou mais); nulo se não se leu. */
  ramFaixaGb: 3 | 4 | 6 | 8 | null;
  /** O MÍNIMO da RAM livre entre as amostras, em MB. */
  livreMinMb: number | null;
  /** Quanto a RAM livre do APARELHO caiu da primeira amostra ao mínimo, em MB; 0 se não caiu. Não é "o app usa X MB": mistura outros apps e o sistema. */
  quedaLivreMb: number | null;
  /** O Android declarou "pouca memória" em alguma amostra. */
  pouca: boolean | null;
  baixaRam: boolean | null;
  amostras: number;
};

type Ponte = { leitura?(): string };
type ComPonte = { NkMemoria?: Ponte };
const ponte = (): Ponte | null => (globalThis as ComPonte).NkMemoria ?? null;

const numero = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null);
const booleano = (x: unknown): boolean | null => (typeof x === "boolean" ? x : null);

/** Os campos do JSON da ponte, cada um validado (o que não é número não negativo, ou booleano, fica nulo). */
const leituraDe = (r: Record<string, unknown>): LeituraDeMemoria => ({
  totalBytes: numero(r.totalBytes),
  livreBytes: numero(r.livreBytes),
  limiarBytes: numero(r.limiarBytes),
  pouca: booleano(r.pouca),
  baixaRam: booleano(r.baixaRam),
});

/** A memória agora; sem ponte, ou com ela falhando ou devolvendo lixo, tudo nulo. */
export function lerMemoria(p: Ponte | null = ponte()): LeituraDeMemoria {
  const v: LeituraDeMemoria = { totalBytes: null, livreBytes: null, limiarBytes: null, pouca: null, baixaRam: null };
  if (!p) return v;
  try {
    const o: unknown = JSON.parse(p.leitura?.() ?? "null");
    if (!o || typeof o !== "object" || Array.isArray(o)) return v;
    return leituraDe(o as Record<string, unknown>);
  } catch {
    return v;
  }
}

const GB = 2 ** 30;
const MB = 2 ** 20;

/** A faixa da RAM: o `totalMem` do Android vem abaixo do nominal (um aparelho de 4 GB reporta ~3,7), então os cortes ficam um pouco abaixo do nominal. Sem número, nulo. */
export function faixaDeRam(bytes: number | null): 3 | 4 | 6 | 8 | null {
  if (bytes === null || !Number.isFinite(bytes) || bytes <= 0) return null;
  const gb = bytes / GB;
  return gb <= 3.4 ? 3 : gb <= 4.6 ? 4 : gb <= 6.6 ? 6 : 8;
}

const validos = (xs: readonly (number | null)[]): number[] => xs.filter((x): x is number => x !== null && Number.isFinite(x));
const algum = (xs: readonly (boolean | null)[]): boolean | null => (xs.some((x) => x !== null) ? xs.some((x) => x === true) : null);

/** O resumo das amostras (a primeira é a linha de base). Sem nenhuma, nulo. Amostras sem dado nenhum (sem ponte) também dão nulo. */
export function resumirMemoria(amostras: readonly LeituraDeMemoria[]): ResumoDeMemoria | null {
  if (!amostras.length) return null;
  if (!amostras.some((a) => a.totalBytes !== null || a.livreBytes !== null)) return null;
  const livres = validos(amostras.map((a) => a.livreBytes));
  const base = amostras[0].livreBytes;
  const minimo = livres.length ? Math.min(...livres) : null;
  const totais = validos(amostras.map((a) => a.totalBytes));
  return {
    ramFaixaGb: faixaDeRam(totais.length ? Math.min(...totais) : null),
    livreMinMb: minimo === null ? null : Math.round(minimo / MB),
    quedaLivreMb: base === null || minimo === null ? null : Math.round(Math.max(0, base - minimo) / MB),
    pouca: algum(amostras.map((a) => a.pouca)),
    baixaRam: algum(amostras.map((a) => a.baixaRam)),
    amostras: amostras.length,
  };
}
