// O apito de início: um tom curto e fixo, agendado no relógio do áudio. Tem o seu PRÓPRIO `AudioContext`, criado no toque da pessoa (o áudio só
// inicia depois de um gesto). O instante zero da tentativa NÃO é o agendado: é o início do apito como o microfone o ouviu (docs/roadmap, seção 5),
// o que anula a latência de saída. Frequência e duração são hipóteses até a Etapa 1 (docs/calibracao.md).
// A lógica está em src/lib/apitoOperacoes.ts; esta classe só guarda o estado e as opções e chama as funções.

import type { Tom } from "./apitoSom";
import { agendarApito, agoraDoApito, avisarBipe, cancelarApito, falarVoz, fecharApito, novoEstadoDoApito, type EstadoDoApito, type OpcoesApito } from "./apitoOperacoes";

export { DURACAO_AVISO, DURACAO_PADRAO, FOLGA_DEPOIS_DA_VOZ_MS, FREQUENCIA_AVISO, FREQUENCIA_PADRAO, SATURACAO, atrasoDeSaida, curvaDeSaturacao, type Tom } from "./apitoSom";
export { agoraDoApito, type EstadoDoApito, type OpcoesApito } from "./apitoOperacoes";

export class Apito {
  /** O estado do apito (contexto, tom agendado, voz): privado, só as operações o mexem. */
  readonly #estado: EstadoDoApito;

  constructor(opcoes: OpcoesApito = {}) {
    this.#estado = novoEstadoDoApito(opcoes);
  }

  /** O instante atual do relógio do áudio (s), ou null sem contexto. */
  agora(): number | null {
    return agoraDoApito(this.#estado);
  }

  /** Há um apito agendado ou soando? */
  get ativo(): boolean {
    return this.#estado.osc !== null;
  }

  /**
   * Agenda o apito para daqui a `emSegundos` (no relógio do áudio). Devolve o instante agendado (`currentTime`) e a latência de saída, para
   * estimar o início quando o microfone não ouvir o apito; ou null se foi cancelado enquanto esperava.
   */
  agendar(emSegundos: number, tom: Partial<Tom> = {}): Promise<{ quando: number; atraso: number } | null> {
    return agendarApito(this.#estado, { ...tom, emSegundos });
  }

  /**
   * Um bipe curto AGORA, para avisar que o Standby começou. Tom e duração diferentes do apito de propósito (1000 Hz, longe de 2700 Hz e das harmônicas dele): o
   * detector não o confunde com o apito, e quem ouve não o toma pelo sinal de partida (por isso é opcional e vem desligado). Devolve a duração (ms).
   */
  avisar(frequencia?: number, duracao?: number): Promise<number> {
    return avisarBipe(this.#estado, { frequencia, duracao });
  }

  /**
   * Fala "Standing by" AGORA e devolve quanto tempo o aviso dura (ms): a voz mais a folga. Se não der para carregar ou decodificar, devolve 0 e o Standby
   * segue sem voz (a tela e a vibração valem).
   */
  falar(): Promise<number> {
    return falarVoz(this.#estado);
  }

  /** Cancela o apito agendado ou soando, e a voz do Standby se ainda fala. */
  cancelar(): void {
    cancelarApito(this.#estado);
  }

  /** Cancela e devolve o áudio ao aparelho. */
  fechar(): void {
    fecharApito(this.#estado);
  }
}
