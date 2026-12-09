// A linha da tabela de resultados de docs/medicoes-desempenho.md e a energia no início, tiradas de um relatório de desempenho guardado (pode estar corrompido
// ou ser de outra versão: o que não tem a forma certa vira "?").
import { avisoDeEnergia, type EstadoDeBateria } from "../energia";
import { fpsRealDaFase, resumoDaFase } from "./desempenhoLeitura";
import { ehObjeto } from "./desempenhoLista";
import type { RelatorioDeDesempenho } from "./desempenhoTipos";

/** A bateria guardada, se tem a forma certa (vem do armazenamento). */
function bateriaValida(b: unknown): EstadoDeBateria | null {
  return ehObjeto(b) && typeof b.nivel === "number" && Number.isFinite(b.nivel) && typeof b.carregando === "boolean" ? { nivel: b.nivel, carregando: b.carregando } : null;
}
const economiaValida = (e: unknown): boolean | null => (ehObjeto(e) && typeof e.economia === "boolean" ? e.economia : null);
const termicoValido = (e: unknown): number | null => (ehObjeto(e) && typeof e.termico === "number" && Number.isInteger(e.termico) && e.termico >= 0 ? e.termico : null);

/**
 * O aparelho começou a gravação com a bateria baixa (15% ou menos, fora da tomada) ou com a economia de energia ligada? A mesma regra do aviso da tela cheia
 * (`avisoDeEnergia`), sobre `bateria.inicio` e `energia.inicio`. Nulo se o relatório não diz nem uma nem outra (antigo, ou o aparelho não informa).
 */
export function energiaFracaNoInicio(r: RelatorioDeDesempenho): boolean | null {
  const b = bateriaValida(r.bateria?.inicio);
  const e = economiaValida(r.energia?.inicio);
  if (b === null && e === null) return null;
  return avisoDeEnergia(b, e);
}

/** Modelo, Android e versão do WebView tirados do `userAgent` (o que der; o resto fica "?"). */
export function aparelhoDoUserAgent(ua: string): { modelo: string; android: string; webview: string } {
  const a = /Android ([\d.]+)(?:; ([^;)]+?))?(?: Build\/[^;)]*)?[;)]/.exec(ua);
  const modelo = a?.[2]?.trim();
  return { modelo: modelo && modelo !== "wv" && modelo !== "K" ? modelo : "?", android: a?.[1] ?? "?", webview: /Chrome\/([\d.]+)/.exec(ua)?.[1] ?? "?" };
}

/** "12%" (com "+" se carregando), economia e térmico de um instante: "12%, eco 1, T2"; o que não se sabe vira "?". */
function estadoDeEnergia(b: unknown, e: unknown): string {
  const bat = bateriaValida(b);
  const eco = economiaValida(e);
  const t = termicoValido(e);
  return `${bat ? `${Math.round(bat.nivel * 100)}%${bat.carregando ? "+" : ""}` : "?"}, eco ${eco === null ? "?" : eco ? 1 : 0}, T${t ?? "?"}`;
}

/** "modelo (Android x) / RAM / WebView y" da linha da tabela. */
function aparelhoDaLinha(r: RelatorioDeDesempenho): string {
  const ap = aparelhoDoUserAgent(typeof r.ambiente?.userAgent === "string" ? r.ambiente.userAgent : "");
  const ram = r.memoria?.ramFaixaGb ?? (typeof r.ambiente?.memoriaGb === "number" ? r.ambiente.memoriaGb : null);
  return `${ap.modelo} (Android ${ap.android}) / ${ram === null ? "?" : `${ram} GB`} / WebView ${ap.webview}`;
}

/** "descartados/total" do <video>, ou "?". */
function descartadosDaLinha(r: RelatorioDeDesempenho): string {
  const q = r.quadrosDoVideo;
  return q && Number.isFinite(q.descartados) && Number.isFinite(q.total) ? `${q.descartados}/${q.total}` : "?";
}

/** A data do relatório em UTC ("2026-12-08 21:49 UTC"); fora do formato ISO, o texto como veio. */
const dataDaLinha = (quando: string): string => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(quando) ? `${quando.slice(0, 10)} ${quando.slice(11, 16)} UTC` : quando);

/** Uma célula da tabela em Markdown: barras invertidas e verticais escapadas, quebras de linha viram espaço. */
const celula = (c: string): string => c.replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");

/** O que a linha leva pronto de quem chama (já traduzido): o cenário e as observações. */
export type TextosDaLinha = { cenario: string; observacoes: string };

/**
 * Uma linha da tabela de resultados (seção 5 de docs/medicoes-desempenho.md), em Markdown: data (UTC), aparelho / RAM / WebView, APK, cenário, energia
 * (início → fim), fps entregue na corrida, p95 do rAF na corrida, descartados e a chave do relatório no JSON (`quando`) com as observações. `cenario` e
 * `observacoes` vêm prontos de quem chama (já traduzidos). Barras invertidas e verticais no texto são escapadas.
 */
export function linhaDaTabela(r: RelatorioDeDesempenho, { cenario, observacoes }: TextosDaLinha): string {
  const fps = fpsRealDaFase(r, "correndo");
  const celulas = [
    dataDaLinha(r.quando),
    aparelhoDaLinha(r),
    typeof r.app === "string" ? r.app : "?",
    cenario,
    `${estadoDeEnergia(r.bateria?.inicio, r.energia?.inicio)} → ${estadoDeEnergia(r.bateria?.fim, r.energia?.fim)}`,
    fps === null ? "?" : String(fps),
    `${resumoDaFase(r, "correndo").p95Ms.toFixed(1)} ms`,
    descartadosDaLinha(r),
    [r.quando, observacoes].filter(Boolean).join("; "),
  ];
  return `| ${celulas.map(celula).join(" | ")} |`;
}
