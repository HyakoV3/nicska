// A camada do HARDWARE da câmera, para o Diagnóstico da câmera: o que o sensor diz que faz, lido pela ponte `PonteCamera.kt` (`window.NkCamera`, que devolve um JSON
// das `CameraCharacteristics`; ler não abre a câmera nem pede permissão). Este módulo só LÊ e valida o JSON; as contas de teto de fps ficam em `cameraFisicaTeto.ts`,
// que separa "o hardware não faz 60 fps nesta resolução" de "a WebView não pede 60 fps". Tudo é opcional: sem ponte (navegador, testes) ou com ela falhando,
// `lerCamerasFisicas` dá nulo, e nada aqui lança.

import { existe, lista, objeto, positivo } from "./valoresJson";

export type Faixa = readonly [min: number, max: number];
export type TamanhoDeSaida = { largura: number; altura: number; fpsMax: number | null };
export type TamanhoRapido = { largura: number; altura: number; faixas: Faixa[] };
export type Lente = "traseira" | "frontal" | "externa" | "?";
/** Uma resolução, em pé ou deitada (as contas de teto comparam os dois sentidos). */
export type Tamanho = { largura: number; altura: number };
export type CameraFisica = {
  id: string;
  lente: Lente;
  /** `INFO_SUPPORTED_HARDWARE_LEVEL`: legacy, limited, full, nivel3, externa ou "?". */
  nivel: string;
  /** `CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES`: as faixas que o ajuste automático de exposição aceita. */
  faixasAe: Faixa[];
  /** Saídas de `SurfaceTexture` (o que a WebView usa) com o fps máximo de cada tamanho. */
  superficie: TamanhoDeSaida[];
  yuv: TamanhoDeSaida[];
  /** Sessão de alta velocidade (a WebView não usa): só para mostrar que o sensor faria mais. */
  altaVelocidade: TamanhoRapido[];
};

type Ponte = { leitura?(): string };
const ponte = (): Ponte | null => (globalThis as { NkCamera?: Ponte }).NkCamera ?? null;

const LENTES: readonly Lente[] = ["traseira", "frontal", "externa"];

/** `[min, max]` válido (números positivos, min <= max); o resto vira nulo. */
function faixaDe(x: unknown): Faixa | null {
  const [min, max] = lista(x).map(positivo);
  return min && max && min <= max ? [min, max] : null;
}

/** `[{l, a, fpsMax?}, ...]` válido; o tamanho sem lado positivo cai fora, o fps que falta fica nulo. */
function tamanhoDe(x: unknown): TamanhoDeSaida | null {
  const o = objeto(x);
  const largura = positivo(o?.l);
  const altura = positivo(o?.a);
  return largura && altura ? { largura, altura, fpsMax: positivo(o?.fpsMax) } : null;
}

const ehFaixa = (f: Faixa | null): f is Faixa => f !== null;

const faixasDe = (x: unknown): Faixa[] => lista(x).map(faixaDe).filter(ehFaixa);
const tamanhosDe = (x: unknown): TamanhoDeSaida[] => lista(x).map(tamanhoDe).filter(existe);

/** `[{l, a, faixas}, ...]` válido nos tamanhos, com as faixas que sobrarem (pode ser vazio). */
const rapidosDe = (x: unknown): TamanhoRapido[] =>
  lista(x)
    .map((t) => {
      const s = tamanhoDe(t);
      return s ? { largura: s.largura, altura: s.altura, faixas: faixasDe(objeto(t)?.faixas) } : null;
    })
    .filter(existe);

/** Uma câmera do JSON; sem id, nula. */
function cameraDe(x: unknown): CameraFisica | null {
  const o = objeto(x);
  if (!o || typeof o.id !== "string") return null;
  const lente = LENTES.find((l) => l === o.lente) ?? "?";
  const nivel = typeof o.nivel === "string" ? o.nivel : "?";
  return { id: o.id, lente, nivel, faixasAe: faixasDe(o.faixasAe), superficie: tamanhosDe(o.superficie), yuv: tamanhosDe(o.yuv), altaVelocidade: rapidosDe(o.altaVelocidade) };
}

/** As câmeras que o hardware declara; nulo sem ponte, com ela falhando ou devolvendo lixo (lista vazia é "a ponte respondeu, sem câmera"). */
export function lerCamerasFisicas(p: Ponte | null = ponte()): CameraFisica[] | null {
  if (!p) return null;
  try {
    const o = objeto(JSON.parse(p.leitura?.() ?? "null"));
    if (!o || !Array.isArray(o.cameras)) return null;
    return o.cameras.map(cameraDe).filter(existe);
  } catch {
    return null;
  }
}
