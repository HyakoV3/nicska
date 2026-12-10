// A tentativa do Timer em andamento: o que ela segura (o id, as preferências, a geração que a torna vigente), a espera até o apito, a escuta e o encerramento
// que mostra o resultado. O Timer a comanda; quem sabe o que fazer em cada passo é esta classe.
import type { PrefsTimer } from "./preferencias";
import { criarColaboradores, type Colaboradores } from "./timerColaboradores";
import { agendarApito, avisarSemFalha, pararEscuta, sortearAtraso } from "./timerPartida";
import { montarResultado } from "./timerResultado";
import { TEMPO_MAXIMO_MS, type Dependencias, type Instantaneo, type MotivoDoErroDoTimer } from "./timerTipos";

type Marcas = { geracao: number; encerrando: boolean; inicioIso: string; id: string; prefs: PrefsTimer | null };

export class SessaoDoTimer {
  private readonly m: Marcas = { geracao: 0, encerrando: false, inicioIso: "", id: "", prefs: null };
  /** O que a tentativa segura, só para leitura (quem muda é a própria sessão): `geracao` muda a cada tentativa e a cada cancelamento, e o que ainda esperava uma antiga vê o número mudado e se descarta; `id` nasce no Standby para o vídeo ser guardado com ele desde o começo; `encerrando`: o encerramento ou a liberação já começou. */
  readonly tentativa: Readonly<Marcas> = this.m;
  readonly c: Colaboradores;

  /** `notificar`: chamado a cada mudança do instantâneo. `parar`: o que o Timer faz quando a agenda pede a parada (silêncio, tempo máximo, disparo). */
  constructor(
    private readonly d: Dependencias,
    notificar: (i: Instantaneo) => void,
    private readonly parar: () => Promise<void>,
  ) {
    this.c = criarColaboradores(d, notificar);
  }

  /** Abre uma tentativa nova: torna vigente uma geração nova (a anterior se descarta) e guarda as preferências, o instante e o id. Devolve a geração. */
  comecar(prefs: PrefsTimer, quando: { inicioIso: string; id: string }): number {
    Object.assign(this.m, { prefs, encerrando: false, ...quando });
    return ++this.m.geracao;
  }

  /** Torna obsoleto tudo o que ainda esperava a tentativa vigente (cancelamento ou interrupção). */
  invalidar(): void {
    this.m.geracao++;
  }

  /** Arma o serviço, sorteia o atraso, faz o aviso do Standby ("STAND BY" na tela já está) e agenda o apito; se o microfone não o ouvir a tempo (ou com fone, que nunca o ouve), o início passa a ser o instante agendado. */
  async esperarOApito(minha: number): Promise<void> {
    const prefs = this.m.prefs!;
    this.d.armarServico();
    const atrasoMs = sortearAtraso({ minMs: prefs.atrasoMinMs, maxMs: prefs.atrasoMaxMs }, this.d.sortear());
    this.c.painel.mudar({ estado: "atraso", atrasoMs });
    // O atraso de 1 a 4 s conta do FIM do aviso, como a regra pede (entre o comando e o sinal).
    const aviso = await avisarSemFalha(this.d, prefs);
    if (minha !== this.m.geracao) return;
    const agendado = await this.d.apito.agendar((aviso + atrasoMs) / 1000);
    if (minha !== this.m.geracao || !agendado) return; // cancelado enquanto o áudio iniciava
    this.c.fase.definirApito(agendado.quando, agendado.atraso);
    const { painel, fase, agenda } = this.c;
    agendarApito({ d: this.d, prefs, agenda, painel, fase, apitoEmMs: aviso + atrasoMs, aoEstimar: (zero) => this.comecarAEscutar(zero, "estimado") });
  }

  comecarAEscutar(zero: number, inicio: "detectado" | "estimado"): void {
    const antes = this.c.fase.comecar(zero);
    this.c.painel.mudar({ estado: "escutando", inicio, disparosMs: antes, zeroS: zero });
    this.c.agenda.reiniciarSilencio(this.m.prefs!.silencioMs, () => void this.parar());
    this.c.agenda.agendar(TEMPO_MAXIMO_MS, () => void this.parar());
  }

  /** Para a escuta e mostra o resultado. `incompleta`: a escuta foi cortada com tiros já feitos; entrega o que foi detectado e o áudio parcial (se o gravador ainda o tem), marcado como incompleto (a parada do gravador então pode falhar). */
  async encerrar(incompleta: boolean): Promise<void> {
    if (this.m.encerrando) return;
    this.m.encerrando = true;
    const minha = this.m.geracao;
    this.c.agenda.cancelarTudo();
    this.d.apito.cancelar();
    // O vídeo para junto (e antes) do áudio: o gravador dele pede o fim enquanto a faixa do microfone ainda está aberta.
    // Se a parada do vídeo falhar, o áudio segue: a tentativa vira resultado (sem vídeo) em vez de ficar travada em `encerrando`.
    const [, audio] = await Promise.all([this.d.video?.parar().catch(() => {}), pararEscuta(this.d, incompleta)]);
    if (minha !== this.m.geracao) return;
    this.d.desarmarServico();
    const marca = incompleta ? { incompleta } : {};
    const resultado = montarResultado({ id: this.m.id, inicioIso: this.m.inicioIso, estado: this.c.painel.atual, prefs: this.m.prefs!, audio, zero: this.c.fase.zero, ...marca });
    this.c.painel.mudar({ estado: "resultado", resultado });
  }

  /** Solta tudo o que a tentativa segura e mostra o `erro`; sem erro, volta ao início. */
  liberar(erro: MotivoDoErroDoTimer | null): void {
    this.m.encerrando = true;
    this.c.agenda.cancelarTudo();
    this.d.apito.cancelar();
    this.d.pararVibracao?.();
    void this.d.video?.cancelar();
    this.d.escuta.soltar();
    this.d.desarmarServico();
    if (erro) this.c.painel.mudar({ estado: "erro", erro });
    else this.c.painel.recomecar();
  }
}
