// Liga o Voltar do Android à navegação do app: a regra de cada toque está em `botaoVoltar.ts`; aqui ficam o aviso na tela e o registro no Tauri.
import { goto } from "$app/navigation";
import { JANELA_PARA_SAIR_MS, acaoDoVoltar, type AcaoDoVoltar } from "./botaoVoltar";

/** O Timer (pelo cartão do par time) diz aqui se há Standby, escuta ou par time em andamento. */
export const timerEmUso = { agora: false };

class BotaoVoltar {
  /** A chave do aviso na tela, ou `null`. */
  aviso = $state<"voltar.sair_aviso" | "voltar.pare_antes" | null>(null);
  private avisadoEm: number | null = null;
  private relogio: ReturnType<typeof setTimeout> | undefined;

  private esconder() {
    this.aviso = null;
    this.avisadoEm = null;
    clearTimeout(this.relogio);
  }

  private mostrar(aviso: NonNullable<BotaoVoltar["aviso"]>) {
    this.esconder();
    this.aviso = aviso;
    this.relogio = setTimeout(() => this.esconder(), JANELA_PARA_SAIR_MS);
  }

  private avisarSaida() {
    this.mostrar("voltar.sair_aviso");
    this.avisadoEm = Date.now();
  }

  private acoes(sair: () => void): Record<AcaoDoVoltar, () => void> {
    return {
      voltar: () => history.back(),
      inicio: () => void goto("/", { replaceState: true }),
      ocupado: () => this.mostrar("voltar.pare_antes"),
      avisar: () => this.avisarSaida(),
      sair,
    };
  }

  /** Um toque no Voltar. `sair` é injetado para o teste não fechar nada. */
  aoVoltar(canGoBack: boolean, sair: () => void) {
    const acao = acaoDoVoltar({ canGoBack, naInicio: location.pathname === "/", ocupado: timerEmUso.agora, agora: Date.now(), avisadoEm: this.avisadoEm });
    // Qualquer passo que não seja um aviso limpa o aviso que estiver na tela (os avisos limpam sozinhos ao mostrar o seu).
    this.esconder();
    this.acoes(sair)[acao]();
  }

  /**
   * Registra o Voltar no Tauri (só existe no Android; fora dele o registro falha e nada muda). Registrar tira o comportamento padrão, então todo toque passa por aqui.
   * Devolve a função que desfaz o registro.
   */
  async ligar(): Promise<() => void> {
    try {
      const { onBackButtonPress, exit } = await import("@tauri-apps/api/app");
      // Falha ao soltar (já solto pela recusa da saída, por exemplo) não tem o que tratar.
      const soltar = () => void ouvinte.unregister().catch(() => {});
      const ouvinte = await onBackButtonPress(({ canGoBack }) =>
        // Se o Tauri recusar a saída, solta o Voltar: o padrão do sistema fecha o app em vez de deixar a pessoa presa.
        this.aoVoltar(canGoBack, () => void exit(0).catch(soltar)),
      );
      return soltar;
    } catch {
      return () => {};
    }
  }
}

export const botaoVoltar = new BotaoVoltar();
