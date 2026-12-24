// O que a escrita (zipEscrita.ts) e a leitura (zip.ts) do .zip têm em comum: as assinaturas e tamanhos do formato, ler números little-endian e o CRC-32.

export const ASSINATURA_LOCAL = 0x04034b50;
export const ASSINATURA_CENTRAL = 0x02014b50;
export const ASSINATURA_FIM = 0x06054b50;
export const UTF8 = 0x0800; // o bit 11 dos "flags": os nomes estão em UTF-8
export const CRIPTOGRAFADO = 0x0001;
export const DATA_DOS_1980 = 0x0021; // 1980-01-01: o ZIP exige uma data, e o backup não precisa de uma real
export const MAX_32_BITS = 0xffffffff;
export const MAX_ENTRADAS = 0xfffe;
export const BLOCO_DO_CRC = 1 << 20;
export const TAMANHO_DO_FIM = 22;
export const TAMANHO_DO_LOCAL = 30;
export const TAMANHO_DA_CENTRAL = 46;
export const MAX_COMENTARIO = 0xffff;
export const MAX_DIRETORIO_CENTRAL = 16 * 1024 * 1024;

const TABELA_DO_CRC = (() => {
  const tabela = new Uint32Array(256);
  for (let n = 0; n < 256; n++) tabela[n] = Array.from({ length: 8 }).reduce<number>((c) => (c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1), n);
  return tabela;
})();

/** O CRC-32 de `bytes` somado ao `crc` de antes (comece com 0): dá para calcular um arquivo em blocos. */
export function atualizarCrc(crc: number, bytes: Uint8Array): number {
  let c = ~crc;
  for (const b of bytes) c = TABELA_DO_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
}

/** O CRC-32 de um `Blob`, lido em blocos de 1 MiB (nunca o arquivo todo na memória). */
export async function crcDe(blob: Blob): Promise<number> {
  let crc = 0;
  for (let i = 0; i < blob.size; i += BLOCO_DO_CRC) crc = atualizarCrc(crc, new Uint8Array(await blob.slice(i, i + BLOCO_DO_CRC).arrayBuffer()));
  return crc;
}

export const u16 = (v: DataView, posicao: number): number => v.getUint16(posicao, true);
export const u32 = (v: DataView, posicao: number): number => v.getUint32(posicao, true);
