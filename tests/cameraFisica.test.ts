import { describe, expect, it } from "vitest";
import { lerCamerasFisicas, type CameraFisica, type Tamanho } from "../src/lib/video/cameraFisica";
import { cameraDaLente, faixasQueChegamA, fpsDeAltaVelocidadeNo, fpsMaximoDoAe, fpsMaximoDoTamanho, fpsMaximoNo } from "../src/lib/video/cameraFisicaTeto";

// O JSON de exemplo como a PonteCamera.kt devolve: uma traseira que faz 60 fps em 720p no pipeline normal, mas só 30 em 1080p, e uma frontal só a 30.
const EXEMPLO = {
  cameras: [
    {
      id: "0",
      lente: "traseira",
      nivel: "nivel3",
      faixasAe: [[15, 30], [30, 30], [30, 60], [60, 60]],
      superficie: [{ l: 1920, a: 1080, fpsMax: 30 }, { l: 1280, a: 720, fpsMax: 60 }, { l: 640, a: 480, fpsMax: 60 }],
      yuv: [{ l: 1920, a: 1080, fpsMax: 30 }, { l: 3840, a: 2160, fpsMax: 30 }],
      altaVelocidade: [{ l: 1280, a: 720, faixas: [[120, 120], [240, 240], [30, 240]] }],
    },
    { id: "1", lente: "frontal", nivel: "limited", faixasAe: [[15, 30], [30, 30]], superficie: [{ l: 1280, a: 720, fpsMax: 30 }], yuv: [], altaVelocidade: [] },
  ],
};
const ponteCom = (o: unknown) => ({ leitura: () => (typeof o === "string" ? o : JSON.stringify(o)) });
const cameras = (): CameraFisica[] => lerCamerasFisicas(ponteCom(EXEMPLO))!;
const traseira = () => cameras()[0]!;
const camera = (o: Partial<CameraFisica> = {}): CameraFisica => ({ id: "0", lente: "traseira", nivel: "?", faixasAe: [], superficie: [], yuv: [], altaVelocidade: [], ...o });
const tamanho = (largura: number, altura: number): Tamanho => ({ largura, altura });

describe("lerCamerasFisicas", () => {
  it("lê o JSON da ponte", () => {
    const [t, f] = cameras();
    expect(t).toMatchObject({ id: "0", lente: "traseira", nivel: "nivel3" });
    expect(t!.faixasAe).toEqual([[15, 30], [30, 30], [30, 60], [60, 60]]);
    expect(t!.superficie[1]).toEqual({ largura: 1280, altura: 720, fpsMax: 60 });
    expect(t!.altaVelocidade).toEqual([{ largura: 1280, altura: 720, faixas: [[120, 120], [240, 240], [30, 240]] }]);
    expect(f).toMatchObject({ id: "1", lente: "frontal", nivel: "limited" });
  });
  it("sem ponte, com ela falhando ou devolvendo lixo: nulo, sem lançar", () => {
    expect(lerCamerasFisicas(null)).toBeNull();
    for (const bruto of ["{}", "texto", "null", "[1]", "", '{"cameras":3}']) expect(lerCamerasFisicas(ponteCom(bruto))).toBeNull();
    expect(lerCamerasFisicas({ leitura: () => { throw new Error("x"); } })).toBeNull();
    expect(lerCamerasFisicas({})).toBeNull();
  });
  it("a ponte respondeu sem câmera: lista vazia (não é o mesmo que sem ponte)", () => {
    expect(lerCamerasFisicas(ponteCom({ cameras: [] }))).toEqual([]);
  });
  it("campo errado cai fora sem derrubar o resto", () => {
    const lixo = { cameras: [{ id: 7 }, { id: "2", lente: "lateral", nivel: 3, faixasAe: [[30, 15], [0, 30], [24, 30], "x"], superficie: [{ l: 0, a: 720 }, { l: 1280, a: 720 }, 5], altaVelocidade: [{ l: "x" }, { l: 640, a: 480 }] }] };
    expect(lerCamerasFisicas(ponteCom(lixo))).toEqual([
      { id: "2", lente: "?", nivel: "?", faixasAe: [[24, 30]], superficie: [{ largura: 1280, altura: 720, fpsMax: null }], yuv: [], altaVelocidade: [{ largura: 640, altura: 480, faixas: [] }] },
    ]);
  });
});

describe("fpsMaximoNo: o teto do pipeline normal", () => {
  it.each([
    [1280, 720, 60],
    [720, 1280, 60], // em pé
    [640, 480, 60],
    [1920, 1080, 30],
    [3840, 2160, 30], // só nas saídas YUV
  ])("traseira de exemplo em %ix%i: %i fps", (l, a, fps) => {
    expect(fpsMaximoNo(traseira(), tamanho(l, a))).toBe(fps);
  });
  it.each<[string, Partial<CameraFisica>, number | null]>([
    ["o AE só vai a 30, mesmo com o tamanho a 60", { faixasAe: [[15, 30], [30, 30]], superficie: [{ largura: 1280, altura: 720, fpsMax: 60 }] }, 30],
    ["o tamanho só vai a 30, mesmo com o AE a 60", { faixasAe: [[60, 60]], superficie: [{ largura: 1280, altura: 720, fpsMax: 30 }] }, 30],
    ["só o AE conhecido", { faixasAe: [[30, 60]] }, 60],
    ["só o tamanho conhecido", { superficie: [{ largura: 1280, altura: 720, fpsMax: 60 }] }, 60],
    ["tamanho sem fps e sem AE", { superficie: [{ largura: 1280, altura: 720, fpsMax: null }] }, null],
    ["nada", {}, null],
  ])("%s", (_, o, esperado) => {
    expect(fpsMaximoNo(camera(o), tamanho(1280, 720))).toBe(esperado);
  });
});

describe("as outras contas", () => {
  it("fpsMaximoDoAe e fpsMaximoDoTamanho", () => {
    expect(fpsMaximoDoAe(traseira())).toBe(60);
    expect(fpsMaximoDoAe(camera())).toBeNull();
    expect(fpsMaximoDoTamanho(traseira(), tamanho(1280, 720))).toBe(60);
    expect(fpsMaximoDoTamanho(traseira(), tamanho(800, 600))).toBeNull();
  });
  it("alta velocidade só onde há", () => {
    expect(fpsDeAltaVelocidadeNo(traseira(), tamanho(1280, 720))).toBe(240);
    expect(fpsDeAltaVelocidadeNo(traseira(), tamanho(1920, 1080))).toBeNull();
    expect(fpsDeAltaVelocidadeNo(cameras()[1]!, tamanho(1280, 720))).toBeNull();
  });
  it("a câmera de cada lente e as faixas que chegam a um fps", () => {
    expect(cameraDaLente(cameras(), "frontal")?.id).toBe("1");
    expect(cameraDaLente(cameras(), "externa")).toBeNull();
    expect(faixasQueChegamA(traseira(), 60)).toEqual([[30, 60], [60, 60]]);
    expect(faixasQueChegamA(cameras()[1]!, 60)).toEqual([]);
  });
});

describe("R10, R11 e R14: a leitura do hardware", () => {
  it("R10: tamanho que a câmera não oferece não herda o teto do AE (3840x2160 fora das listas, AE a 60)", () => {
    const c = camera({ faixasAe: [[60, 60]], superficie: [{ largura: 1280, altura: 720, fpsMax: 60 }], yuv: [{ largura: 1920, altura: 1080, fpsMax: 30 }] });
    expect(fpsMaximoNo(c, tamanho(3840, 2160))).toBeNull();
    expect(fpsMaximoNo(c, tamanho(1280, 720))).toBe(60);
  });
  it("R10: tamanho que existe sem fps usa o AE, e câmera sem lista de tamanhos também", () => {
    expect(fpsMaximoNo(camera({ faixasAe: [[30, 60]], superficie: [{ largura: 1280, altura: 720, fpsMax: null }] }), tamanho(1280, 720))).toBe(60);
    expect(fpsMaximoNo(camera({ faixasAe: [[30, 60]] }), tamanho(3840, 2160))).toBe(60);
  });
  it("R11: superfície sem fps cai para o YUV do mesmo tamanho", () => {
    const c = camera({ superficie: [{ largura: 1280, altura: 720, fpsMax: null }], yuv: [{ largura: 1280, altura: 720, fpsMax: 30 }] });
    expect(fpsMaximoDoTamanho(c, tamanho(1280, 720))).toBe(30);
  });
  it("R14: com várias traseiras, escolhe a de mais tamanhos (a lógica), não a primeira", () => {
    const tele = camera({ id: "2", superficie: [{ largura: 1280, altura: 720, fpsMax: 30 }] });
    const logica = camera({ id: "0", superficie: [{ largura: 1280, altura: 720, fpsMax: 60 }, { largura: 1920, altura: 1080, fpsMax: 30 }] });
    const ultra = camera({ id: "3", superficie: [{ largura: 640, altura: 480, fpsMax: 30 }] });
    expect(cameraDaLente([tele, logica, ultra], "traseira")?.id).toBe("0");
    expect(cameraDaLente([tele, ultra], "traseira")?.id).toBe("2");
  });
});
