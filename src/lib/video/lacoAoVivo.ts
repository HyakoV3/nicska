// O laço do cronômetro do overlay ao vivo (A7): QUANDO acordar a thread principal para ler o relógio da escuta. A regra de QUANDO o valor mostrado muda
// continua em `deveAtualizar` (aoVivo.ts). Antes, o laço acordava a cada vsync e só então descartava o quadro: a 10 Hz (modo leve) numa tela de 90 a 120 Hz
// eram 9 a 12 acordadas por atualização útil. Agora, abaixo de `TAXA_DO_VSYNC_HZ`, um temporizador acorda só nos pontos de uma grade de `1000/taxaHz` ms a
// partir do começo do laço (sem acumular atraso); a 60 Hz ou sem limite de taxa, segue o requestAnimationFrame (o temporizador fora do vsync perderia quadros).
// O primeiro desenho não espera: quem chama já mostrou o valor inicial antes de ligar o laço.
import { FOLGA_DO_QUADRO, centesimosDe, deveAtualizar } from "./aoVivo";

/** A partir desta taxa o laço acompanha o vsync (a tela comum é 60 Hz: um temporizador a ~16,7 ms, fora de fase, pularia ou repetiria quadros). */
export const TAXA_DO_VSYNC_HZ = 60;

/** O relógio e os agendadores (os do navegador; nos testes, um relógio falso). */
export type RelogioDoLaco = {
  agora: () => number;
  esperar: (fn: () => void, ms: number) => unknown;
  cancelarEspera: (id: unknown) => void;
  quadro: (fn: () => void) => unknown;
  cancelarQuadro: (id: unknown) => void;
};

/** O relógio do navegador. */
export const relogioDoNavegador = (): RelogioDoLaco => ({
  agora: () => performance.now(),
  esperar: (fn, ms) => setTimeout(fn, ms),
  cancelarEspera: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
  quadro: (fn) => requestAnimationFrame(fn),
  cancelarQuadro: (id) => cancelAnimationFrame(id as number),
});

/** O laço usa o temporizador (e não o vsync) nesta taxa? Só com taxa válida abaixo de `TAXA_DO_VSYNC_HZ`. */
export function usaTemporizador(taxaHz: number): boolean {
  return taxaHz > 0 && taxaHz < TAXA_DO_VSYNC_HZ;
}

/**
 * Onde a grade do laço o põe para acordar de novo (ms do relógio): `inicioTs` é o começo da grade, `agoraTs` o momento de agora, `taxaHz` o passo.
 * `adiado` (o valor mudou mas `deveAtualizar` recusou porque a acordada anterior atrasou): o próximo é o fim da folga (`liberaTs`), não o ponto seguinte
 * da grade, para não perder uma atualização inteira; dali a grade retoma sozinha.
 */
export type PedidoDeAlvo = { inicioTs: number; agoraTs: number; taxaHz: number; adiado: boolean; liberaTs: number };

/** O instante da próxima acordada: o primeiro ponto da grade DEPOIS de agora ou, se `adiado`, o fim da folga. */
export function proximoAlvoMs(p: PedidoDeAlvo): number {
  if (p.adiado && p.liberaTs > p.agoraTs) return p.liberaTs;
  const passo = 1000 / p.taxaHz;
  return p.inicioTs + (Math.floor((p.agoraTs - p.inicioTs) / passo) + 1) * passo;
}

/** O que o laço precisa: ler o tempo de agora (s, -1 no STAND BY), mostrar um tempo novo e a taxa máxima. */
export type LacoDoCronometro = { ler: () => number; mostrar: (tempoS: number) => void; inicialS: number; taxaHz: number };

/** O fim da folga de `deveAtualizar` depois de `ultimoTs` (a mesma fração do intervalo que ela pede). */
const liberaDepois = (ultimoTs: number, taxaHz: number) => ultimoTs + (1000 / taxaHz) * FOLGA_DO_QUADRO;

/** O que uma acordada deixa para a espera seguinte: quando foi, se a folga adiou um valor novo e quando a folga acaba. */
type FimDoPasso = Pick<PedidoDeAlvo, "agoraTs" | "adiado" | "liberaTs">;

/** Como o laço espera a próxima acordada: o próximo quadro da tela ou o temporizador na grade. */
type Espera = { agendar: (fn: () => void, fim: FimDoPasso) => void; cancelar: () => void };

function esperaPorQuadro(relogio: RelogioDoLaco): Espera {
  let id: unknown;
  return { agendar: (fn) => void (id = relogio.quadro(fn)), cancelar: () => relogio.cancelarQuadro(id) };
}

/** O temporizador nunca acorda antes do alvo (a espera é arredondada para cima: o navegador trunca os ms). */
function esperaNaGrade({ relogio, ...grade }: Pick<PedidoDeAlvo, "inicioTs" | "taxaHz"> & { relogio: RelogioDoLaco }): Espera {
  let id: unknown;
  const agendar = (fn: () => void, fim: FimDoPasso) => void (id = relogio.esperar(fn, Math.ceil(proximoAlvoMs({ ...grade, ...fim }) - fim.agoraTs)));
  return { agendar, cancelar: () => relogio.cancelarEspera(id) };
}

/** O laço com o último valor mostrado (centésimos) e quando. */
type EstadoDoLaco = LacoDoCronometro & { ultimo: { cs: number; ts: number } };

/** Uma acordada: lê o tempo, mostra se `deveAtualizar` deixar e diz à espera o que aconteceu. */
function passo(e: EstadoDoLaco, agora: () => number): FimDoPasso {
  const novo = e.ler();
  const agoraTs = agora();
  const cs = centesimosDe(novo);
  const atualiza = deveAtualizar({ ultimoMostradoCs: e.ultimo.cs, novoCs: cs, ultimoTs: e.ultimo.ts, agoraTs, taxaHz: e.taxaHz });
  const adiado = !atualiza && cs !== e.ultimo.cs;
  if (atualiza) e.ultimo = { cs, ts: agoraTs };
  if (atualiza) e.mostrar(novo);
  return { agoraTs, adiado, liberaTs: liberaDepois(e.ultimo.ts, e.taxaHz) };
}

/** Liga o laço; devolve quem o desliga. O valor inicial (`inicialS`) já está na tela: o laço só mostra os seguintes. */
export function ligarLacoDoCronometro(l: LacoDoCronometro, relogio: RelogioDoLaco = relogioDoNavegador()): () => void {
  const inicioTs = relogio.agora();
  const ultimo = { cs: centesimosDe(l.inicialS), ts: inicioTs };
  const estado: EstadoDoLaco = { ...l, ultimo };
  const espera = usaTemporizador(l.taxaHz) ? esperaNaGrade({ relogio, inicioTs, taxaHz: l.taxaHz }) : esperaPorQuadro(relogio);
  const acordar = () => espera.agendar(acordar, passo(estado, relogio.agora));
  espera.agendar(acordar, { agoraTs: inicioTs, adiado: false, liberaTs: inicioTs });
  // Cancelado, o temporizador ou o quadro pendente não chega a rodar: nada lê o relógio depois de desligar.
  return espera.cancelar;
}
