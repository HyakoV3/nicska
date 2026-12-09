// Os efeitos da tela cheia do modo vídeo (TelaCheia.svelte) que não dependem do componente: soltar juntos o que ela prende ao abrir, liberar os toques
// (Laboratório), a dica "segure para parar" que some sozinha e o ciclo do medidor de desempenho. Cada um devolve quem o desfaz, como um `$effect`.
import type { MedidorDeDesempenho } from "./desempenho";
import type { ContextoDoRelatorio, RelatorioDeDesempenho } from "./desempenhoTipos";

/** Algo preso enquanto a tela está aberta (tela acesa, barras do sistema escondidas). */
type Preso = { soltar: () => void };

/** Quem solta todos, na ordem. */
export function soltarJuntos(...presos: Preso[]): () => void {
  return () => {
    for (const p of presos) p.soltar();
  };
}

/**
 * Bloqueios de toque desligados (Laboratório, §8b): marca o <html> para o `touch-action: pan-x pan-y` dele (+layout.svelte) ficar livre enquanto a tela
 * cheia está aberta. Devolve quem tira a marca.
 */
export function liberarToques(raiz: HTMLElement = document.documentElement): () => void {
  raiz.dataset.semBloqueiosDeToque = "";
  return () => void delete raiz.dataset.semBloqueiosDeToque;
}

/** Quanto a dica "segure para parar" fica à vista (ms). */
export const DICA_MS = 4000;

/** A dica: `mostrar` a põe à vista por `DICA_MS` (de novo, recomeça o prazo); `soltar` cancela o prazo pendente (ao fechar a tela). */
export type Dica = { mostrar: () => void; soltar: () => void };

export function criarDica(aoMudar: (visivel: boolean) => void, ms: number = DICA_MS): Dica {
  let relogio: ReturnType<typeof setTimeout> | null = null;
  const soltar = () => void (relogio && clearTimeout(relogio));
  const mostrar = () => {
    aoMudar(true);
    soltar();
    relogio = setTimeout(() => aoMudar(false), ms);
  };
  return { mostrar, soltar };
}

/** O medidor como estes efeitos o usam (video/desempenho.ts). */
type QuemIniciaMedicao = Pick<MedidorDeDesempenho, "iniciar">;
type QuemParaMedicao = Pick<MedidorDeDesempenho, "parar">;

/** Roda `fn` sem deixar uma falha do medidor sair daqui: sem medição, a gravação segue. */
function semFalhar(fn: () => void): void {
  try {
    fn();
  } catch {
    /* sem medição */
  }
}

/** Começa a medir com o contexto lido agora (o app, o aparelho, a qualidade, o Laboratório e a adaptação). Nunca joga. */
export function comecarMedicao(m: QuemIniciaMedicao, contexto: () => ContextoDoRelatorio): void {
  semFalhar(() => m.iniciar(contexto()));
}

function pararEGuardar(m: QuemParaMedicao, guardar: (r: RelatorioDeDesempenho) => void): void {
  const r = m.parar();
  if (r) guardar(r);
}

/** O fim da medição: solta os pedaços do gravador e para o medidor, guardando o relatório (se saiu um). Nunca joga. */
export type FimDaMedicao = { soltarPedacos?: () => void; guardar: (r: RelatorioDeDesempenho) => void };

/** Quem encerra a medição ao fechar a tela (ou ao voltar ao enquadrar). */
export function aoFecharMedicao(m: QuemParaMedicao, f: FimDaMedicao): () => void {
  return () => {
    f.soltarPedacos?.();
    semFalhar(() => pararEGuardar(m, f.guardar));
  };
}
