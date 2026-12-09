// O navegador falso dos testes da escuta (tests/escuta.test.ts): AudioContext, getUserMedia, AudioWorkletNode e MediaRecorder controláveis.
// `pedido` (a permissão do microfone) e `modulo` (o carregamento do worklet) são promessas que o teste resolve na hora que quer; `trocarPedido`
// e `trocarModulo` põem uma nova, ainda pendente. `instalarNavegadorFalso` registra o beforeEach/afterEach que zera tudo.
import { afterEach, beforeEach, vi } from "vitest";

export function adiavel<T>() {
  let ok!: (v: T) => void;
  let falha!: (e: unknown) => void;
  const promessa = new Promise<T>((a, b) => ((ok = a), (falha = b)));
  return { promessa, ok, falha };
}

export class Trilha {
  parada = false;
  ouvintes: Record<string, (() => void)[]> = {};
  settings: Record<string, unknown> = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
  getSettings() {
    return this.settings;
  }
  addEventListener(n: string, f: () => void) {
    (this.ouvintes[n] ??= []).push(f);
  }
  emitir(n: string) {
    this.ouvintes[n]?.forEach((f) => f());
  }
  stop() {
    this.parada = true;
  }
}
export class Fluxo {
  trilha = new Trilha();
  getAudioTracks() {
    return [this.trilha];
  }
  getTracks() {
    return [this.trilha];
  }
}

export const contextos: Contexto[] = [];
export let modulo = adiavel<void>();
export class Contexto {
  state = "suspended";
  sampleRate = 48000;
  currentTime = 1.5;
  onstatechange: (() => void) | null = null;
  destination = {};
  fechado = false;
  audioWorklet = { addModule: vi.fn(() => modulo.promessa) };
  constructor() {
    contextos.push(this);
  }
  resume() {
    if (this.fechado) return Promise.reject(new Error("fechado"));
    this.state = "running";
    return Promise.resolve();
  }
  close() {
    this.fechado = true;
    this.state = "closed";
    return Promise.resolve();
  }
  createGain() {
    return { gain: { value: 1 }, connect: (x: unknown) => x };
  }
  createMediaStreamSource() {
    return { connect: (no: { connect: (x: unknown) => unknown }) => no };
  }
}

export const nos: No[] = [];
export class No {
  mensagens: unknown[] = [];
  desconectado = false;
  port = { onmessage: null as ((e: { data: unknown }) => void) | null, postMessage: (m: unknown) => this.mensagens.push(m) };
  constructor() {
    nos.push(this);
  }
  connect(x: unknown) {
    return { connect: () => x };
  }
  disconnect() {
    this.desconectado = true;
  }
}

export const gravadores: Gravador[] = [];
export class Gravador {
  static isTypeSupported = () => true;
  state = "inactive";
  mimeType = "audio/webm";
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onerror: (() => void) | null = null;
  onstop: (() => void) | null = null;
  travar = false;
  constructor() {
    gravadores.push(this);
  }
  start() {
    this.state = "recording";
    this.ondataavailable?.({ data: new Blob(["abc"]) });
  }
  stop() {
    this.state = "inactive";
    if (!this.travar) queueMicrotask(() => this.onstop?.());
  }
}

export let fluxos: Fluxo[] = [];
export let pedido = adiavel<Fluxo>();
export const getUserMedia = vi.fn(() => pedido.promessa);

/** Registra no arquivo de teste o beforeEach que zera os falsos e os põe no lugar dos globais, e o afterEach que os tira. */
export function instalarNavegadorFalso(): void {
  beforeEach(zerarNavegadorFalso);
  afterEach(() => vi.unstubAllGlobals());
}

function zerarNavegadorFalso(): void {
  contextos.length = 0;
  nos.length = 0;
  gravadores.length = 0;
  fluxos = [];
  modulo = adiavel<void>();
  modulo.ok();
  pedido = adiavel<Fluxo>();
  getUserMedia.mockClear();
  vi.stubGlobal("AudioContext", Contexto);
  vi.stubGlobal("AudioWorkletNode", No);
  vi.stubGlobal("MediaRecorder", Gravador);
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
}

export function trocarPedido(): void {
  pedido = adiavel<Fluxo>();
}

export function trocarModulo(): void {
  modulo = adiavel<void>();
}

export const novoFluxo = () => {
  const f = new Fluxo();
  fluxos.push(f);
  return f;
};
export const aguardar = () => new Promise((r) => setTimeout(r, 0));
