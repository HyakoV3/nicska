// A lista de relatórios de desempenho guardada no aparelho (os 10 últimos) e o arquivo que a pessoa compartilha.
import type { RelatorioDeDesempenho } from "./desempenhoTipos";

/** Quantos relatórios ficam guardados e o tamanho máximo (caracteres do JSON) da lista toda. */
export const MAXIMO_DE_RELATORIOS = 10;
export const MAXIMO_DE_CARACTERES = 60_000;

/** Os limites da lista: quantos relatórios e quantos caracteres de JSON na lista toda (os testes passam os deles). */
export type LimitesDaLista = { maximo?: number; maxCaracteres?: number };

/** O relatório no topo da lista, no máximo `maximo` deles e `maxCaracteres` de JSON na lista toda (os mais velhos saem primeiro; o novo sempre fica). */
export function acrescentarRelatorio(lista: readonly RelatorioDeDesempenho[], novo: RelatorioDeDesempenho, limites: LimitesDaLista = {}): RelatorioDeDesempenho[] {
  const { maximo = MAXIMO_DE_RELATORIOS, maxCaracteres = MAXIMO_DE_CARACTERES } = limites;
  const r = [novo, ...lista].slice(0, Math.max(1, maximo));
  while (r.length > 1 && JSON.stringify(r).length > maxCaracteres) r.pop();
  return r;
}

export const ehObjeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** Um relatório que dá para mostrar na lista (versão 1, data e as duas fases com contagem). O resto é do arquivo e não é conferido. */
function ehRelatorio(x: unknown): x is RelatorioDeDesempenho {
  if (!ehObjeto(x) || x.versao !== 1 || typeof x.quando !== "string" || !ehObjeto(x.fases) || !ehObjeto(x.qualidadePedida)) return false;
  return (["standby", "correndo"] as const).every((f) => ehObjeto((x.fases as Record<string, unknown>)[f]) && Number.isFinite(((x.fases as Record<string, Record<string, unknown>>)[f]).n));
}

/** Lê a lista guardada: texto ausente, inválido ou de outra forma vale lista vazia; itens que não prestam são descartados. */
export function relatoriosDoTexto(bruto: string | null): RelatorioDeDesempenho[] {
  if (!bruto) return [];
  try {
    const o: unknown = JSON.parse(bruto);
    if (!Array.isArray(o)) return [];
    const vistos = new Set<string>(); // `quando` é a chave da lista na tela: repetido (armazenamento editado, relógio mexido) é descartado
    return o.filter((x) => ehRelatorio(x) && !vistos.has(x.quando) && !!vistos.add(x.quando)).slice(0, MAXIMO_DE_RELATORIOS);
  } catch {
    return [];
  }
}

/** De onde sai o arquivo: a versão do app e a data da exportação (ISO 8601). */
export type OrigemDoArquivo = { app: string; exportadoEm: string };

/** O arquivo que a pessoa compartilha: TODOS os relatórios guardados, com a versão do app e a data da exportação. */
export function arquivoDeRelatorios(relatorios: readonly RelatorioDeDesempenho[], origem: OrigemDoArquivo) {
  return { formato: "nicska-desempenho/1", app: origem.app, exportadoEm: origem.exportadoEm, relatorios };
}
