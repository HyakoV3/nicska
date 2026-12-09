// UMA medição do diagnóstico de desempenho (desempenho.ts): abre os coletores no início, acompanha a fase e monta o relatório no fim. O `MedidorDeDesempenho`
// só decide quando.
import { fpsReal } from "./desempenhoIntervalos";
import { ColetorDeEnergia } from "./desempenhoEnergia";
import { ColetorDeEntregues } from "./desempenhoEntregues";
import { ColetorDePedacos, ColetorDeTarefasLongas, LacoDeQuadros } from "./desempenhoQuadros";
import { cameraLenta } from "./fpsDaCamera";
import type { ConfigDaCamera, ContextoDoRelatorio, DepsDoMedidor, FaseDeMedicao, RelatorioDeDesempenho } from "./desempenhoTipos";

export type Medicao = {
  readonly d: DepsDoMedidor;
  readonly contexto: ContextoDoRelatorio;
  readonly inicioMs: number;
  readonly estado: { fase: FaseDeMedicao };
  readonly videoInicio: { descartados: number; total: number } | null;
  camera: ConfigDaCamera | null;
  readonly entregues: ColetorDeEntregues;
  readonly energia: ColetorDeEnergia;
  readonly pedacos: ColetorDePedacos;
  readonly longas: ColetorDeTarefasLongas;
  readonly quadros: LacoDeQuadros;
};

/** Começa a medir na fase "standby": o relógio e o <video> de partida, a câmera, e os coletores (na ordem em que o navegador é consultado). */
export function abrirMedicao(d: DepsDoMedidor, contexto: ContextoDoRelatorio): Medicao {
  const inicioMs = d.agora();
  const estado = { fase: "standby" as FaseDeMedicao };
  const videoInicio = d.qualidadeDoVideo?.() ?? null;
  const camera = d.cameraReal?.() ?? null;
  const entregues = new ColetorDeEntregues(d, { fps: contexto.qualidadePedida?.fps ?? 30, desde: inicioMs, estado });
  const energia = new ColetorDeEnergia(d);
  return { d, contexto, inicioMs, estado, videoInicio, camera, entregues, energia, pedacos: new ColetorDePedacos(), longas: new ColetorDeTarefasLongas(d), quadros: new LacoDeQuadros(d, estado) };
}

/** Guarda as configurações reais da câmera, se ela as diz (o último valor lido vale). */
export function capturarCamera(m: Medicao): void {
  const c = m.d.cameraReal?.();
  if (c) m.camera = c;
}

/** Muda a fase: a duração da velha fecha agora e, na primeira vez que corre, a memória ganha uma amostra. */
export function marcarFase(m: Medicao, fase: FaseDeMedicao): void {
  if (fase !== m.estado.fase) m.entregues.fecharFase(m.estado.fase, m.d.agora());
  m.estado.fase = fase;
  capturarCamera(m);
  if (fase === "correndo") m.energia.comecouACorrer();
}

/** Os quadros descartados e o total do <video> entre o início e agora, ou nulo se o navegador não diz. */
function quadrosDoVideo(m: Medicao, duracaoMs: number): RelatorioDeDesempenho["quadrosDoVideo"] {
  const fim = m.d.qualidadeDoVideo?.() ?? null;
  const ini = m.videoInicio;
  if (!ini || !fim) return null;
  const total = Math.max(0, fim.total - ini.total);
  return { descartados: Math.max(0, fim.descartados - ini.descartados), total, fpsReal: fpsReal(total, duracaoMs), fpsPedido: m.contexto.qualidadePedida.fps };
}

/** Solta os observadores e fecha a fase de agora; devolve quando (no relógio) a medição acabou. */
function soltar(m: Medicao): number {
  m.quadros.parar();
  m.longas.parar();
  m.entregues.soltar();
  const agora = m.d.agora();
  m.entregues.fecharFase(m.estado.fase, agora);
  return agora;
}

/** A câmera configurada e, só se ela ficou abaixo de 0,8x do fps pedido (A3), o par pedido/configurado. */
function cameraDoRelatorio(m: Medicao): Pick<RelatorioDeDesempenho, "cameraReal" | "cameraLenta"> {
  const lenta = cameraLenta(m.contexto.qualidadePedida.fps, m.camera?.fps);
  return lenta ? { cameraReal: m.camera, cameraLenta: lenta } : { cameraReal: m.camera };
}

/** Termina a medição e devolve o relatório (a ordem das chaves é a do JSON guardado). */
export function fecharMedicao(m: Medicao): RelatorioDeDesempenho {
  const duracaoMs = Math.round(soltar(m) - m.inicioMs);
  const energia = m.energia.encerrar();
  capturarCamera(m);
  const video = quadrosDoVideo(m, duracaoMs);
  return {
    versao: 1,
    quando: m.d.agoraIso(),
    duracaoMs,
    ...m.contexto,
    ...cameraDoRelatorio(m),
    fases: m.quadros.resumo(),
    tarefasLongas: m.longas.resumo(),
    quadrosDoVideo: video,
    cameraEntregue: m.entregues.resumo(m.contexto.qualidadePedida.fps),
    ...energia,
    pedacosDeVideo: m.pedacos.resumo(),
  };
}
