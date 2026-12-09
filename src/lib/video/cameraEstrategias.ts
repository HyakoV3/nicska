// Os pedidos do Diagnóstico da câmera: resolução × taxa × estratégia de restrição. A pergunta é por que o app pede 720p60, o `getSettings()` diz 60 e o vídeo sai
// a 30; para separar pedido, hardware e WebView, a ferramenta tenta o mesmo par de formas diferentes. Puro: só monta restrições e roteiros, sem tocar na câmera.
import type { Camera } from "./formato";

export type AlturaDoTeste = 480 | 720 | 1080;
export type TaxaDoTeste = 30 | 60;
/** `ideal`: o pedido de sempre; `exato`: resolução e taxa exatas (falha se o aparelho não atender); `minimo`: taxa como mínimo; `so-fps`: só a taxa, sem resolução. */
export type EstrategiaDoTeste = "ideal" | "exato" | "minimo" | "so-fps";
export type RoteiroDoTeste = "rapido" | "completo";
export type PedidoDeTeste = { altura: AlturaDoTeste; fps: TaxaDoTeste; estrategia: EstrategiaDoTeste; gravador: boolean };

export const ALTURAS_DO_TESTE = [480, 720, 1080] as const;
export const TAXAS_DO_TESTE = [30, 60] as const;
export const ESTRATEGIAS_DO_TESTE = ["ideal", "exato", "minimo", "so-fps"] as const;
const LARGURAS: Record<AlturaDoTeste, number> = { 480: 640, 720: 1280, 1080: 1920 };

const tamanhoIdeal = (altura: AlturaDoTeste): MediaTrackConstraints => ({ width: { ideal: LARGURAS[altura] }, height: { ideal: altura } });
const tamanhoExato = (altura: AlturaDoTeste): MediaTrackConstraints => ({ width: { exact: LARGURAS[altura] }, height: { exact: altura } });
const taxaIdeal = (fps: TaxaDoTeste): MediaTrackConstraints => ({ frameRate: { ideal: fps } });
const taxaExata = (fps: TaxaDoTeste): MediaTrackConstraints => ({ frameRate: { exact: fps } });
const taxaMinima = (fps: TaxaDoTeste): MediaTrackConstraints => ({ frameRate: { min: fps, ideal: fps } });

/** As restrições de vídeo de um pedido (sem áudio e com a câmera pedida). */
function videoDoPedido(p: PedidoDeTeste): MediaTrackConstraints {
  if (p.estrategia === "so-fps") return taxaExata(p.fps);
  if (p.estrategia === "exato") return { ...tamanhoExato(p.altura), ...taxaExata(p.fps) };
  if (p.estrategia === "minimo") return { ...tamanhoIdeal(p.altura), ...taxaMinima(p.fps) };
  return { ...tamanhoIdeal(p.altura), ...taxaIdeal(p.fps) };
}

/** `getUserMedia` de um pedido: a câmera como `ideal` (o aparelho escolhe a lente) e as restrições da estratégia. */
export const restricoesDoTeste = (p: PedidoDeTeste, camera: Camera = "traseira"): MediaStreamConstraints => ({
  audio: false,
  video: { facingMode: { ideal: camera === "traseira" ? "environment" : "user" }, ...videoDoPedido(p) },
});

/** O nome curto do pedido, para a tabela e o relatório ("720p60 · exato · grava"). */
export const nomeDoTeste = (p: PedidoDeTeste): string => `${p.altura}p${p.fps} · ${p.estrategia}${p.gravador ? " · grava" : ""}`;

const combinacoes = (alturas: readonly AlturaDoTeste[], taxas: readonly TaxaDoTeste[], estrategias: readonly EstrategiaDoTeste[], gravador = false): PedidoDeTeste[] =>
  alturas.flatMap((altura) => taxas.flatMap((fps) => estrategias.map((estrategia) => ({ altura, fps, estrategia, gravador }))));

/**
 * O roteiro de medições. `rapido`: 720p a 30 e 60 fps nas estratégias ideal e exata, mais uma gravação em 720p60 (para ver se gravar derruba o fps).
 * `completo`: 480p, 720p e 1080p × 30 e 60 fps × as quatro estratégias, mais gravações em 720p30 e 720p60. A gravação repete o pedido ideal, para comparar.
 */
export const roteiroDoTeste = (modo: RoteiroDoTeste): PedidoDeTeste[] =>
  modo === "rapido"
    ? [...combinacoes([720], TAXAS_DO_TESTE, ["ideal", "exato"]), ...combinacoes([720], [60], ["ideal"], true)]
    : [...combinacoes(ALTURAS_DO_TESTE, TAXAS_DO_TESTE, ESTRATEGIAS_DO_TESTE), ...combinacoes([720], TAXAS_DO_TESTE, ["ideal"], true)];
