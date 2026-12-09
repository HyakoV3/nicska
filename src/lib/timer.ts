// A máquina de estados do timer: parado → preparando ("Standby") → atraso → apito → escutando → resultado, com cancelar em qualquer ponto.
// Sem navegador nem relógio de verdade: a escuta, o apito, o serviço Android e os temporizadores entram como dependências, e os testes usam falsos.
//
// O instante zero da tentativa é o início do apito COMO O MICROFONE O OUVIU (anula a latência de saída). Se o apito não foi ouvido (com fone, ou
// abafado), usa-se o instante agendado mais a latência de saída e marca-se `inicio: "estimado"`.
//
// Os tipos e constantes estão em timerTipos.ts (reexportados aqui); a fase de escuta, os temporizadores e a montagem do resultado, em colaboradores.
// A tentativa em andamento (espera do apito, escuta, encerramento) é a SessaoDoTimer (timerSessao.ts): o Timer só a comanda.
import type { PrefsTimer } from "./preferencias";
import type { Agenda } from "./timerAgenda";
import type { Acao, FaseDeEscuta } from "./timerFase";
import type { Painel } from "./timerPainel";
import { abrirMicrofoneECamera } from "./timerPartida";
import { SessaoDoTimer } from "./timerSessao";
import type { Dependencias, Instantaneo, OpcoesDeVideo } from "./timerTipos";

export * from "./timerTipos";
export { sortearAtraso } from "./timerPartida";

export class Timer {
  /** Chamado a cada mudança, com uma cópia do estado (a tela guarda no `$state`). */
  aoMudar: ((i: Instantaneo) => void) | null = null;

  private readonly agenda: Agenda;
  private readonly fase: FaseDeEscuta;
  private readonly painel: Painel;
  private readonly sessao: SessaoDoTimer;
  /** O que fazer com cada ação que a fase de escuta devolve para um evento. */
  private readonly acoes = {
    reabrir: () => this.d.escuta.reabrirApito?.(), // não é o nosso apito: o detector continua procurando o verdadeiro
    comecar: (a: { tempo: number }) => this.sessao.comecarAEscutar(a.tempo, "detectado"),
    /** O microfone ou o áudio foram tirados do app (ligação, outro app): a tentativa em andamento termina com erro. */
    interromper: () => {
      if (!this.ocupado) return;
      // Com tiros já detectados, vale o que há: o resultado sai marcado como incompleto (CONS-023). Antes da escuta ou sem tiros, não há o que guardar: é erro.
      if (this.painel.atual.estado === "escutando" && this.painel.atual.disparosMs.length > 0) return void this.sessao.encerrar(true);
      this.sessao.geracao++;
      this.sessao.liberar("audio_perdido");
    },
    disparo: (a: { ms: number }) => {
      this.painel.mudar({ disparosMs: [...this.painel.atual.disparosMs, a.ms] });
      this.agenda.reiniciarSilencio(this.sessao.prefs!.silencioMs, () => void this.parar());
    },
  };

  /** A tentativa `minha` ainda é a vigente (não foi cancelada nem substituída)? */
  private readonly ehVigente = (minha: number) => minha === this.sessao.geracao;

  /** Executa a ação que a fase de escuta devolveu para um evento (nenhuma, se a fase o ignora). */
  private readonly despachar = (a: Acao) => a && (this.acoes[a.acao] as (x: typeof a) => void)(a);

  constructor(private readonly d: Dependencias) {
    this.sessao = new SessaoDoTimer(d, (i) => this.aoMudar?.(i), () => this.parar());
    ({ agenda: this.agenda, fase: this.fase, painel: this.painel } = this.sessao.c);
    d.escuta.aoEvento = (e) => this.despachar(this.sessao.encerrando ? null : this.fase.classificar(e, this.painel.atual.estado));
    d.escuta.aoInterromper = this.acoes.interromper;
  }

  get instantaneo(): Instantaneo {
    return this.painel.atual;
  }

  /** Há uma tentativa em andamento (do Standby ao fim da escuta)? */
  get ocupado(): boolean {
    return ["preparando", "atraso", "apito", "escutando"].includes(this.painel.atual.estado);
  }

  /**
   * O botão grande: começa uma tentativa. Chamar a partir de um toque (o áudio só inicia depois de um gesto). Com `video`, grava também o vídeo
   * (a câmera abre depois do microfone; se falhar, segue só com áudio e `semVideo` diz por quê). Um vídeo da tentativa anterior não salvo é apagado.
   */
  async iniciar(prefs: PrefsTimer, video: OpcoesDeVideo | null = null): Promise<void> {
    if (this.ocupado) return;
    const s = this.sessao;
    const minha = ++s.geracao;
    s.prefs = prefs;
    this.fase.reiniciar();
    s.encerrando = false;
    this.agenda.cancelarTudo();
    void this.d.video?.cancelar();
    const fone = this.d.foneConectado();
    s.inicioIso = this.d.agoraIso();
    s.id = this.d.novoId();
    this.painel.recomecar({ estado: "preparando", avisoDeFone: fone });
    const erro = await abrirMicrofoneECamera(this.d, { prefs, fone, minha, vigente: this.ehVigente, id: s.id, video, painel: this.painel });
    if (erro === "obsoleta") return;
    if (erro) return s.liberar(erro);
    await s.esperarOApito(minha);
  }

  /** O botão "Parar": na escuta, encerra e mostra o resultado; antes dela, é o mesmo que cancelar. */
  async parar(): Promise<void> {
    if (this.painel.atual.estado !== "escutando") return this.cancelar();
    return this.sessao.encerrar(false);
  }

  /** Cancela a tentativa em qualquer ponto: nada é guardado e o microfone volta ao aparelho. */
  cancelar(): void {
    this.sessao.geracao++;
    this.sessao.liberar(null);
  }

  /** Fecha o resultado e volta ao início. */
  descartar(): void {
    const e = this.painel.atual.estado;
    if (e === "resultado" || e === "erro") this.cancelar();
  }
}
