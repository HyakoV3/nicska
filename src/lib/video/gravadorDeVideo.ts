// O vídeo da tentativa (V1b): abre a câmera num `getUserMedia` PRÓPRIO (o do microfone fica como está, C2), junta a imagem dela à faixa de áudio do microfone
// num fluxo composto e grava com um SEGUNDO MediaRecorder (C1: o gravador do áudio, que alimenta o detector, o reprocesso e o Ogg, não muda). Cada pedaço de ~1 s
// vai direto ao IndexedDB, em ordem, por uma fila de promessas: nada de juntar dezenas de MB na memória (C7), e uma queda no meio deixa o que já foi gravado.
// Nunca derruba a escuta: se a câmera falhar, a tentativa segue só com áudio e `iniciar` diz por quê. O vídeo usa o MESMO id da tentativa (nasce no Standby).
// V1c: o Android não abre a mesma câmera duas vezes, então, com a pré-visualização ligada, o gravador usa o fluxo DELA (emprestado: não o para ao fim, a
// prévia segue para a próxima tentativa); com a prévia desligada (ou com a faixa já encerrada), abre a câmera como antes. Guarda também quanto depois do
// áudio o vídeo começou (`inicioDoVideoMs`, ver alinhamento.ts), para a Revisão achar cada disparo no vídeo.
// As peças: a câmera (cameraDaGravacao.ts), a gravação em curso (gravacaoDeVideo.ts), a sessão que abre e encerra (gravadorDeVideoSessao.ts) e o banco
// com a fila e o vídeo pendente (guardaDoVideo.ts).
import type { LimitesDeVideo } from "./politica";
import { fabricasDeVideoDoNavegador, type FabricasDeVideo, type MotivoSemVideo } from "./fabricasDeVideo";
import type { Camera, Qualidade } from "./formato";
import { geracoes } from "./cameraDaGravacao";
import { avisoDePedacos } from "./gravacaoDeVideo";
import { GuardaDoVideo, type LojaDeVideos } from "./guardaDoVideo";
import { abrirSessao, encerrarSessao, type SessaoDoVideo } from "./gravadorDeVideoSessao";

export type { MotivoSemVideo } from "./fabricasDeVideo";
export type { LojaDeVideos } from "./guardaDoVideo";
export { LIMITE_DA_CAMERA_MS } from "./cameraDaGravacao";

/**
 * O que gravar: `id` da tentativa, o fluxo do microfone (a faixa de áudio vai junto no vídeo; nulo = vídeo mudo), a câmera e a qualidade escolhidas.
 * `inicioDoAudioMs`: quando a gravação do áudio começou (`performance.now()`), para medir o atraso do vídeo; `fluxoDaPrevia`: lê a câmera já aberta pela prévia,
 * NA HORA de abrir o vídeo (depois do microfone): a prévia pode ficar pronta nesse meio tempo (A1).
 */
export type PedidoDeVideo = { id: string; audio: MediaStream | null; camera: Camera; qualidade: Qualidade; inicioDoAudioMs?: number; fluxoDaPrevia?: () => MediaStream | null };

/** A tentativa a confirmar: `id`, os limites de retenção de Ajustes e o zero no áudio da Revisão (em segundos, se houver). */
export type PedidoDeConfirmacao = { id: string; limites: LimitesDeVideo; zeroNoAudioS?: number | null };

/** Os avisos de pedaço de cada gravador: o `ouvirPedacosDoVideo` lê daqui, fora da classe. */
const avisosDoGravador = new WeakMap<GravadorDeVideo, ReturnType<typeof avisoDePedacos>>();

/** Assina o aviso de pedaço chegado (o medidor de desempenho, video/desempenho.ts: só observa; uma falha do ouvinte é ignorada); devolve como cancelar. Sem gravador, nada a ouvir: devolve nulo. */
export function ouvirPedacosDoVideo(gravador: GravadorDeVideo, ouvinte: () => void): () => void;
export function ouvirPedacosDoVideo(gravador: GravadorDeVideo | null | undefined, ouvinte: () => void): (() => void) | undefined;
export function ouvirPedacosDoVideo(gravador: GravadorDeVideo | null | undefined, ouvinte: () => void): (() => void) | undefined {
  if (!gravador) return undefined;
  return avisosDoGravador.get(gravador)?.ouvir(ouvinte) ?? (() => {}); // gravador que não passou pelo construtor (mock, Proxy): nada a ouvir
}

export class GravadorDeVideo {
  private readonly sessao: SessaoDoVideo = { gravacao: null, parada: null };
  /** Muda a cada `iniciar` e `cancelar`: uma câmera que chega depois de cancelada é solta e esquecida. */
  private readonly geracoes = geracoes();
  private readonly guarda: GuardaDoVideo;
  private readonly avisos = avisoDePedacos();

  constructor(
    loja: LojaDeVideos,
    private readonly fabricas: FabricasDeVideo = fabricasDeVideoDoNavegador,
    /** Quanto a faxina (apagar o descartado, a retenção) espera sem vídeo gravando (A6); os testes passam 0. */
    esperaDaFaxinaMs?: number,
  ) {
    this.guarda = new GuardaDoVideo(loja, esperaDaFaxinaMs);
    avisosDoGravador.set(this, this.avisos);
  }

  get gravando(): boolean {
    return this.sessao.gravacao !== null;
  }

  /** Abre a câmera e começa a gravar. Devolve nulo se gravando, ou o motivo de seguir só com áudio (nunca lança). Descarta um vídeo anterior não salvo. */
  async iniciar(p: PedidoDeVideo): Promise<MotivoSemVideo | null> {
    void this.cancelar();
    this.guarda.faxina.ocupar(p.id); // a faxina do banco (A6) espera este vídeo até ele acabar ou desistir de abrir
    const motivo = await abrirSessao(
      { sessao: this.sessao, fabricas: this.fabricas, geracoes: this.geracoes, guarda: this.guarda, avisos: this.avisos },
      p,
    );
    if (motivo) this.guarda.faxina.liberar(p.id, false); // não vai começar (sem formato, a câmera falhou): a faxina deixa de esperar por ele
    return motivo;
  }

  /** O vídeo `id` vai começar (o Standby, antes do microfone): a faxina do banco espera por ele desde já, não só a partir do `iniciar` (A6). */
  preparar(id: string): void {
    this.guarda.faxina.ocupar(id);
  }

  /** Fim normal da tentativa: para o vídeo e o marca inteiro (se ele já tinha parado antes, fica parcial). Espera as escritas. */
  parar(): Promise<void> {
    return encerrarSessao({ sessao: this.sessao, guarda: this.guarda, parcial: false });
  }

  /** O vídeo parou antes da tentativa (app oculto, tela bloqueada, câmera caiu, C8): finaliza como parcial; o áudio segue. */
  interromper(): Promise<void> {
    return encerrarSessao({ sessao: this.sessao, guarda: this.guarda, parcial: true });
  }

  /** Tentativa cancelada ou descartada sem salvar: solta a câmera na hora e apaga o vídeo dela. Um vídeo já confirmado (salvo) fica. */
  cancelar(): Promise<void> {
    this.geracoes.avancar();
    const g = this.sessao.gravacao;
    this.sessao.gravacao = null;
    g?.soltar();
    return this.guarda.descartar();
  }

  /**
   * A tentativa `id` foi salva: o vídeo dela fica (com o zero no áudio como ficou na Revisão, se veio), e a retenção de Ajustes apaga o que passou do prazo
   * ou do espaço (nunca este vídeo). Uma falha na limpeza não desfaz o salvar.
   */
  confirmar(p: PedidoDeConfirmacao): Promise<void> {
    return this.guarda.confirmar(p.id, { limites: p.limites, zeroNoAudioMs: p.zeroNoAudioS == null ? null : Math.round(p.zeroNoAudioS * 1000) });
  }
}
