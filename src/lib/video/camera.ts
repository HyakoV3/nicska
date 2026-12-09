// Abrir a câmera pedindo uma qualidade, com recuo: o 4K (2160p) é opção avançada e nem todo aparelho o entrega. `ideal` no getUserMedia não falha por falta de 4K (a câmera
// entrega o que tem), então o recuo tem dois casos: (1) o pedido de 4K FALHA por limite do aparelho (não por permissão) e tenta de novo em 1080p30; (2) abriu, mas com
// menos que 4K: segue com o que veio e `entregue` diz a qualidade real (o bitrate segue ela). `recuou` é o que a tela avisa; nunca falha por causa disso.
// O fps (A3): cada pedido vai primeiro com o mínimo de 0,8x do fps; se falhar por restrição ou limite do aparelho, vai de novo só com o ideal (o pedido de antes).
// Aberta, `fpsConfigurado` é o `getSettings().frameRate` e `fpsAbaixo` diz se veio abaixo de 0,8x do pedido (a tela mostra uma faixa).
import { motivoDaCamera } from "./fabricasDeVideo";
import { ladoMenorDoFluxo, qualidadeEntregue, restricoesDaCamera, type Camera, type Qualidade } from "./formato";
import { fpsAbaixoDoPedido, fpsDoFluxo } from "./fpsDaCamera";

export type CameraAberta = { fluxo: MediaStream; pedida: Qualidade; entregue: Qualidade; recuou: boolean; fpsConfigurado: number | null; fpsAbaixo: boolean };
type Abrir = (r: MediaStreamConstraints) => Promise<MediaStream>;

/** A qualidade para onde o 4K recua. */
export const QUALIDADE_DO_RECUO: Qualidade = { altura: 1080, fps: 30 };

/** Falha do aparelho (câmera ocupada, limite, restrição não atendida) recua; permissão negada, sem câmera ou tempo esgotado, não. */
const podeRecuar = (e: unknown): boolean => (motivoDaCamera(e) === "falhou" && (e as { name?: unknown } | null)?.name !== "TimeoutError") || (typeof e === "object" && e !== null && (e as { name?: unknown }).name === "OverconstrainedError");

/** Quem abre a `camera` numa qualidade com o fps mínimo; se o aparelho não atende (restrição ou limite), abre de novo só com o ideal. */
const comFps = (abrir: Abrir, camera: Camera) => async (q: Qualidade): Promise<MediaStream> => {
  try {
    return await abrir(restricoesDaCamera(camera, q, true));
  } catch (e) {
    if (!podeRecuar(e)) throw e;
    return abrir(restricoesDaCamera(camera, q));
  }
};

export async function abrirCameraComRecuo(abrir: (r: MediaStreamConstraints) => Promise<MediaStream>, camera: Camera, pedida: Qualidade): Promise<CameraAberta> {
  const abrirComFps = comFps(abrir, camera);
  let fluxo: MediaStream;
  let usada = pedida;
  try {
    fluxo = await abrirComFps(pedida);
  } catch (e) {
    // Só o 4K recua, e só por falha do aparelho: permissão negada ou câmera inexistente valem como estão.
    if (pedida.altura !== 2160 || !podeRecuar(e)) throw e;
    usada = QUALIDADE_DO_RECUO;
    fluxo = await abrirComFps(usada);
  }
  const entregue = qualidadeEntregue(usada, ladoMenorDoFluxo(fluxo));
  const fpsConfigurado = fpsDoFluxo(fluxo);
  return { fluxo, pedida, entregue, recuou: entregue.altura < pedida.altura, fpsConfigurado, fpsAbaixo: fpsAbaixoDoPedido(usada.fps, fpsConfigurado) };
}
