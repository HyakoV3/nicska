// Os falsos dos testes do armazenamento (tests/armazenamento*.test.ts): um banco novo (fake-indexeddb) por teste, e percursos, tentativas e áudios de exemplo.
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { vi } from "vitest";
import { Armazenamento } from "../src/lib/armazenamento";
import type { Percurso, TentativaGuardada } from "../src/lib/documento";

vi.stubGlobal("IDBKeyRange", IDBKeyRange);

export const novo = () => new Armazenamento(() => new IDBFactory());
export const percurso = (id: string, criado = 1000): Percurso => ({ id, nome: `Percurso ${id}`, disparos_minimos: 6, criado_em: criado });
let n = 0;
export const tentativa = (percursoId: string, quando: number, extra: Partial<TentativaGuardada> = {}): TentativaGuardada => ({
  id: `t${++n}`,
  percurso_id: percursoId,
  data: new Date(quando).toISOString(),
  quando,
  atraso_ms: 2000,
  inicio: "detectado",
  disparos_ms: [1500, 1750, 2000],
  editada: { apagados: 0, inseridos: 0 },
  detector: { versao: 1, sensibilidade: 0.6, tempo_morto_ms: 60 },
  ...extra,
});
export const audio = (bytes: number) => ({ blob: new Blob([new Uint8Array(bytes)], { type: "audio/webm" }), tipo: "audio/webm", segundos: 5 });
