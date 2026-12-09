// Uma gravação de vídeo em curso: o MediaRecorder, a câmera que ele grava (própria ou emprestada da prévia) e a contagem dos pedaços. Liga os ouvintes
// (pedaço chegou; o gravador falhou ou a faixa da câmera terminou), manda cada pedaço à fila do banco, espera o último ao parar e solta tudo ao fim. As faixas
// de áudio são do microfone e ficam com a escuta. Também o aviso de pedaço chegado (para o medidor de desempenho), que nunca atrapalha a gravação.
import { aguardarParada } from "../escutaGravador";
import { deslocamentoDoVideoMs } from "./alinhamento";
import { pararFaixas, type FabricasDeVideo } from "./fabricasDeVideo";
import type { Qualidade } from "./formato";
import type { GuardaDoVideo } from "./guardaDoVideo";
import { ouvir, type Ouvinte } from "./ouvintes";

/** A câmera da gravação; `emprestada`: é o fluxo da prévia, que continua dela (não é parado ao fim). */
export type CameraDaGravacao = { fluxo: MediaStream; emprestada: boolean };

/** O que abre uma gravação: o id da tentativa, o microfone (nulo = vídeo mudo), o formato, a câmera e a qualidade que ela entrega (o bitrate segue esta). */
export type AberturaDaGravacao = { id: string; audio: MediaStream | null; tipo: string; camera: CameraDaGravacao; qualidade: Qualidade };

/** Para onde vão o registro e os pedaços (`guarda`), quem quer saber deles (`avisos`) e quem acudir se o vídeo cair no meio (`aoCair`). */
export type DestinoDosPedacos = { guarda: Pick<GuardaDoVideo, "comecar" | "pedaco">; avisos: AvisoDePedacos; aoCair: () => void };
/** O destino e o relógio do começo: `relogio` é o mesmo `performance.now()` da escuta; `inicioDoAudioMs`, quando o áudio começou nele. */
export type InicioDaGravacao = DestinoDosPedacos & { relogio: () => number; inicioDoAudioMs?: number };

/** Quanto dura cada pedaço do vídeo (ms): cada um vai ao banco assim que chega. */
const FATIA_MS = 1000;

/** Abre o MediaRecorder sobre a imagem da câmera + o áudio do microfone, num fluxo composto. Se ele não abre, solta a câmera e devolve nulo (segue só com áudio). */
export function abrirGravacao(f: FabricasDeVideo, a: AberturaDaGravacao): GravacaoDeVideo | null {
  try {
    const gravador = f.gravador(f.compor([...a.camera.fluxo.getVideoTracks(), ...(a.audio?.getAudioTracks() ?? [])]), a.tipo, a.qualidade);
    return new GravacaoDeVideo(a.id, gravador, a.camera, a.tipo);
  } catch (e) {
    console.warn("video: o gravador de vídeo não abriu; segue só com áudio", e);
    soltarCamera(a.camera);
    return null;
  }
}

export class GravacaoDeVideo {
  private n = 0;
  /** Tira o ouvinte de `ended` das faixas da câmera (A11: a da prévia é emprestada e segue viva entre tentativas; o ouvinte não pode ficar nela). */
  private soltarFaixas: () => void = () => {};

  constructor(
    readonly id: string,
    private readonly gravador: MediaRecorder,
    private readonly camera: CameraDaGravacao,
    private readonly tipoPedido: string,
  ) {}

  /** O formato que o gravador está gravando (o dele, lido na hora, ou o pedido se ele não disser). */
  get tipo(): string {
    return this.gravador.mimeType || this.tipoPedido;
  }

  /** Liga os ouvintes, começa a gravar e registra o vídeo no banco. A câmera que cai no meio (outro app a tomou, erro do gravador) chama `aoCair`. */
  comecar(d: InicioDaGravacao): void {
    this.gravador.ondataavailable = (e) => this.guardar(d, e.data);
    this.gravador.onerror = d.aoCair;
    this.soltarFaixas = ouvir(this.camera.fluxo.getVideoTracks().map((t): Ouvinte => [t, "ended", d.aoCair]));
    this.gravador.start(FATIA_MS);
    // Medido logo depois do `start`, como o áudio (Escuta): os dois começos no mesmo relógio. O registro vai à fila antes de qualquer pedaço (que leva ~1 s).
    const atrasoMs = deslocamentoDoVideoMs(d.inicioDoAudioMs, d.relogio());
    void d.guarda.comecar({ id: this.id, tipo: this.tipo, atrasoMs }).catch(d.aoCair);
  }

  /** Um pedaço chegou: avisa quem ouve e vai à fila com o próximo número (o vazio não conta). Se a escrita falhar (espaço cheio), o vídeo cai. */
  private guardar(d: DestinoDosPedacos, dados: Blob): void {
    if (dados.size === 0) return; // pedaço vazio não conta: o medidor veria intervalos falsos entre pedaços reais
    d.avisos.avisar();
    void d.guarda.pedaco({ id: this.id, n: this.n++, dados }).catch(d.aoCair);
  }

  /** Para o gravador e espera o último pedaço (chega antes do `onstop`); só depois solta a câmera. */
  async terminar(): Promise<void> {
    await new Promise<void>((ok) => aguardarParada(this.gravador, ok));
    this.soltar();
  }

  /** Esquece o gravador (para sem esperar, se ainda corria) e solta a câmera. */
  soltar(): void {
    const r = this.gravador;
    r.ondataavailable = null;
    r.onerror = null;
    r.onstop = null;
    if (r.state !== "inactive") pararSemErro(r);
    this.soltarFaixas();
    soltarCamera(this.camera);
  }
}

/** Solta a câmera, a menos que seja a da prévia (ela segue ligada para a próxima tentativa e é a prévia quem a desliga). */
export function soltarCamera(c: CameraDaGravacao): void {
  if (!c.emprestada) pararFaixas(c.fluxo);
}

function pararSemErro(r: MediaRecorder): void {
  try {
    r.stop();
  } catch {
    // já parado
  }
}

/** Quem quer saber quando chega cada pedaço (o medidor de desempenho): só observa; uma falha do ouvinte é ignorada. `ouvir` devolve como cancelar. */
export type AvisoDePedacos = { ouvir(ouvinte: () => void): () => void; avisar(): void };

export function avisoDePedacos(): AvisoDePedacos {
  const ouvintes = new Set<() => void>();
  return {
    ouvir: (ouvinte) => (ouvintes.add(ouvinte), () => void ouvintes.delete(ouvinte)),
    avisar: () => ouvintes.forEach(chamarSemFalha),
  };
}

function chamarSemFalha(o: () => void): void {
  try {
    o();
  } catch {
    // um medidor com defeito não pode atrapalhar a gravação
  }
}
