// O cancelar da exportação com os tempos (V3): a pessoa toca em Cancelar, o `sinal` aborta e cada passo (preparar, motores, <video> escondido) joga
// `AbortError`. Aqui ficam o erro e as duas conferências que o roteiro (exportacao.ts) e os motores repartem.

/** A falha é o cancelamento (e não um erro da exportação)? */
export const ehAbortado = (e: unknown): boolean => e instanceof DOMException && e.name === "AbortError";
/** O erro do cancelamento: um `AbortError`, como o do `fetch` cancelado. */
export const exportacaoCancelada = (): DOMException => new DOMException("exportação cancelada", "AbortError");
/** Joga `AbortError` se já cancelaram (os motores chamam entre um passo e outro). */
export function conferirSinal(sinal: AbortSignal): void {
  if (sinal.aborted) throw exportacaoCancelada();
}
