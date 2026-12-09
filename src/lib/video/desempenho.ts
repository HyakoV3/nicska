// O diagnóstico de DESEMPENHO da gravação ao vivo na tela cheia: mede o que o aparelho entrega enquanto a câmera, os dois gravadores (áudio e vídeo), o detector
// e o overlay trabalham juntos, para achar o que trava. Módulo puro: o relógio, o requestAnimationFrame e os observadores entram por `DepsDoMedidor`
// (desempenhoNavegador.ts liga os do navegador), então tudo se testa sem tela. O custo por quadro é uma subtração, um contador e uma escrita numa lista de
// tamanho fixo. Mede, por FASE ("standby" = antes do apito, "correndo" = escutando): os intervalos entre quadros (média, p50, p95, p99, máximo, quantos
// passaram de 33, 50 e 100 ms); e, no total: as tarefas longas (PerformanceObserver "longtask"), os quadros descartados da prévia, os intervalos entre os
// pedaços do MediaRecorder de vídeo e o ambiente (aparelho, câmera real, preferências). O relatório é um JSON pequeno; os 10 últimos ficam no aparelho.
//
// As peças: desempenhoIntervalos.ts (a conta), desempenhoQuadros.ts e desempenhoEnergia.ts (os coletores), desempenhoMedicao.ts (uma medição, do início ao
// relatório), desempenhoLista.ts (a lista guardada e o arquivo), desempenhoLeitura.ts (a leitura para Ajustes) e desempenhoTabela.ts (a linha da tabela de
// medições). Este módulo as reexporta.
import { abrirMedicao, capturarCamera, fecharMedicao, marcarFase, type Medicao } from "./desempenhoMedicao";
import type { ContextoDoRelatorio, DepsDoMedidor, FaseDeMedicao, RelatorioDeDesempenho } from "./desempenhoTipos";

export * from "./desempenhoIntervalos";
export * from "./desempenhoTipos";
export { resumirIntervalos } from "./desempenhoQuadros";
export { MAXIMO_DE_CARACTERES, MAXIMO_DE_RELATORIOS, acrescentarRelatorio, arquivoDeRelatorios, relatoriosDoTexto } from "./desempenhoLista";
export * from "./desempenhoLeitura";
export * from "./desempenhoTabela";

/** Decide QUANDO medir; a medição em si (coletores e relatório) é de desempenhoMedicao.ts. */
export class MedidorDeDesempenho {
  private medicao: Medicao | null = null;

  constructor(private readonly d: DepsDoMedidor) {}

  get medindo(): boolean {
    return this.medicao !== null;
  }

  /** Começa a medir (na fase "standby"). Já medindo, não faz nada. */
  iniciar(contexto: ContextoDoRelatorio): void {
    if (!this.medicao) this.medicao = abrirMedicao(this.d, contexto);
  }

  /** Muda a fase: os quadros daqui em diante contam nela (o intervalo que cruza a troca conta na fase nova). Fora de uma medição, não faz nada. */
  marcarFase(fase: FaseDeMedicao): void {
    if (this.medicao) marcarFase(this.medicao, fase);
  }

  /** Guarda as configurações reais da câmera, se ela as diz (pode ser chamado à vontade; o último valor lido vale). */
  capturarCamera(): void {
    if (this.medicao) capturarCamera(this.medicao);
  }

  /** Chegou um pedaço do gravador de vídeo (o gancho do `GravadorDeVideo`): mede o intervalo para o anterior. */
  registrarPedaco(agoraMs: number = this.d.agora()): void {
    this.medicao?.pedacos.registrar(agoraMs);
  }

  /** Termina e devolve o relatório (nulo se não estava medindo). */
  parar(): RelatorioDeDesempenho | null {
    const m = this.medicao;
    if (!m) return null;
    this.medicao = null;
    return fecharMedicao(m);
  }
}
