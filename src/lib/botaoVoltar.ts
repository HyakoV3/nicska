/**
 * O botão (ou gesto) Voltar do Android: o que fazer a cada toque. Trazido do BibliotecaMusical (PR 802).
 *  - com histórico (inclui janela, detalhe ou tela cheia abertos, ver `navegacao.ts`): volta um passo;
 *  - sem histórico e fora da tela inicial: vai para a tela inicial;
 *  - na tela inicial com o timer ou o par time rodando: não sai, só avisa (sair perderia a tentativa);
 *  - na tela inicial: o primeiro toque avisa; o segundo, dentro da janela, sai.
 */

/** Tempo, em milissegundos, para o segundo toque valer como "sair". */
export const JANELA_PARA_SAIR_MS = 2000;

export type AcaoDoVoltar = "voltar" | "inicio" | "ocupado" | "avisar" | "sair";

export type SituacaoDoVoltar = {
  /** A WebView tem para onde voltar (`canGoBack` do Android). */
  canGoBack: boolean;
  naInicio: boolean;
  /** Timer armado ou par time rodando. */
  ocupado: boolean;
  agora: number;
  /** Quando o aviso de "toque de novo para sair" foi mostrado; `null` se não foi (ou já passou). */
  avisadoEm: number | null;
};

export function acaoDoVoltar({ canGoBack, naInicio, ocupado, agora, avisadoEm }: SituacaoDoVoltar): AcaoDoVoltar {
  if (canGoBack) return "voltar";
  if (!naInicio) return "inicio";
  if (ocupado) return "ocupado";
  return avisadoEm !== null && agora - avisadoEm <= JANELA_PARA_SAIR_MS ? "sair" : "avisar";
}
