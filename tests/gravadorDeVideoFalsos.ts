// Os falsos dos testes do gravador de vídeo (tests/gravadorDeVideo*.test.ts): faixas, fluxos e o MediaRecorder falsos, injetados pelas fábricas, e o banco do fake-indexeddb.
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { vi } from "vitest";
import { Armazenamento } from "../src/lib/armazenamento";
import type { FabricasDeVideo } from "../src/lib/video/fabricasDeVideo";
import { GravadorDeVideo, type LojaDeVideos, type PedidoDeVideo } from "../src/lib/video/gravadorDeVideo";
import { qualidadePadrao } from "../src/lib/video/formato";

vi.stubGlobal("IDBKeyRange", IDBKeyRange);

export class Faixa {
  parada = false;
  ouvintes: Record<string, (() => void)[]> = {};
  constructor(readonly kind: "audio" | "video") {}
  addEventListener(n: string, f: () => void) {
    (this.ouvintes[n] ??= []).push(f);
  }
  removeEventListener(n: string, f: () => void) {
    this.ouvintes[n] = (this.ouvintes[n] ?? []).filter((g) => g !== f);
  }
  emitir(n: string) {
    this.ouvintes[n]?.forEach((f) => f());
  }
  stop() {
    this.parada = true;
  }
}
export class Fluxo {
  constructor(readonly faixas: Faixa[]) {}
  getTracks() {
    return this.faixas;
  }
  getVideoTracks() {
    return this.faixas.filter((f) => f.kind === "video");
  }
  getAudioTracks() {
    return this.faixas.filter((f) => f.kind === "audio");
  }
}
export class Gravador {
  state = "inactive";
  mimeType = "video/webm;codecs=vp8,opus";
  fatia: number | undefined;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onerror: (() => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(readonly fluxo: Fluxo) {}
  start(fatia?: number) {
    this.state = "recording";
    this.fatia = fatia;
  }
  /** Como o de verdade: o último pedaço chega antes do `onstop`. */
  stop() {
    this.state = "inactive";
    queueMicrotask(() => {
      this.ondataavailable?.({ data: new Blob(["fim"]) });
      this.onstop?.();
    });
  }
  pedaco(texto: string) {
    this.ondataavailable?.({ data: new Blob([texto]) });
  }
}

export type Cenario = { formato?: string | null; temCamera?: boolean; camera?: () => Promise<Fluxo>; gravadorFalha?: boolean };

export function montar(c: Cenario = {}, loja?: LojaDeVideos) {
  const cameras: Fluxo[] = [];
  const gravadores: Gravador[] = [];
  const abrirCamera = vi.fn(async (_r: MediaStreamConstraints) => {
    const f = c.camera ? await c.camera() : new Fluxo([new Faixa("video")]);
    cameras.push(f);
    return f;
  });
  const fabricas = {
    temCamera: () => c.temCamera ?? true,
    formato: () => (c.formato === undefined ? "video/webm;codecs=vp8,opus" : c.formato),
    abrirCamera,
    compor: (faixas: Faixa[]) => new Fluxo(faixas),
    gravador: vi.fn((fluxo: Fluxo, _tipo: string) => {
      if (c.gravadorFalha) throw new Error("NotSupportedError");
      const g = new Gravador(fluxo);
      gravadores.push(g);
      return g;
    }),
  } as unknown as FabricasDeVideo;
  const banco = new Armazenamento(() => new IDBFactory());
  const v = new GravadorDeVideo(loja ?? banco, fabricas, 0);
  const microfone = new Fluxo([new Faixa("audio")]);
  const pedido: PedidoDeVideo = { id: "t1", audio: microfone as unknown as MediaStream, camera: "traseira", qualidade: qualidadePadrao() };
  return { v, banco, cameras, gravadores, abrirCamera, fabricas, microfone, pedido };
}

export const texto = async (b: Blob | null) => (b ? await b.text() : null);
export const erro = (name: string) => Object.assign(new Error(name), { name });
