// Escrever o .zip do backup completo, sem compressão: os dados que são `Blob` entram como pedaços, sem ir para a memória; só o CRC-32 lê os bytes, em blocos.
import { ErroDeZip } from "./erroDeZip";
import { ASSINATURA_CENTRAL, ASSINATURA_FIM, ASSINATURA_LOCAL, DATA_DOS_1980, MAX_32_BITS, MAX_ENTRADAS, TAMANHO_DO_LOCAL, UTF8, crcDe } from "./zipBase";

type Progresso = (feitas: number, total: number) => void;
export type EntradaParaZip = { nome: string; dados: Blob | Uint8Array };

const emBytes = (texto: string): Uint8Array => new TextEncoder().encode(texto);

/** Escreve os campos `[tamanho em bytes, valor]` em sequência, little-endian, e devolve os bytes. */
function escrever(campos: ReadonlyArray<readonly [1 | 2 | 4, number]>): Uint8Array {
  const visao = new DataView(new ArrayBuffer(campos.reduce((s, [t]) => s + t, 0)));
  let posicao = 0;
  for (const [tamanho, valor] of campos) {
    if (tamanho === 1) visao.setUint8(posicao, valor);
    else if (tamanho === 2) visao.setUint16(posicao, valor, true);
    else visao.setUint32(posicao, valor, true);
    posicao += tamanho;
  }
  return new Uint8Array(visao.buffer);
}

type Medida = { nome: Uint8Array; tamanho: number; crc: number; deslocamento: number };

const juntar = (cabecalho: Uint8Array, nome: Uint8Array): Uint8Array => Uint8Array.from([...cabecalho, ...nome]);

function cabecalhoLocal(m: Medida): Uint8Array {
  const campos = [[4, ASSINATURA_LOCAL], [2, 20], [2, UTF8], [2, 0], [2, 0], [2, DATA_DOS_1980], [4, m.crc], [4, m.tamanho], [4, m.tamanho], [2, m.nome.length], [2, 0]] as const;
  return juntar(escrever(campos), m.nome);
}

function cabecalhoCentral(m: Medida): Uint8Array {
  const campos = [[4, ASSINATURA_CENTRAL], [2, 20], [2, 20], [2, UTF8], [2, 0], [2, 0], [2, DATA_DOS_1980], [4, m.crc], [4, m.tamanho], [4, m.tamanho], [2, m.nome.length], [2, 0], [2, 0], [2, 0], [2, 0], [4, 0], [4, m.deslocamento]] as const;
  return juntar(escrever(campos), m.nome);
}

const comoBlob = (dados: Blob | Uint8Array): Blob => (dados instanceof Blob ? dados : new Blob([dados as BlobPart]));

/** Mede uma entrada (CRC e tamanho) e confere os limites de 32 bits; `deslocamento` é onde o cabeçalho dela começa. */
async function medir(entrada: EntradaParaZip, deslocamento: number): Promise<{ medida: Medida; dados: Blob }> {
  const dados = comoBlob(entrada.dados);
  const nome = emBytes(entrada.nome);
  if (dados.size > MAX_32_BITS || deslocamento + TAMANHO_DO_LOCAL + nome.length + dados.size > MAX_32_BITS) throw new ErroDeZip("grande_demais");
  return { medida: { nome, tamanho: dados.size, crc: await crcDe(dados), deslocamento }, dados };
}

type Empacotado = { partes: BlobPart[]; central: Uint8Array[]; deslocamento: number };

/** Mede e acrescenta uma entrada: o cabeçalho local e os dados vão para `partes`, o cabeçalho do diretório central para `central`. */
async function acrescentar(feito: Empacotado, entrada: EntradaParaZip): Promise<void> {
  const { medida, dados } = await medir(entrada, feito.deslocamento);
  const local = cabecalhoLocal(medida);
  feito.partes.push(local as BlobPart, dados);
  feito.central.push(cabecalhoCentral(medida));
  feito.deslocamento += local.length + dados.size;
}

/** Empacota as entradas, uma por vez, na ordem dada. */
async function empacotar(entradas: readonly EntradaParaZip[], aoProgresso: Progresso = () => undefined): Promise<Empacotado> {
  const feito: Empacotado = { partes: [], central: [], deslocamento: 0 };
  for (const [i, entrada] of entradas.entries()) {
    aoProgresso(i, entradas.length);
    await acrescentar(feito, entrada);
  }
  return feito;
}

/** Monta o ZIP (sem compressão) a partir das entradas, na ordem dada. Os dados que são `Blob` não são copiados para a memória. `aoProgresso(feitas, total)` conta as entradas já medidas. */
export async function montarZip(entradas: readonly EntradaParaZip[], opcoes: { aoProgresso?: Progresso } = {}): Promise<Blob> {
  if (entradas.length > MAX_ENTRADAS) throw new ErroDeZip("muitas_entradas");
  const { partes, central, deslocamento } = await empacotar(entradas, opcoes.aoProgresso);
  const tamanhoDaCentral = central.reduce((s, c) => s + c.length, 0);
  if (deslocamento + tamanhoDaCentral > MAX_32_BITS) throw new ErroDeZip("grande_demais");
  const fim = escrever([[4, ASSINATURA_FIM], [2, 0], [2, 0], [2, entradas.length], [2, entradas.length], [4, tamanhoDaCentral], [4, deslocamento], [2, 0]]);
  return new Blob([...partes, ...(central as BlobPart[]), fim as BlobPart], { type: "application/zip" });
}
