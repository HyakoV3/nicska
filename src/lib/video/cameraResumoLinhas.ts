// As linhas em texto do resumo do Diagnóstico da câmera: o que o hardware declara e o que a WebView entregou ao <video>, à faixa e ao arquivo, além da luz e dos
// pedidos recusados. A conclusão fica em `cameraResumoConclusao.ts`.
import type { CameraFisica, Tamanho } from "./cameraFisica";
import { fpsDeAltaVelocidadeNo, fpsMaximoNo } from "./cameraFisicaTeto";
import type { ResultadoDoTeste } from "./cameraTeste";
import type { Camera } from "./formato";

export type Campo = "video" | "trilha" | "arquivo";
export type Cenario = { hardware: CameraFisica | null; melhorVideo: number | null; melhorTrilha: number | null; melhorArquivo: number | null; luz: number | null; erros: number; total: number };

export const TAMANHOS: Record<720 | 1080, Tamanho> = { 720: { largura: 1280, altura: 720 }, 1080: { largura: 1920, altura: 1080 } };
const ALTURAS = [720, 1080] as const;
const SEM_PONTE = "Hardware: sem a ponte NkCamera (navegador ou APK antigo); não foi possível ler o que o sensor declara.";

export const fpsTexto = (n: number | null): string => (n === null ? "?" : `${Math.round(n)} fps`);

const textoRapido = (rapido: number | null): string => (rapido === null ? "" : ` (alta velocidade até ${fpsTexto(rapido)})`);
const textoTrilha = (fps: number | null): string => (fps === null ? "? (sem MediaStreamTrackProcessor)" : `até ${fpsTexto(fps)}`);

/** O melhor fps de um campo entre os resultados (nulo se nenhum mediu). */
export function melhor(resultados: readonly ResultadoDoTeste[], campo: Campo): number | null {
  const valores = resultados.map((r) => r[campo]?.fps).filter((x): x is number => typeof x === "number");
  return valores.length ? Math.max(...valores) : null;
}

/** A luz média da cena entre os resultados (nula se nenhum mediu). */
export function luzMedia(resultados: readonly ResultadoDoTeste[]): number | null {
  const valores = resultados.map((r) => r.luminancia).filter((x): x is number => typeof x === "number");
  return valores.length ? Math.round((valores.reduce((s, x) => s + x, 0) / valores.length) * 100) / 100 : null;
}

type LinhaDoHardware = { hardware: CameraFisica; camera: Camera; altura: 720 | 1080 };

function linhaDaAltura({ hardware, camera, altura }: LinhaDoHardware): string {
  const texto = `Hardware ${camera} (id ${hardware.id}, nível ${hardware.nivel}): ${altura}p até ${fpsTexto(fpsMaximoNo(hardware, TAMANHOS[altura]))} no pipeline normal`;
  return texto + textoRapido(fpsDeAltaVelocidadeNo(hardware, TAMANHOS[altura])) + ".";
}

/** As linhas do hardware: até quanto o pipeline normal (e a alta velocidade, à parte) vai em 720p e 1080p. */
export function linhasDoHardware(hardware: CameraFisica | null, camera: Camera): string[] {
  return hardware ? ALTURAS.map((altura) => linhaDaAltura({ hardware, camera, altura })) : [SEM_PONTE];
}

/** As linhas do que a WebView entregou, da luz e dos pedidos recusados. */
export function linhasDosTestes(c: Cenario): string[] {
  const linhas = [`720p60: o <video> apresentou até ${fpsTexto(c.melhorVideo)}; a faixa de vídeo produziu ${textoTrilha(c.melhorTrilha)}.`];
  if (c.melhorArquivo !== null) linhas.push(`Vídeo gravado: até ${fpsTexto(c.melhorArquivo)}.`);
  if (c.luz !== null) linhas.push(`Luz média da cena: ${c.luz.toFixed(2)} (0 escuro, 1 claro).`);
  if (c.erros > 0) linhas.push(`Pedidos recusados: ${c.erros} de ${c.total}.`);
  return linhas;
}
