// A conclusão provável do resumo do Diagnóstico da câmera, da causa mais definitiva para a mais incerta: todos os pedidos recusados, sem a ponte, hardware limitado, cena
// escura, limite do gravador, limite da apresentação da WebView, limite do pipeline da WebView e, por fim, quando deu tudo certo.
import { fpsMaximoNo } from "./cameraFisicaTeto";
import { fpsTexto, TAMANHOS, type Cenario } from "./cameraResumoLinhas";

const semPonte = (c: Cenario): string | null => (c.hardware ? null : "Sem a ponte NkCamera, não dá para separar hardware de WebView: rode o diagnóstico no APK do Android.");

const hardwareCurto = (c: Cenario): string | null => {
  const teto = c.hardware ? fpsMaximoNo(c.hardware, TAMANHOS[720]) : null;
  return teto !== null && teto < 55 ? `O hardware declara no máximo ${fpsTexto(teto)} em 720p no pipeline normal: a WebView não tem como entregar 60. A saída seria a sessão de alta velocidade, que a WebView não usa.` : null;
};

const luzFraca = (c: Cenario): string | null =>
  c.luz !== null && c.luz < 0.15 ? `A cena estava escura (luz média ${c.luz.toFixed(2)}): o ajuste automático de exposição pode ter derrubado o fps. Repita com bastante luz antes de concluir.` : null;

const todosFalharam = (c: Cenario): string | null => (c.total > 0 && c.erros === c.total ? "Todos os pedidos falharam: veja o erro de cada linha (permissão, câmera ocupada ou restrição não atendida)." : null);

const arquivoCurto = (c: Cenario): string | null =>
  c.melhorArquivo !== null && c.melhorArquivo < 45 && (c.melhorVideo ?? 0) >= 55 ? `A prévia chegou a ${fpsTexto(c.melhorVideo)}, mas o vídeo gravado sai a ${fpsTexto(c.melhorArquivo)}: o limite está no gravador/codificador, não na câmera.` : null;

const apresentacaoCurta = (c: Cenario): string | null =>
  c.melhorTrilha !== null && c.melhorTrilha >= 55 && (c.melhorVideo ?? 0) < 45 ? `A câmera produz ${fpsTexto(c.melhorTrilha)} na faixa, mas o <video> só apresenta ${fpsTexto(c.melhorVideo)}: o gargalo é a apresentação da WebView, não o sensor.` : null;

const trilhaCurta = (c: Cenario): string | null => {
  const teto = c.hardware ? fpsMaximoNo(c.hardware, TAMANHOS[720]) : null;
  const curto = (c.melhorTrilha ?? c.melhorVideo ?? 0) < 45;
  return teto !== null && teto >= 55 && curto ? `O hardware declara ${fpsTexto(teto)}, mas o pipeline da WebView não passou de ${fpsTexto(c.melhorTrilha ?? c.melhorVideo)}: o limite está no pedido/pipeline da WebView (ou na exposição, se a cena não estava clara).` : null;
};

const entregouTudo = (c: Cenario): string | null =>
  (c.melhorVideo ?? 0) >= 55 ? `Nesta rodada a WebView entregou ${fpsTexto(c.melhorVideo)} em 720p60: o problema original pode depender da cena (luz, economia de energia) ou do resto do app durante a gravação.` : null;

/** A conclusão provável, da causa mais definitiva para a mais incerta. */
export const conclusaoDe = (c: Cenario): string =>
  todosFalharam(c) ?? semPonte(c) ?? hardwareCurto(c) ?? luzFraca(c) ?? arquivoCurto(c) ?? apresentacaoCurta(c) ?? trilhaCurta(c) ?? entregouTudo(c) ?? "Resultado inconclusivo: veja a tabela de pedidos e repita com mais luz e com o Laboratório no padrão.";
