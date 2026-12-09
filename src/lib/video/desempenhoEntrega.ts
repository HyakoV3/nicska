// O que o Diagnóstico de desempenho (DesempenhoRelatorios.svelte) faz sem depender do componente: a data de um relatório na lista e o arquivo .json com
// todos os relatórios guardados, entregue à folha de compartilhar do aparelho (no navegador, baixado).
import { entregarArquivo, hoje, versaoDoApp } from "../dados";
import { data } from "../formatosHistorico";
import { lerRelatoriosDeDesempenho } from "../preferencias";
import { arquivoDeRelatorios } from "./desempenhoLista";

/** A data de um relatório como a lista mostra; um texto que não é data fica como veio. */
export function quandoDoRelatorio(iso: string): string {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? data(ms) : iso;
}

/** Entrega o arquivo `nicska-desempenho-<hoje>.json` com todos os relatórios guardados. */
export async function entregarRelatorios(): Promise<void> {
  const texto = JSON.stringify(arquivoDeRelatorios(lerRelatoriosDeDesempenho(), { app: versaoDoApp(), exportadoEm: new Date().toISOString() }), null, 2);
  await entregarArquivo(new Blob([texto], { type: "application/json" }), `nicska-desempenho-${hoje()}.json`);
}
