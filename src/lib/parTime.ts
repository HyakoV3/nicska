// Par time de treino, sem microfone: a cada repetição, o atraso sorteado, o apito de partida, o apito do par e o descanso. Nada é detectado nem guardado
// (o microfone ouviria o apito do par como um tiro). Os dois apitos são agendados JUNTOS no relógio do áudio, então o intervalo entre eles não depende
// dos temporizadores da tela. Sem navegador: os apitos, o temporizador e o sorteio entram como dependências.
import { sortearAtraso } from "./timerPartida";

export type PrefsPar = { parMs: number; repeticoes: number; descansoMs: number };
export type FaseDoPar = "parado" | "espera" | "correndo" | "descanso";
export type EstadoDoPar = { fase: FaseDoPar; rep: number };

type ApitoDoPar = { agendar(emSegundos: number): Promise<unknown>; cancelar(): void };
export type DependenciasDoPar = {
  partida: ApitoDoPar;
  par: ApitoDoPar;
  /** Agenda `fn` para daqui a `ms`; devolve o cancelamento. */
  em: (ms: number, fn: () => void) => () => void;
  sortear: () => number;
  aoMudar: (e: EstadoDoPar) => void;
};
export type PedidoDoPar = PrefsPar & { atrasoMinMs: number; atrasoMaxMs: number };

/** Os dois apitos no relógio do áudio; falso se o áudio recusou (o treino para, em vez de ficar preso na espera). */
function armar(d: DependenciasDoPar, { atrasoMs, parMs }: { atrasoMs: number; parMs: number }): Promise<boolean> {
  return Promise.all([d.partida.agendar(atrasoMs / 1000), d.par.agendar((atrasoMs + parMs) / 1000)]).then(
    () => true,
    (e) => (console.warn("par time: o áudio não agendou os apitos", e), false),
  );
}

export class ParTime {
  private geracao = 0;
  private cancelamentos: (() => void)[] = [];

  constructor(private readonly d: DependenciasDoPar) {}

  /** Começa do 1º; chamar a partir de um toque (o áudio só inicia depois de um gesto). */
  iniciar(p: PedidoDoPar): Promise<void> {
    this.soltar();
    return this.repetir(p, 1);
  }

  parar(): void {
    this.soltar();
    this.d.aoMudar({ fase: "parado", rep: 0 });
  }

  private soltar(): void {
    this.geracao++;
    for (const c of this.cancelamentos) c();
    this.cancelamentos = [];
    this.d.partida.cancelar();
    this.d.par.cancelar();
  }

  private async repetir(p: PedidoDoPar, rep: number): Promise<void> {
    const minha = this.geracao;
    const atraso = sortearAtraso({ minMs: p.atrasoMinMs, maxMs: p.atrasoMaxMs }, this.d.sortear());
    this.d.aoMudar({ fase: "espera", rep });
    const armado = await armar(this.d, { atrasoMs: atraso, parMs: p.parMs });
    if (minha !== this.geracao) return;
    if (!armado) return this.parar();
    this.daquiA(atraso, () => this.d.aoMudar({ fase: "correndo", rep }));
    this.daquiA(atraso + p.parMs, () => this.fimDaRepeticao(p, rep));
  }

  private fimDaRepeticao(p: PedidoDoPar, rep: number): void {
    this.cancelamentos = [];
    if (rep >= p.repeticoes) return this.d.aoMudar({ fase: "parado", rep: 0 });
    this.d.aoMudar({ fase: "descanso", rep });
    this.daquiA(p.descansoMs, () => void this.repetir(p, rep + 1));
  }

  private daquiA(ms: number, fn: () => void): void {
    this.cancelamentos.push(this.d.em(ms, fn));
  }
}
