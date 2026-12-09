// O apito de início: um tom curto e fixo, agendado no relógio do áudio. Tem o seu PRÓPRIO `AudioContext`, criado no toque da pessoa (o áudio só
// inicia depois de um gesto). O instante zero da tentativa NÃO é o agendado: é o início do apito como o microfone o ouviu (docs/roadmap, seção 5),
// o que anula a latência de saída. Frequência e duração são hipóteses até a Etapa 1 (docs/calibracao.md).

import { DURACAO_AVISO, DURACAO_PADRAO, FREQUENCIA_AVISO, FREQUENCIA_PADRAO, GANHO, GANHO_AVISO, FOLGA_DEPOIS_DA_VOZ_MS, atrasoDeSaida, decodificarVoz, montarTom, saturador, soltarFonte, vozEmbutida, type Tom } from "./apitoSom";

export { DURACAO_AVISO, DURACAO_PADRAO, FOLGA_DEPOIS_DA_VOZ_MS, FREQUENCIA_AVISO, FREQUENCIA_PADRAO, SATURACAO, atrasoDeSaida, curvaDeSaturacao, type Tom } from "./apitoSom";

export type OpcoesApito = {
  /** Entrega os bytes da voz do Standby (o arquivo embutido, `?url`); um falso nos testes. */
  voz?: () => Promise<ArrayBuffer>;
  /** Cria (ou entrega) o contexto de áudio; um falso nos testes. */
  contexto?: () => AudioContext;
  /**
   * O contexto é de outra peça (a escuta do timer): o apito agenda nele, para o instante agendado e os eventos do detector terem o mesmo relógio,
   * e NÃO o fecha. Sem isto o apito cria o seu próprio contexto, no toque, e o fecha ao terminar.
   */
  compartilhado?: boolean;
};

export class Apito {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  /** Muda a cada `agendar()`, `cancelar()` e `fechar()`: um `agendar()` que ainda esperava o áudio e vê o número mudado já não vale. */
  private geracao = 0;

  constructor(private readonly opcoes: OpcoesApito = {}) {}

  /** Há um apito agendado ou soando? */
  get ativo(): boolean {
    return this.osc !== null;
  }

  /** Prepara o contexto (chamar no toque em "Standby"). */
  async preparar(): Promise<void> {
    if (!this.ctx || this.ctx.state === "closed" || this.opcoes.compartilhado) this.ctx = (this.opcoes.contexto ?? (() => new AudioContext()))();
    await this.ctx.resume();
  }

  /**
   * Agenda o apito para daqui a `emSegundos` (no relógio do áudio). Devolve o instante agendado (`currentTime`) e a latência de saída, para
   * estimar o início quando o microfone não ouvir o apito; ou null se foi cancelado enquanto esperava.
   */
  async agendar(emSegundos: number, tom: Partial<Tom> = {}): Promise<{ quando: number; atraso: number } | null> {
    const minha = ++this.geracao;
    await this.preparar();
    const ctx = this.ctx;
    if (!ctx || minha !== this.geracao) return null;
    this.parar();
    const quando = ctx.currentTime + Math.max(0, emSegundos);
    const { frequencia = FREQUENCIA_PADRAO, duracao = DURACAO_PADRAO } = tom;
    // subida de 2 ms: sem estalo, mas ainda um início nítido para o detector
    const { osc, env } = montarTom(ctx, { frequencia, duracao, quando, ganho: GANHO, subida: 0.002, descida: 0.005 });
    // senoide → saturador (quase quadrada, bem mais forte) → envelope com subida e descida curtas → saída
    osc.connect(saturador(ctx)).connect(env).connect(ctx.destination);
    osc.onended = () => {
      if (this.osc === osc) this.osc = null;
    };
    osc.start(quando);
    osc.stop(quando + duracao + 0.01);
    this.osc = osc;
    return { quando, atraso: atrasoDeSaida(ctx) };
  }

  /**
   * Um bipe curto AGORA, para avisar que o Standby começou. Tom e duração diferentes do apito de propósito (1000 Hz, longe de 2700 Hz e das harmônicas dele): o
   * detector não o confunde com o apito, e quem ouve não o toma pelo sinal de partida (por isso é opcional e vem desligado). Devolve a duração (ms).
   */
  async avisar(frequencia = FREQUENCIA_AVISO, duracao = DURACAO_AVISO): Promise<number> {
    await this.preparar();
    const ctx = this.ctx;
    if (!ctx) return 0;
    const agora = ctx.currentTime;
    const { osc, env } = montarTom(ctx, { frequencia, duracao, quando: agora, ganho: GANHO_AVISO, subida: 0.005, descida: 0.01 });
    osc.connect(env).connect(ctx.destination);
    osc.onended = () => osc.disconnect();
    osc.start(agora);
    osc.stop(agora + duracao + 0.01);
    return Math.round(duracao * 1000);
  }

  private bufferDaVoz: AudioBuffer | null = null;

  /**
   * Fala "Standing by" AGORA e devolve quanto tempo o aviso dura (ms): a voz mais a folga. A voz é um arquivo curto embutido no app (gerado por voz neural, tratado em
   * `tools/recortar-voz.py`), decodificado uma vez e guardado. Se não der para carregar ou decodificar, devolve 0 e o Standby segue sem voz (a tela e a vibração valem).
   */
  async falar(): Promise<number> {
    await this.preparar();
    const ctx = this.ctx;
    if (!ctx) return 0;
    const buffer = (this.bufferDaVoz ??= await decodificarVoz(ctx, this.opcoes.voz ?? vozEmbutida));
    if (!buffer) return 0;
    const fonte = ctx.createBufferSource();
    fonte.buffer = buffer;
    fonte.connect(ctx.destination);
    fonte.onended = () => fonte.disconnect();
    fonte.start();
    this.voz = fonte;
    return Math.round(buffer.duration * 1000) + FOLGA_DEPOIS_DA_VOZ_MS;
  }

  private voz: AudioBufferSourceNode | null = null;

  /** O instante atual do relógio do áudio (s), ou null sem contexto. */
  agora(): number | null {
    return this.ctx?.currentTime ?? null;
  }

  /** Cancela o apito agendado ou soando, e a voz do Standby se ainda fala. */
  cancelar(): void {
    this.geracao++;
    this.parar();
    const voz = this.voz;
    this.voz = null;
    soltarFonte(voz);
  }

  /** Cancela e devolve o áudio ao aparelho. */
  fechar(): void {
    this.cancelar();
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx && ctx.state !== "closed" && !this.opcoes.compartilhado) void ctx.close().catch(() => {});
  }

  private parar(): void {
    const osc = this.osc;
    this.osc = null;
    soltarFonte(osc);
  }
}
