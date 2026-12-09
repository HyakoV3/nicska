// Detector de apito e disparos, PURO (sem navegador nem relógio): recebe amostras e devolve eventos com o NÚMERO DA AMOSTRA onde aconteceram.
// A mesma lógica serve ao AudioWorklet (tempo real, quadro a quadro) e ao reprocessamento do áudio guardado (Etapa 4). Quem usa importa de
// src/lib/detector.ts, que reúne este arquivo e a análise de um áudio inteiro.
//
// O que os áudios reais mostraram (2 vídeos de treino, 9 mm e .22, docs/calibracao.md): cada tiro sobe de repente, satura, e deixa uma cauda de
// 0,5 a 1 s (eco do estande e compressão do áudio). Limiar fixo mais tempo morto conta a cauda e o ruído dentro dela como tiros. Por isso o
// disparo é uma SUBIDA sobre o que ainda soa: o envelope tem de passar de `SUBIDA` vezes a "cauda", um máximo que decai devagar.
// O apito é um tom fixo: acha-se com Goertzel (energia na frequência dele ÷ energia total). O disparo que cai num tom é o próprio apito, não um tiro.
//
// Os números abaixo são hipóteses medidas em áudio de WhatsApp (AAC); a Etapa 1 os confirma com gravação crua do app.
// As opções moram em detectorOpcoes.ts, as contas puras em detectorSinal.ts, o histórico circular em detectorHistorico.ts e a procura do apito pelo
// tom em detectorTom.ts.
import type { Historico } from "./detectorHistorico";
import { PECAS_PADRAO, type PecasDoDetector } from "./detectorPecas";
import { inicioDoSom, type EnvelopeRms } from "./detectorSinal";
import { FRACAO_TOM, type ProcuraDoTom } from "./detectorTom";
import { OPCOES_PADRAO, pisoDeNivel, type Evento, type OpcoesDetector } from "./detectorOpcoes";

/** O envelope tem de passar de tantas vezes a cauda para contar como disparo. */
export const SUBIDA = 2.2;
/** Constante de tempo (s) com que a cauda decai. */
export const TAU_CAUDA_S = 0.06;
const JANELA_ENVELOPE_S = 0.002;
/** O envelope é comparado com a cauda de tantos segundos atrás: a cauda que acompanha o envelope amostra a amostra nunca deixaria a subida passar de 2×. */
const ATRASO_CAUDA_S = 0.004;
/** Espera (s) depois da subida para decidir se foi tom (apito) ou tiro. */
const CONFIRMACAO_S = 0.03;
const HISTORICO_S = 0.15;
const NIVEL_MINIMO_TOM = 0.01;
const JANELA_TOM_S = 0.02;
const PASSO_TOM_S = 0.0025;

type Candidato = { n: number; resolverEm: number };

/** Detector incremental: `processar(quadro)` pode receber blocos de qualquer tamanho (128 amostras no worklet). */
export class Detector {
  private readonly op: OpcoesDetector;
  private readonly piso: number;
  private readonly tamHist: number;
  private readonly tamConf: number;
  private readonly morto: number;
  private readonly decaimento: number;
  private readonly atrasoCauda: number;
  private readonly rms: EnvelopeRms;
  private readonly amostras: Historico; // histórico circular do sinal
  private readonly envelope: Historico; // histórico circular do envelope
  private readonly caudas: Historico; // histórico circular da cauda
  private readonly tom: ProcuraDoTom;
  /** O tom do apito procurado e a taxa: o que `fracaoDeTom` precisa além do trecho. */
  private readonly sintonia: { frequencia: number; taxa: number };
  private n = 0; // número de amostras já vistas
  private cauda = 0;
  private ultimoDisparo = -Infinity;
  private candidato: Candidato | null = null;
  private apitoAchado = false;

  constructor(
    readonly taxa: number,
    opcoes: Partial<OpcoesDetector> = {},
    pecas: PecasDoDetector = PECAS_PADRAO,
  ) {
    this.op = { ...OPCOES_PADRAO, ...opcoes };
    this.piso = pisoDeNivel(this.op.sensibilidade);
    this.sintonia = { frequencia: this.op.frequenciaApito, taxa };
    this.tamHist = Math.ceil(taxa * HISTORICO_S);
    this.tamConf = Math.round(taxa * CONFIRMACAO_S);
    this.morto = Math.round((taxa * this.op.tempoMortoMs) / 1000);
    this.decaimento = Math.exp(-1 / (TAU_CAUDA_S * taxa));
    this.atrasoCauda = Math.max(1, Math.round(taxa * ATRASO_CAUDA_S));
    this.rms = pecas.envelope(Math.max(1, Math.round(taxa * JANELA_ENVELOPE_S)));
    this.amostras = pecas.historico(this.tamHist);
    this.envelope = pecas.historico(this.tamHist);
    this.caudas = pecas.historico(this.tamHist);
    this.tom = pecas.tom(Math.round(taxa * JANELA_TOM_S), Math.max(1, Math.round(taxa * PASSO_TOM_S)));
  }

  /**
   * Volta a procurar o apito: o que se achou como apito não era o certo (o timer descartou-o por estar fora da janela do instante agendado: uma voz, o timer de outra
   * baia). Sem isto o detector, que só diz "apito" uma vez, calaria o apito de verdade.
   */
  reabrirApito(): void {
    this.apitoAchado = false;
    this.tom.reabrir(this.n);
  }

  /** Quantas amostras já passaram pelo detector. */
  get amostrasVistas(): number {
    return this.n;
  }

  /** Os eventos do último `processar`: sempre o mesmo array, esvaziado a cada chamada, para nada ser alocado por quantum na thread de áudio (A9). Quem chama
   * consome os eventos antes da próxima chamada. */
  private readonly eventos: Evento[] = [];

  processar(quadro: ArrayLike<number>): readonly Evento[] {
    const eventos = this.eventos;
    eventos.length = 0;
    for (let k = 0; k < quadro.length; k++) this.passo(quadro[k], eventos);
    return eventos;
  }

  private passo(v: number, eventos: Evento[]): void {
    const n = this.n;
    const env = this.rms.proximo(n, v); // envelope: RMS das últimas amostras (2 ms)
    this.amostras.gravar(n, v);
    this.envelope.gravar(n, env);
    this.subida(n, env);
    this.n = n + 1;
    if (this.candidato && this.n > this.candidato.resolverEm) this.resolverCandidato(eventos);
    // apito que sobe devagar (sem subida brusca): acha-se pelo tom
    if (this.op.esperarApito && !this.apitoAchado && this.tom.vez(this.n)) this.olharTom(eventos);
  }

  /** Subida sobre a cauda: candidato a disparo (ou ao apito). Depois a cauda acompanha o envelope, decaindo devagar. */
  private subida(n: number, env: number): void {
    const caudaAntes = n >= this.atrasoCauda ? this.caudas.em(n - this.atrasoCauda) : this.cauda;
    const subiu = !this.candidato && env > this.piso && env > SUBIDA * caudaAntes && n - this.ultimoDisparo > this.morto;
    if (subiu) this.candidato = { n, resolverEm: n + this.tamConf };
    if (subiu) this.ultimoDisparo = n;
    this.cauda = Math.max(env, this.cauda * this.decaimento);
    this.caudas.gravar(n, this.cauda);
  }

  private resolverCandidato(eventos: Evento[]): void {
    const c = this.candidato!;
    this.candidato = null;
    // início do som que sobe perto de `c.n`: volta até o envelope cair abaixo de uma fração do pico logo adiante
    const picoAte = Math.min(this.n - 1, c.n + Math.round(this.taxa * 0.005));
    const minimo = Math.max(0, this.n - this.tamHist);
    const inicio = inicioDoSom(this.envelope, { picoDe: Math.max(0, c.n - 1), picoAte, de: c.n, minimo, limite: Math.round(this.taxa * 0.006) });
    const tom = this.amostras.fracaoDeTom({ ini: Math.max(inicio, this.n - this.tamHist), fim: this.n, ...this.sintonia });
    if (tom < FRACAO_TOM) return void eventos.push({ tipo: "disparo", amostra: inicio });
    // um tom, não um tiro: é o apito (o primeiro), ou um som alheio que se ignora
    if (!this.op.esperarApito || this.apitoAchado) return;
    this.apitoAchado = true;
    eventos.push({ tipo: "apito", amostra: inicio });
  }

  private olharTom(eventos: Evento[]): void {
    const fim = this.n;
    const ini = fim - this.tom.janela;
    const nivel = Math.sqrt(this.amostras.energia(ini, fim) / this.tom.janela);
    const tom = nivel >= NIVEL_MINIMO_TOM ? this.amostras.fracaoDeTom({ ini, fim, ...this.sintonia }) : 0;
    const primeiro = this.tom.contar(fim, tom);
    if (primeiro === null) return;
    this.apitoAchado = true;
    // o início está antes da primeira janela que acertou: volta até o envelope cair (sem limite de recuo)
    const minimo = Math.max(0, this.n - this.tamHist);
    const inicio = inicioDoSom(this.envelope, { picoDe: Math.max(0, primeiro - this.tom.janela), picoAte: fim, de: fim - 1, minimo, limite: Infinity });
    eventos.push({ tipo: "apito", amostra: inicio });
    // um candidato a disparo aberto sobre este mesmo tom não é tiro
    this.candidato = null;
  }
}
