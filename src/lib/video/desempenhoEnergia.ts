// O coletor de bateria, energia e memória do diagnóstico de desempenho (desempenho.ts): lê no início, a memória de novo ao começar a correr, e tudo no fim.
// Nada aqui derruba a medição: leitura que falha ou não existe fica nula (a memória que falha só não entra como amostra).
import type { Energia, EstadoDeBateria } from "../energia";
import { resumirMemoria, type LeituraDeMemoria } from "../memoria";
import type { DepsDoMedidor, RelatorioDeDesempenho } from "./desempenhoTipos";

/** O valor de `ler()`, ou nulo se não há leitor, se ele não diz ou se lança. */
function lerOuNulo<T>(ler: (() => T | null | undefined) | null | undefined): T | null {
  try {
    return ler?.() ?? null;
  } catch {
    return null;
  }
}

/**
 * Abre no início da medição (a câmera já está aberta: o que ela ocupou ao abrir fica fora da linha de base da memória). A bateria chega depois (`getBattery`
 * é assíncrono); se chegar com a medição já encerrada, é ignorada.
 */
export class ColetorDeEnergia {
  private readonly energiaInicio: Energia;
  private readonly memoria: LeituraDeMemoria[] = [];
  private encerrado = false;
  private correu = false;
  private bateriaInicio: EstadoDeBateria | null = null;
  private lerBateria: (() => EstadoDeBateria | null) | null = null;

  constructor(private readonly d: Pick<DepsDoMedidor, "bateria" | "energia" | "memoria">) {
    this.energiaInicio = this.lerEnergia();
    this.amostrarMemoria();
    d.bateria?.().then(this.abriuBateria, () => {});
  }

  private readonly abriuBateria = (leitor: (() => EstadoDeBateria | null) | null): void => {
    if (this.encerrado || !leitor) return;
    this.lerBateria = leitor;
    this.bateriaInicio = leitor();
  };

  private lerEnergia(): Energia {
    return lerOuNulo(this.d.energia) ?? { economia: null, termico: null };
  }

  private amostrarMemoria(): void {
    const l = lerOuNulo(this.d.memoria);
    if (l) this.memoria.push(l);
  }

  /** A tentativa começou a correr: uma amostra de memória, só na primeira vez. */
  comecouACorrer(): void {
    if (this.correu) return;
    this.correu = true;
    this.amostrarMemoria();
  }

  /** Lê o fim e devolve a parte do relatório (bateria, energia e memória, nessa ordem). */
  encerrar(): Pick<RelatorioDeDesempenho, "bateria" | "energia" | "memoria"> {
    this.encerrado = true;
    const bateriaFim = lerOuNulo(this.lerBateria);
    this.amostrarMemoria();
    const bateria = { inicio: this.bateriaInicio, fim: bateriaFim };
    const energia = { inicio: this.energiaInicio, fim: this.lerEnergia() };
    return { bateria, energia, memoria: resumirMemoria(this.memoria) };
  }
}
