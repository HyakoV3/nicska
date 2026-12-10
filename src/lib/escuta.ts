// A escuta do timer: abre o microfone CRU (sem cancelamento de eco, supressão de ruído nem ganho automático, mono), liga o AudioWorklet que roda o
// detector e, no mesmo fluxo, o MediaRecorder que guarda o áudio da tentativa (para revisar e reprocessar, Etapa 4).
//
// Sem o cancelamento de eco desligado o celular APAGARIA o próprio apito do microfone; sem o ganho automático desligado ele baixaria o ganho depois
// do 1º tiro e perderia os seguintes. Com os filtros desligados, o app confere `getSettings()` da trilha (`filtrosDesligados`).
//
// A lógica está em src/lib/escutaOperacoes.ts (com a abertura em escutaAbertura.ts); esta classe guarda o estado e chama as funções. Quem quer o
// contexto, a taxa ou o envelope usa `contextoDaEscuta`, `taxaDaEscuta` e `definirEnvelope` (com `escuta`), não os campos.
import type { OpcoesDetector } from "./detector";
import type { OuvintesDaEscuta } from "./escutaAbertura";
import {
  iniciarEscuta, novoEstadoDaEscuta, pararEscuta, reabrirApitoDaEscuta, soltarEscuta, type EstadoDaEscutaCompleto, type EventoEscuta, type Tentativa,
} from "./escutaOperacoes";
import { fabricasDoNavegador, type Fabricas } from "./escutaNavegador";

export type { EventoEscuta, Tentativa } from "./escutaOperacoes";

export class Escuta implements OuvintesDaEscuta {
  /** Quem recebe os eventos do detector (o apito e cada disparo), na hora em que chegam do worklet. */
  aoEvento: ((e: EventoEscuta) => void) | null = null;
  #aoEnvelope: ((picos: number[]) => void) | null = null;
  /** O microfone ou o áudio foram tirados do app (ligação, outro app, permissão revogada): quem usa deve parar e avisar. */
  aoInterromper: (() => void) | null = null;
  /** Os filtros do microfone estão mesmo desligados? Só é conhecido depois de `iniciar`; `null` quando o navegador não diz. */
  filtrosDesligados: boolean | null = null;
  /** O estado da escuta (contexto, microfone, nó do worklet, gravador): só leitura para quem usa; as operações em src/lib/escutaOperacoes.ts é que o mudam. */
  readonly estado: EstadoDaEscutaCompleto;

  constructor(fabricas: Fabricas = fabricasDoNavegador) {
    this.estado = novoEstadoDaEscuta(fabricas);
  }

  /** Quem recebe os picos do envelope (um a cada ~5 ms), em lotes, para desenhar a linha do tempo. Sem quem o receba o worklet nem o calcula (CONS-048): atribuir aqui avisa o worklet (liga com uma função, desliga com nulo). */
  get aoEnvelope(): ((picos: number[]) => void) | null {
    return this.#aoEnvelope;
  }
  set aoEnvelope(f: ((picos: number[]) => void) | null) {
    this.#aoEnvelope = f;
    this.estado.no?.port.postMessage({ t: "envelope", ligado: f !== null });
  }

  /** O fluxo do microfone (só leitura; nulo antes de `iniciar`): o vídeo da tentativa leva a faixa de áudio dele. Quem o usa não deve parar as faixas. */
  get fluxoDoMicrofone(): MediaStream | null {
    return this.estado.fluxo;
  }

  /** Quando a gravação do áudio começou (`performance.now()`, ms; nulo antes de `iniciar`): o vídeo da tentativa mede o próprio atraso contra isto. */
  get inicioDaGravacaoMs(): number | null {
    return this.estado.inicioCtx === null ? null : this.estado.inicio;
  }

  /**
   * Abre o microfone e liga o detector. Chamar a partir de um toque (o áudio só inicia depois de um gesto).
   * Se `soltar` (cancelar) ou outro `iniciar` vierem enquanto isto espera, este termina com `AbortError` sem mexer no que é da tentativa nova.
   */
  iniciar(opcoes: Partial<OpcoesDetector> = {}): Promise<void> {
    return iniciarEscuta(this, opcoes);
  }

  /** Para a escuta e entrega o áudio da tentativa (ou nulo se não há gravador). O microfone é devolvido ao aparelho. */
  parar(): Promise<Tentativa | null> {
    return pararEscuta(this);
  }

  /** Pede ao detector que volte a procurar o apito (o que ele achou foi descartado como falso). */
  reabrirApito(): void {
    reabrirApitoDaEscuta(this);
  }

  /** Devolve o microfone e o áudio ao aparelho e esquece tudo. Também cancela um `iniciar` que ainda espera. */
  soltar(): void {
    soltarEscuta(this);
  }
}
