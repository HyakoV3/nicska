// O "modo leve" (L-01, trazido do BibliotecaMusical): libera CPU da tela durante a gravação de vídeo. O que importa são as estatísticas e o vídeo final; a imagem
// exibida na hora pode ficar mais pobre. Ligado, o overlay AO VIVO da tela cheia mostra só o essencial (STAND BY e cronômetro) e o cronômetro se atualiza a 10 Hz.
// O vídeo gravado (cru), o overlay da Revisão, a exportação "Com os tempos", o detector e as estatísticas NÃO mudam.
//
// Fica DESLIGADO por padrão e só é SUGERIDO: em aparelho com pouca RAM (`navigator.deviceMemory` até 4 GB) Ajustes pergunta "Ativar modo leve?". Com bateria baixa,
// economia ou calor, a tela cheia o aplica sozinha só naquela gravação (A2, video/adaptacao.ts), sem gravar nada aqui: bateria e calor mudam a cada sessão. A
// preferência é sempre validada ao ler.

export const CHAVE_MODO_LEVE = "prefs.modo-leve";
/** Até quantos GB de RAM (o `deviceMemory` é arredondado e chega a no máximo 8) o aparelho é considerado de pouca memória. */
export const RAM_MAXIMA_GB = 4;
/** A taxa do cronômetro do overlay ao vivo no modo leve. */
export const TAXA_LEVE_HZ = 10;

/** `ligado`: a pessoa ativou o modo; `dispensado`: ela já decidiu (disse "agora não" ou mexeu no interruptor), então a sugestão por RAM não volta. */
export type PrefLeve = { ligado: boolean; dispensado: boolean };

/** Só `true` liga; qualquer outra coisa (lixo, objeto errado) é desligado. */
function normalizar(o: unknown): PrefLeve {
  const { ligado, dispensado } = (o && typeof o === "object" ? o : {}) as Record<string, unknown>;
  return { ligado: ligado === true, dispensado: dispensado === true };
}

/** A escolha da sessão quando o armazenamento recusa (cheio ou indisponível): vale até fechar o app. */
let emMemoria: PrefLeve | null = null;

/** A preferência guardada; sem nada (ou com lixo), tudo desligado. */
export function lerModoLeve(): PrefLeve {
  if (emMemoria) return emMemoria;
  try {
    return normalizar(JSON.parse(localStorage.getItem(CHAVE_MODO_LEVE) ?? "null"));
  } catch {
    return normalizar(null);
  }
}

function salvar(p: PrefLeve): void {
  try {
    localStorage.setItem(CHAVE_MODO_LEVE, JSON.stringify(p));
    emMemoria = null;
  } catch {
    emMemoria = p;
  }
}

export const modoLeveLigado = (): boolean => lerModoLeve().ligado;

/** Liga ou desliga o modo. Mexer no interruptor também encerra a sugestão (a pessoa já decidiu). */
export function definirModoLeve(ligado: boolean): void {
  salvar({ ligado, dispensado: true });
}

/** "Agora não": a sugestão não volta. O modo continua como estava. */
export function dispensarSugestao(): void {
  salvar({ ...lerModoLeve(), dispensado: true });
}

/** A RAM que o WebView informa, em GB, ou `null` se não informa (ou informa lixo). */
export function memoriaDoAparelho(): number | null {
  const m = (globalThis.navigator as { deviceMemory?: unknown } | undefined)?.deviceMemory;
  return typeof m === "number" && Number.isFinite(m) && m > 0 ? m : null;
}

/** A sugestão aparece só com a RAM conhecida e baixa, e some depois de ligada ou dispensada. */
export function deveSugerir({ memoria, pref }: { memoria: number | null; pref: PrefLeve }): boolean {
  return memoria !== null && memoria <= RAM_MAXIMA_GB && !pref.ligado && !pref.dispensado;
}

/** A taxa do cronômetro ao vivo que vale agora: a do Laboratório, ou a do modo leve (a menor das duas, nunca sobe). */
export function taxaEfetiva(taxaDoLaboratorio: number, leve: boolean): number {
  return leve ? Math.min(taxaDoLaboratorio, TAXA_LEVE_HZ) : taxaDoLaboratorio;
}

/**
 * A prévia fica sem imagem na corrida? Sim com a chave do Laboratório (`previaSemImagem`), ou com o modo leve ligado E a chave "modo leve inclui a prévia sem
 * imagem" (`modoLeveComPrevia`). Só decide o `semImagem` do <Previa>: o `fluxo` nunca é zerado nem a prévia desligada (isso mataria a gravação).
 */
export function previaSemImagemEfetiva(lab: { previaSemImagem: boolean; modoLeveComPrevia: boolean }, leve: boolean): boolean {
  return lab.previaSemImagem || (leve && lab.modoLeveComPrevia);
}
