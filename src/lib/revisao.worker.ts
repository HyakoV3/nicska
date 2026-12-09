// O Worker da Revisão (A10): recebe as amostras do áudio guardado, roda `calcularRevisao` (o reprocesso e o envelope) fora da thread principal e devolve. Se as
// amostras vieram transferidas (`devolver`), voltam transferidas também, junto com o envelope: nada é copiado. Ver revisaoTrabalho.ts.
import { calcularRevisao, type PedidoDaRevisao } from "./revisaoCalculo";

self.onmessage = (e: MessageEvent<PedidoDaRevisao & { devolver: boolean }>) => {
  const p = e.data;
  const c = calcularRevisao(p);
  const transfer: Transferable[] = [];
  if (c.envelope) transfer.push(c.envelope.buffer);
  if (p.devolver) transfer.push(p.amostras.buffer);
  self.postMessage({ ...c, amostras: p.devolver ? p.amostras : null }, { transfer });
};
