// O áudio guardado da tentativa, na Revisão (A10): decodificado ao abrir, com o reprocesso e o envelope calculados fora da thread principal
// (revisaoTrabalho.ts). Quando a tela cheia da próxima tentativa abre por cima da Revisão, as amostras (~38 MB em 200 s) e o envelope são soltos e o que estava
// em curso é descartado; só o zero no áudio fica guardado. Se a pessoa sai da tela cheia sem começar, o áudio volta: decodificado de novo e só o envelope
// refeito (o zero e os disparos ficam como estavam, inclusive depois de um reprocesso).
import { decodificar } from "./revisaoAudio";
import type { OpcoesReprocesso, Reprocessado } from "./revisao";
import { calcularForaDaTela, type TrabalhadorDaRevisao } from "./revisaoTrabalho";

export type AudioDaRevisao = { amostras: Float32Array; taxa: number; envelope: Float32Array; zeroS: number };

export type DepsDaCarga = {
  /** O áudio guardado da tentativa; nulo se não há. */
  blob: Blob | null;
  /** Cria o Worker; sem ele, calcula na thread principal (os testes). */
  criar?: () => TrabalhadorDaRevisao;
  decodificar?: (blob: Blob) => Promise<{ amostras: Float32Array; taxa: number }>;
};

/** O que falta refazer quando a tela cheia fecha: nada, a abertura inteira (soltou no meio dela) ou só o envelope. */
type Pendente = "nada" | "inicial" | "envelope";

/** Decodifica e calcula; `undefined` se a carga foi descartada no meio, nulo se falhou (o reprocesso não achou o zero, ou a decodificação deu erro). */
async function calcularCarga(d: DepsDaCarga & { blob: Blob }, o: { reprocesso: OpcoesReprocesso | null; zeroGuardadoS: number | null; vigente: () => boolean }): Promise<AudioDaRevisao | null | undefined> {
  try {
    const { amostras, taxa } = await (d.decodificar ?? decodificar)(d.blob);
    if (!o.vigente()) return undefined;
    const c = await calcularForaDaTela({ amostras, taxa, reprocesso: o.reprocesso, envelope: true }, { transferir: true, criar: d.criar });
    if (!o.vigente()) return undefined;
    const zeroS = o.reprocesso ? (c.reprocessado?.zeroS ?? null) : o.zeroGuardadoS;
    return zeroS !== null && c.envelope ? { amostras: c.amostras, taxa, envelope: c.envelope, zeroS } : null;
  } catch (e) {
    if (o.vigente()) console.warn("revisao: não deu para decodificar o áudio", e);
    return o.vigente() ? null : undefined;
  }
}

export class CargaDoAudio {
  audio = $state.raw<AudioDaRevisao | null>(null);
  carregando = $state(true);
  falhou = $state(false);
  /** O zero guardado quando o áudio foi solto (o do último cálculo). */
  private zeroGuardadoS = $state<number | null>(null);
  /** O zero no áudio de agora: o do áudio carregado ou, solto, o guardado; nulo antes do primeiro cálculo. */
  readonly zeroS = $derived(this.audio?.zeroS ?? this.zeroGuardadoS);
  private geracao = 0;
  private pendente: Pendente = "nada";
  private inicial: OpcoesReprocesso | null = null;

  constructor(private readonly d: DepsDaCarga) {}


  /** Abre: decodifica, reprocessa com os ajustes da tentativa e calcula o envelope. Sem áudio guardado, só para de carregar. */
  abrir(o: OpcoesReprocesso): Promise<void> {
    this.inicial = o;
    return this.carregar(o);
  }

  private async carregar(reprocesso: OpcoesReprocesso | null): Promise<void> {
    const blob = this.d.blob;
    if (!blob) return void (this.carregando = false);
    const minha = ++this.geracao;
    this.carregando = true;
    const pronto = await calcularCarga({ ...this.d, blob }, { reprocesso, zeroGuardadoS: this.zeroGuardadoS, vigente: () => minha === this.geracao });
    if (pronto === undefined) return;
    this.audio = pronto;
    this.falhou = pronto === null;
    this.carregando = false;
  }

  /** A tela cheia abriu por cima, ou a Revisão saiu: descarta o que estiver em curso e solta as amostras e o envelope (o zero fica guardado para a volta). */
  soltar(): void {
    this.geracao++;
    if (this.audio) this.zeroGuardadoS = this.audio.zeroS;
    this.audio = null;
    if (!this.d.blob || this.falhou) return;
    this.pendente = this.zeroGuardadoS !== null ? "envelope" : "inicial";
  }

  /** A tela cheia fechou sem começar a tentativa: o áudio volta. */
  voltar(): void {
    const p = this.pendente;
    this.pendente = "nada";
    if (p !== "nada") void this.carregar(p === "inicial" ? this.inicial : null);
  }

  /** Reprocessa com outros ajustes (as amostras vão COPIADAS ao Worker: a tela segue tocando trechos). Nulo sem áudio, se o zero não foi achado, ou se o
   * áudio foi solto no meio. */
  async reprocessar(o: OpcoesReprocesso): Promise<Reprocessado | null> {
    const a = this.audio;
    if (!a) return null;
    const minha = this.geracao;
    const c = await calcularForaDaTela({ amostras: a.amostras, taxa: a.taxa, reprocesso: o, envelope: false }, { transferir: false, criar: this.d.criar });
    if (minha !== this.geracao || !c.reprocessado) return null;
    this.audio = { ...a, zeroS: c.reprocessado.zeroS };
    return c.reprocessado;
  }
}
