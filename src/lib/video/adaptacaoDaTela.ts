// A adaptação à energia (A2, adaptacao.ts) ligada à tela cheia: decide AO ABRIR (lê a bateria, a economia e o térmico, como o aviso de 6 s sempre fez),
// reavalia o térmico a cada 2 s SÓ no enquadrar (depois do Começar a câmera não muda, para não trocar a câmera no meio da gravação), mostra a faixa por 6 s
// e guarda a qualidade desta gravação para o gravador (`qualidadeDaSessao`, lida por `opcoesDeVideoDoApp`). Nada é gravado em preferência.
import { abrirBateria, lerEnergia, type Energia, type EstadoDeBateria } from "../energia";
import { avisoDaTela, planoDeAdaptacao, reavaliarPlano, type AvisoDaEnergia, type EntradaDaAdaptacao, type PlanoDeAdaptacao } from "./adaptacao";
import type { Qualidade } from "./formato";

/** Quanto se espera a bateria (`getBattery` é assíncrono) antes de decidir sem ela: a câmera só abre depois da decisão. */
export const PRAZO_DA_BATERIA_MS = 500;
/** De quanto em quanto tempo o térmico é relido no enquadrar. */
export const INTERVALO_DO_TERMICO_MS = 2000;
/** Quanto tempo a faixa fica (some antes ao toque). */
export const DURACAO_DO_AVISO_MS = 6000;

/** A qualidade da gravação aberta agora (com o teto, se adaptada), ou nulo sem tela cheia aberta: só na sessão, nunca guardada. */
let qualidadeAberta: Qualidade | null = null;

/** A qualidade que o gravador deve pedir: a desta tela cheia, se há uma aberta; senão a escolhida em Ajustes. */
export const qualidadeDaSessao = (escolhida: Qualidade): Qualidade => qualidadeAberta ?? escolhida;

export type GanchosDaAdaptacao = {
  /** O plano decidido (ao abrir e, se o térmico subiu no enquadrar, de novo). */
  aoDecidir: (plano: PlanoDeAdaptacao) => void;
  /** A faixa: o aviso a mostrar, ou nulo quando ela some. */
  aoAvisar: (aviso: AvisoDaEnergia | null) => void;
  /** Ainda no enquadrar? Ao sair dele, a reavaliação para de vez. */
  enquadrando: () => boolean;
  /** A bateria e a energia (nos testes, falsas); sem elas, as do navegador e da ponte. */
  deps?: DepsDaAdaptacao;
};
export type DepsDaAdaptacao = { bateria: () => Promise<(() => EstadoDeBateria | null) | null>; energia: () => Energia };
const doNavegador: DepsDaAdaptacao = { bateria: () => abrirBateria(), energia: () => lerEnergia() };
type Base = Pick<EntradaDaAdaptacao, "adaptar" | "qualidade">;

/** Uma tela cheia aberta: a decisão, a reavaliação no enquadrar e os relógios (todos soltos ao fechar). */
class AdaptacaoDaTela {
  private vivo = true;
  private readonly relogios = new Set<ReturnType<typeof setTimeout>>();
  private vigia: ReturnType<typeof setInterval> | null = null;
  private bateria: EstadoDeBateria | null = null;
  private plano: PlanoDeAdaptacao | null = null;

  private readonly d: DepsDaAdaptacao;

  constructor(
    private readonly base: Base,
    private readonly g: GanchosDaAdaptacao,
  ) {
    this.d = g.deps ?? doNavegador;
  }

  /** Lê a bateria (no máximo `PRAZO_DA_BATERIA_MS`), decide e começa a vigiar o térmico. */
  async abrir(): Promise<void> {
    const prazo = new Promise<null>((ok) => this.relogios.add(setTimeout(ok, PRAZO_DA_BATERIA_MS, null)));
    const ler = await Promise.race([this.d.bateria().catch(() => null), prazo]);
    if (!this.vivo) return;
    this.bateria = ler?.() ?? null;
    const energia = this.d.energia();
    this.decidir(planoDeAdaptacao({ ...this.base, bateria: this.bateria, ...energia }), energia);
    this.vigia = setInterval(() => this.reavaliar(), INTERVALO_DO_TERMICO_MS);
  }

  private decidir(plano: PlanoDeAdaptacao, energia: Energia): void {
    this.plano = plano;
    qualidadeAberta = plano.qualidade;
    this.g.aoDecidir(plano);
    this.avisar(avisoDaTela(plano, { bateria: this.bateria, economia: energia.economia }));
  }

  private avisar(aviso: AvisoDaEnergia | null): void {
    if (!aviso) return;
    this.g.aoAvisar(aviso);
    this.relogios.add(setTimeout(() => this.vivo && this.g.aoAvisar(null), DURACAO_DO_AVISO_MS));
  }

  /** No enquadrar: o térmico subiu? Só passa a adaptar (nunca desfaz). Fora do enquadrar, para de vez. */
  private reavaliar(): void {
    if (!this.g.enquadrando()) return clearInterval(this.vigia ?? undefined);
    const energia = this.d.energia();
    const anterior = this.plano!;
    const novo = reavaliarPlano(anterior, { ...this.base, bateria: this.bateria, ...energia });
    if (novo !== anterior && novo.motivos.length > 0) this.decidir(novo, energia);
  }

  fechar(): void {
    this.vivo = false;
    this.relogios.forEach(clearTimeout);
    clearInterval(this.vigia ?? undefined);
    qualidadeAberta = null;
  }
}

/** Começa a adaptação desta tela cheia; devolve como encerrar (ao fechar: solta os relógios e a qualidade da sessão). */
export function abrirAdaptacao(base: Base, g: GanchosDaAdaptacao): () => void {
  const a = new AdaptacaoDaTela(base, g);
  // Uma falha inesperada não pode deixar a tela sem câmera (ela só abre com um plano): decide sem adaptar.
  a.abrir().catch(() => g.aoDecidir(planoDeAdaptacao({ ...base, bateria: null, economia: null, termico: null })));
  return () => a.fechar();
}
