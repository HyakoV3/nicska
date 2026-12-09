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

/** Quem ouve: cada quadro e, se quiser, cada troca do <video>. */
export type Assinatura = { quadro: AoChegar; aoTrocar?: () => void };

const fonteDe = (v: VideoObservavel | null): unknown => v?.srcObject ?? null;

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

/** Confere o <video> de agora e religa quando mudou. A primeira conferência (no começo) não conta como troca; as seguintes, sim. */
class Religador {
  private atual: Ligacao | null = null;
  private primeira = true;

  constructor(
    private readonly onde: OndeOlhar,
    private readonly a: Assinatura,
  ) {}

  readonly verificar = (): void => {
    const v = this.onde.video();
    const eraPrimeira = this.primeira;
    this.primeira = false;
    if (this.atual ? this.atual.serve(v) : v === null) return;
    this.soltar();
    if (!v) return;
    this.atual = ligar(v, this.a.quadro);
    if (!eraPrimeira) this.a.aoTrocar?.();
  };

  soltar(): void {
    this.atual?.soltar();
    this.atual = null;
  }
}

/** Observa os quadros entregues ao <video> de agora, religando quando ele (ou o fluxo dele) muda; a prévia que abriu depois do começo também é uma troca (os
 * quadros de antes ficaram de fora). Devolve como parar. */
export function observarReligando(onde: OndeOlhar, a: Assinatura): () => void {
  const r = new Religador(onde, a);
  r.verificar();
  const pararVigia = onde.vigiar(r.verificar);
  return () => {
    pararVigia();
    r.soltar();
  };
}
