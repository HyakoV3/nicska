// A medição dos quadros que a FAIXA de vídeo PRODUZ, pelo `MediaStreamTrackProcessor`: é o que a câmera entrega antes de a WebView apresentar. Comparar com
// `cameraMedicaoDeFps.ts` separa "a câmera entrega 30" de "a câmera entrega 60, mas a WebView mostra 30".
import { coletar, type Assinar, type Registrar, type TempoDeMedicao } from "./cameraColeta";
import type { QuadrosMedidos } from "./cameraQuadros";

type QuadroDaTrilha = { close(): void; timestamp?: number };
type LeitorDaTrilha = { read(): Promise<{ done: boolean; value?: QuadroDaTrilha }>; cancel(): Promise<void> };
type ProcessadorDaTrilha = new (init: { track: MediaStreamTrack }) => { readable: { getReader(): LeitorDaTrilha } };
type Leitura = { leitor: LeitorDaTrilha; registrar: Registrar; ativo: () => boolean };

const processadorDaTrilha = (): ProcessadorDaTrilha | null => (globalThis as { MediaStreamTrackProcessor?: ProcessadorDaTrilha }).MediaStreamTrackProcessor ?? null;

function leitorDaTrilha(fluxo: MediaStream): LeitorDaTrilha | null {
  const Ctor = processadorDaTrilha();
  const track = fluxo.getVideoTracks()[0];
  if (!Ctor || !track) return null;
  return new Ctor({ track }).readable.getReader();
}

const cancelarLeitura = (leitor: LeitorDaTrilha): void => {
  void leitor.cancel().catch(() => {});
};

/** O instante do quadro na escala do `performance.now()`: o `timestamp` do quadro (µs) ancorado no primeiro, para a leitura atrasada não achatar os intervalos. */
function instanteDoQuadro(quadro: QuadroDaTrilha, origem: { ancora: number | null }): number {
  const agora = performance.now();
  if (typeof quadro.timestamp !== "number") return agora;
  origem.ancora ??= agora - quadro.timestamp / 1000;
  return origem.ancora + quadro.timestamp / 1000;
}

/** Lê a faixa até o fim ou até `ativo` virar falso; o quadro é sempre fechado, mesmo o que chega depois do fim. */
async function lerQuadros({ leitor, registrar, ativo }: Leitura): Promise<void> {
  const origem = { ancora: null as number | null };
  for (;;) {
    const quadro = await leitor.read();
    const instante = quadro.value ? instanteDoQuadro(quadro.value, origem) : performance.now();
    quadro.value?.close();
    if (quadro.done || !ativo()) return;
    registrar(instante);
  }
}

function iniciarLeitura(leitor: LeitorDaTrilha, registrar: Registrar): () => void {
  let ativo = true;
  void lerQuadros({ leitor, registrar, ativo: () => ativo }).catch(() => {});
  return () => {
    ativo = false;
    cancelarLeitura(leitor);
  };
}

/** Prepara a assinatura da faixa; nulo sem `MediaStreamTrackProcessor` ou sem faixa de vídeo. */
function assinarTrilha(fluxo: MediaStream): Assinar | null {
  const leitor = leitorDaTrilha(fluxo);
  if (!leitor) return null;
  return (registrar) => iniciarLeitura(leitor, registrar);
}

/** Conta os quadros que a FAIXA de vídeo produz por `ms` (o que a câmera entrega antes da apresentação); nulo sem processador ou sem faixa. */
export function medirQuadrosDaTrilha(o: { fluxo: MediaStream } & TempoDeMedicao): Promise<QuadrosMedidos | null> {
  const assinar = assinarTrilha(o.fluxo);
  return assinar ? coletar(o, assinar) : Promise.resolve(null);
}
