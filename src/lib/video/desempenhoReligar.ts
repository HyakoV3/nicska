// Os quadros entregues ao <video> da prévia (`requestVideoFrameCallback`) sem ficar preso ao elemento do começo (A8): a prévia pode abrir depois que a medição
// começou, e o `{#if fluxo}` dela recria o <video> quando o fluxo muda. Um vigia confere de tempos em tempos qual é o <video> de agora (e o fluxo dele) e, se
// mudou, solta o callback do velho e liga no novo, avisando a troca (os quadros do intervalo ficaram de fora da conta). Sem DOM: o navegador entra por `OndeOlhar`.

type MetaDoQuadro = { mediaTime?: number };
type AoChegar = (agoraMs: number, mediaTimeS: number | null) => void;

/** O que o medidor usa de um <video>: o callback por quadro e o fluxo ligado nele. */
export type VideoObservavel = {
  requestVideoFrameCallback?: (cb: (agora: number, meta: MetaDoQuadro) => void) => number;
  cancelVideoFrameCallback?: (id: number) => void;
  srcObject?: unknown;
};

export type OndeOlhar = {
  /** O <video> da prévia agora (pode ser nulo: a prévia ainda não abriu). */
  video: () => VideoObservavel | null;
  /** Chama `verificar` de tempos em tempos; devolve como parar. */
  vigiar: (verificar: () => void) => () => void;
};

/** Os avisos de vínculo: `aoVincular` a cada vez que o contador passa a ter (ou deixa de ter) um <video> com fluxo; `aoTrocar` quando liga num <video> ou
 * fluxo diferente do último (a prévia que abriu depois do começo também conta; a imagem que volta no mesmo elemento e fluxo, não). */
export type AvisosDoVinculo = { aoVincular?: (ligado: boolean) => void; aoTrocar?: () => void };

/** Quem ouve: cada quadro e os avisos de vínculo. */
export type Assinatura = AvisosDoVinculo & { quadro: AoChegar };

const fonteDe = (v: VideoObservavel | null): unknown => v?.srcObject ?? null;

/** O <video> que pode entregar quadros: com um fluxo ligado (a prévia "sem imagem" solta o `srcObject`: fica sem vínculo, não é troca). */
const comFonte = (v: VideoObservavel | null): VideoObservavel | null => (v && fonteDe(v) !== null ? v : null);

/** O callback por quadro ligado num <video> (e no fluxo que ele tinha ao ligar). */
type Ligacao = { serve: (v: VideoObservavel | null) => boolean; soltar: () => void };

function ligar(video: VideoObservavel, aoChegar: AoChegar): Ligacao {
  const fonte = fonteDe(video);
  const estado = { ativo: true, id: 0 };
  const pedir = (): number => video.requestVideoFrameCallback?.(quadro) ?? 0;
  const quadro = (agora: number, meta: MetaDoQuadro): void => {
    if (!estado.ativo) return;
    aoChegar(agora, typeof meta?.mediaTime === "number" ? meta.mediaTime : null);
    estado.id = pedir();
  };
  estado.id = pedir();
  const soltar = (): void => {
    estado.ativo = false;
    video.cancelVideoFrameCallback?.(estado.id);
  };
  return { serve: (v) => v === video && fonteDe(v) === fonte, soltar };
}

/** Confere o <video> de agora e religa quando mudou. Na primeira conferência (no começo) só liga, ou avisa que começou sem vínculo. */
class Religador {
  private atual: Ligacao | null = null;
  /** A última ligação feita (mesmo já solta): voltar a ela não é troca. */
  private ultima: Ligacao | null = null;
  private primeira = true;

  constructor(
    private readonly onde: OndeOlhar,
    private readonly a: Assinatura,
  ) {}

  readonly verificar = (): void => {
    const v = comFonte(this.onde.video());
    if (this.primeira) return this.comecar(v);
    if (this.atual ? this.atual.serve(v) : v === null) return;
    if (this.atual) this.desligar();
    if (v) this.religar(v);
  };

  private comecar(v: VideoObservavel | null): void {
    this.primeira = false;
    if (v) this.atual = this.ultima = ligar(v, this.a.quadro);
    else this.a.aoVincular?.(false);
  }

  private religar(v: VideoObservavel): void {
    const troca = !this.ultima?.serve(v);
    this.atual = this.ultima = ligar(v, this.a.quadro);
    this.a.aoVincular?.(true);
    if (troca) this.a.aoTrocar?.();
  }

  private desligar(): void {
    this.encerrar();
    this.a.aoVincular?.(false);
  }

  /** Solta a ligação de agora sem avisar (o fim da medição). */
  encerrar(): void {
    this.atual?.soltar();
    this.atual = null;
  }
}

/** Observa os quadros entregues ao <video> de agora, religando quando ele (ou o fluxo dele) muda. Devolve como parar. */
export function observarReligando(onde: OndeOlhar, a: Assinatura): () => void {
  const r = new Religador(onde, a);
  r.verificar();
  const pararVigia = onde.vigiar(r.verificar);
  return () => {
    pararVigia();
    r.encerrar();
  };
}
