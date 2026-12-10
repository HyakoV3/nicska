// A coleta de instantes de quadro usada pelas medições do Diagnóstico da câmera: assina a chegada dos quadros, corta na duração pedida (com teto de 1,5 s) e
// resume. Fica separada para o <video> e a faixa de vídeo usarem a mesma conta.
import { resumirQuadros, type QuadrosMedidos } from "./cameraQuadros";

/** `signal` encerra a coleta na hora (com o que já chegou) quando o diagnóstico é cancelado. */
export type TempoDeMedicao = { ms: number; limiarMs: number; signal?: AbortSignal };
export type Registrar = (instante: number) => void;
export type Cancelar = () => void;
/** Assina a chegada dos quadros e devolve como parar de contar. */
export type Assinar = (registrar: Registrar) => Cancelar;

type Coleta = {
  instantes: number[];
  inicio: number;
  ms: number;
  limiarMs: number;
  parado: boolean;
  limite?: ReturnType<typeof setTimeout>;
  cancelar: Cancelar;
  aoAbortar: () => void;
  signal?: AbortSignal;
  ok: (quadros: QuadrosMedidos) => void;
};

const estadoDaColeta = ({ ms, limiarMs, signal }: TempoDeMedicao): Coleta => ({ instantes: [], inicio: performance.now(), ms, limiarMs, signal, parado: false, cancelar: () => {}, aoAbortar: () => {}, ok: () => {} });

/** Fecha a coleta e entrega o resumo dos quadros que chegaram (uma só vez). */
function terminar(c: Coleta): void {
  if (c.parado) return;
  c.parado = true;
  clearTimeout(c.limite);
  c.cancelar();
  c.signal?.removeEventListener("abort", c.aoAbortar);
  c.ok(resumirQuadros(c.instantes, c.limiarMs));
}

function registrar(c: Coleta, agora: number): void {
  c.instantes.push(agora);
  if (agora - c.inicio >= c.ms) terminar(c);
}

/** Coleta os instantes que `assinar` entregar até `ms` (com teto de 1,5 s) e resume. */
export function coletar(tempo: TempoDeMedicao, assinar: Assinar): Promise<QuadrosMedidos> {
  const c = estadoDaColeta(tempo);
  return new Promise((ok) => {
    c.ok = ok;
    c.limite = setTimeout(() => terminar(c), tempo.ms + 1500);
    c.aoAbortar = () => terminar(c);
    c.signal?.addEventListener("abort", c.aoAbortar);
    c.cancelar = assinar((agora) => registrar(c, agora));
    if (c.signal?.aborted) terminar(c);
  });
}
