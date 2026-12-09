// Os tipos do diagnóstico de desempenho (desempenho.ts): o relatório (o JSON guardado, `versao` 1), o contexto que o chamador dá, as dependências injetadas e o
// ambiente do aparelho.
import type { LatenciaDaEscuta, PrefsLaboratorio } from "../preferenciasLaboratorio";
import type { PrefsOverlay } from "../preferenciasVideo";
import type { Energia, EstadoDeBateria } from "../energia";
import type { LeituraDeMemoria, ResumoDeMemoria } from "../memoria";
import type { AdaptacaoNoRelatorio } from "./adaptacao";
import type { Camera, Qualidade } from "./formato";
import type { ResumoDeIntervalos } from "./desempenhoIntervalos";
import type { AvisosDoVinculo } from "./desempenhoReligar";

export type FaseDeMedicao = "standby" | "correndo";

/** Os quadros que a câmera ENTREGOU de verdade ao <video> da prévia numa fase (contados por `requestVideoFrameCallback`; `getSettings().frameRate` é só o configurado). */
export type QuadrosEntregues = {
  /** Quantos quadros chegaram na fase. */
  n: number;
  /** Quanto durou a fase (ms). */
  duracaoMs: number;
  /** Quadros por segundo reais: `n` / segundos da fase (0,1 de precisão); nulo se a fase não durou. */
  fps: number | null;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
  /** Intervalos acima de 2x o esperado pelo fps pedido (ex.: mais de 66,7 ms a 30 fps). */
  lentos: number;
  limiarMs: number;
};
export type CameraEntregue = {
  fpsPedido: number;
  standby: QuadrosEntregues;
  correndo: QuadrosEntregues;
  /** Quantas vezes o contador foi religado num <video> (elemento ou fluxo) diferente do último com a medição andando, contando a prévia que abriu depois do
   * começo (A8). O tempo sem <video> com fluxo fica fora de `duracaoMs` (o fps é o do tempo ligado) e o intervalo que cruza a troca não entra. Ausente em
   * relatórios antigos. */
  trocasDoVideo?: number;
};

export type ConfigDaCamera = { largura: number | null; altura: number | null; fps: number | null };
export type AmbienteDoAparelho = { userAgent: string; devicePixelRatio: number | null; tela: { largura: number; altura: number } | null; nucleos: number | null; memoriaGb: number | null };

/** O aparelho, lido dos globais do navegador (injetados: nos testes são objetos soltos). Tudo que o aparelho não diz fica nulo. */
export function ambienteDoAparelho(g: { navigator?: Record<string, unknown>; devicePixelRatio?: number; screen?: { width?: number; height?: number } }): AmbienteDoAparelho {
  const n = g.navigator ?? {};
  const num = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);
  return {
    userAgent: typeof n.userAgent === "string" ? n.userAgent : "",
    devicePixelRatio: num(g.devicePixelRatio),
    tela: num(g.screen?.width) !== null && num(g.screen?.height) !== null ? { largura: g.screen!.width!, altura: g.screen!.height! } : null,
    nucleos: num(n.hardwareConcurrency),
    memoriaGb: num(n.deviceMemory),
  };
}

export type RelatorioDeDesempenho = {
  versao: 1;
  /** ISO 8601 de quando a medição terminou. */
  quando: string;
  duracaoMs: number;
  app: string;
  ambiente: AmbienteDoAparelho;
  qualidadePedida: Qualidade;
  cameraPedida: Camera;
  /** O que a câmera entregou de verdade (`track.getSettings()`), ou nulo se não deu para ler. */
  cameraReal: ConfigDaCamera | null;
  /** A câmera configurou menos que 0,8x do fps pedido (A3: pouca luz, economia de energia); só existe nesse caso (ausente também em relatórios antigos). */
  cameraLenta?: { fpsPedido: number; fpsConfigurado: number };
  overlay: PrefsOverlay;
  laboratorio: PrefsLaboratorio;
  /** O modo leve valia nesta gravação, o de Ajustes ou o da adaptação à energia (sobrepõe a taxa do Laboratório e o overlay ao vivo); ausente em relatórios antigos. */
  modoLeve?: boolean;
  /** A prévia ficou sem imagem na fase "correndo" (Laboratório, L-02): o fps entregue medido pelo <video> dessa fase não vale; ausente em relatórios antigos. */
  previaSemImagem?: boolean;
  /** A gravação foi adaptada sozinha à bateria baixa, à economia de energia ou ao calor (A2, video/adaptacao.ts): os motivos e a qualidade que a pessoa escolheu
   * (`qualidadePedida`, `modoLeve` e `previaSemImagem` já são os efetivos). Ausente sem adaptação e em relatórios antigos. */
  adaptacao?: AdaptacaoNoRelatorio;
  /** Os bloqueios de toque da tela cheia (sem pinça nem seleção, desde o 0.1.3) estavam ligados (Laboratório, §8b); ausente em relatórios antigos (eram sempre ligados). */
  bloqueiosDeToque?: boolean;
  /** O `latencyHint` do AudioContext da escuta (Laboratório, A12); ausente em relatórios antigos (era sempre "interactive"). */
  latenciaDaEscuta?: LatenciaDaEscuta;
  fases: Record<FaseDeMedicao, ResumoDeIntervalos>;
  tarefasLongas: { suportado: boolean; n: number; somaMs: number; maxMs: number };
  /** Quadros descartados do <video> da prévia entre o início e o fim, ou nulo se o navegador não diz. */
  quadrosDoVideo: { descartados: number; total: number; /** total / segundos da medição (0,1); ausente em relatórios antigos. */ fpsReal?: number | null; fpsPedido?: number } | null;
  /** Os quadros entregues pela câmera por fase (ausente em relatórios antigos; nulo se o navegador não tem `requestVideoFrameCallback`). */
  cameraEntregue?: CameraEntregue | null;
  /** Bateria no início e no fim (nulo onde o navegador não diz); ausente em relatórios antigos. */
  bateria?: { inicio: EstadoDeBateria | null; fim: EstadoDeBateria | null };
  /** Economia de energia e estado térmico no início e no fim (nulos sem a ponte); ausente em relatórios antigos. */
  energia?: { inicio: Energia; fim: Energia };
  /** A memória do APARELHO (faixa de RAM, livre mínima e queda da livre) lida no início, ao começar a correr e no fim; ausente em relatórios antigos e sem a ponte. Não é a memória da WebView. */
  memoria?: ResumoDeMemoria | null;
  /** Os intervalos entre os pedaços do gravador de vídeo (nominal 1000 ms); nulo se nenhum pedaço chegou (vídeo não gravado). */
  pedacosDeVideo: (ResumoDeIntervalos & { nPedacos: number }) | null;
};

/** O que o chamador sabe no início e o relatório repete. */
export type ContextoDoRelatorio = Pick<RelatorioDeDesempenho, "app" | "ambiente" | "qualidadePedida" | "cameraPedida" | "overlay" | "laboratorio"> & Partial<Pick<RelatorioDeDesempenho, "modoLeve" | "previaSemImagem" | "adaptacao" | "bloqueiosDeToque" | "latenciaDaEscuta">>;

export type DepsDoMedidor = {
  /** requestAnimationFrame: o callback recebe o carimbo do quadro (ms). */
  pedirQuadro: (cb: (ts: number) => void) => number;
  cancelarQuadro: (id: number) => void;
  /** O relógio de alta resolução (ms), o mesmo dos carimbos. */
  agora: () => number;
  agoraIso: () => string;
  /** Assina as tarefas longas (duração em ms); devolve como cancelar, ou nulo se o navegador não tem. */
  observarTarefasLongas?: (cb: (duracaoMs: number) => void) => (() => void) | null;
  /** Os quadros descartados e o total do <video> da prévia agora, ou nulo se não há como saber. */
  qualidadeDoVideo?: () => { descartados: number; total: number } | null;
  /** As configurações da câmera agora (`getSettings`: o CONFIGURADO, não o entregue), ou nulo. */
  cameraReal?: () => ConfigDaCamera | null;
  /** Assina cada quadro que chega ao <video> da prévia (carimbo em ms do mesmo relógio de `agora`, e `mediaTime` em s se houver); devolve como cancelar, ou nulo se não há `requestVideoFrameCallback`.
   * `avisos` dizem quando o contador fica sem <video> com fluxo (ou volta a ter) e quando religou num <video> ou fluxo novo (desempenhoReligar.ts); sem eles, o <video> vale do começo ao fim. */
  observarQuadrosEntregues?: (cb: (agoraMs: number, mediaTimeS: number | null) => void, avisos?: AvisosDoVinculo) => (() => void) | null;
  /** Abre um leitor vivo da bateria (`navigator.getBattery`), ou nulo se não há. */
  bateria?: () => Promise<(() => EstadoDeBateria | null) | null>;
  /** A economia de energia e o estado térmico agora. */
  energia?: () => Energia;
  /** A memória do aparelho agora (`PonteMemoria.kt`). */
  memoria?: () => LeituraDeMemoria;
};
