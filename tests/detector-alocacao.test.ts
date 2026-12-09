// A9: o detector roda na thread de áudio a cada quantum (128 amostras, ~2,7 ms): não pode alocar um array de eventos novo a cada chamada. O array devolvido
// é reaproveitado (esvaziado a cada `processar`); quem chama consome os eventos na hora, antes da próxima chamada. A saída em si está presa pela
// caracterização (detector-caracterizacao.test.ts) e pela cópia Python (tools/test_analisar_tentativas.py).
import { describe, expect, it } from "vitest";
import { Detector } from "../src/lib/detector";

const TAXA = 48000;
const tom = (de: number) => Float32Array.from({ length: 128 }, (_, i) => 0.9 * Math.sin((2 * Math.PI * 2700 * (de + i)) / TAXA));

describe("detector sem alocar por quantum (A9)", () => {
  it("processar devolve sempre o mesmo array, esvaziado a cada chamada", () => {
    const d = new Detector(TAXA);
    const primeiro = d.processar(new Float32Array(128));
    let comEvento = 0;
    for (let i = 0; i < 200; i++) {
      const ev = d.processar(tom(i * 128));
      expect(ev).toBe(primeiro);
      comEvento += ev.length;
    }
    expect(comEvento).toBeGreaterThan(0);
    expect(d.processar(new Float32Array(128))).toHaveLength(0);
  });
});
