// Ler o .zip do backup completo: só o que `montarZip` (zipEscrita.ts) escreve (sem compressão, sem ZIP64), conferindo tudo, porque o arquivo vem de fora. Só o fim do
// arquivo e o diretório central são lidos; os dados de cada entrada saem como um pedaço do `Blob` (nada é copiado) e o CRC-32 é conferido à parte (`conferirCrc`).
import { ErroDeZip } from "./erroDeZip";
import { ASSINATURA_CENTRAL, ASSINATURA_FIM, ASSINATURA_LOCAL, CRIPTOGRAFADO, MAX_COMENTARIO, MAX_DIRETORIO_CENTRAL, TAMANHO_DA_CENTRAL, TAMANHO_DO_FIM, TAMANHO_DO_LOCAL, crcDe, u16, u32 } from "./zipBase";

export { ErroDeZip, type CodigoDoErroDeZip } from "./erroDeZip";
export { atualizarCrc, crcDe } from "./zipBase";
export { montarZip, type EntradaParaZip } from "./zipEscrita";

export type EntradaDoZip = { nome: string; tamanho: number; crc: number; deslocamento: number };

/** Os primeiros bytes de um ZIP ("PK\x03\x04"): quem escolhe o arquivo pode checar antes de tentar ler como JSON. */
export async function parecidoComZip(arquivo: Blob): Promise<boolean> {
  const inicio = new DataView(await arquivo.slice(0, 4).arrayBuffer());
  return inicio.byteLength === 4 && u32(inicio, 0) === ASSINATURA_LOCAL;
}

const nomeValido = (nome: string): boolean => nome.length > 0 && !nome.startsWith("/") && !nome.split("/").includes("..");

/** Acha o fim do diretório central nos últimos bytes do arquivo: `{ quantas, tamanho, deslocamento }` da lista de entradas. */
async function lerOFim(arquivo: Blob): Promise<{ quantas: number; tamanho: number; deslocamento: number }> {
  const inicio = Math.max(0, arquivo.size - TAMANHO_DO_FIM - MAX_COMENTARIO);
  const cauda = new DataView(await arquivo.slice(inicio).arrayBuffer());
  for (let i = cauda.byteLength - TAMANHO_DO_FIM; i >= 0; i--) {
    if (u32(cauda, i) !== ASSINATURA_FIM) continue;
    const fim = { quantas: u16(cauda, i + 10), tamanho: u32(cauda, i + 12), deslocamento: u32(cauda, i + 16) };
    if (u16(cauda, i + 4) !== 0 || fim.quantas === 0xffff || fim.deslocamento + fim.tamanho > arquivo.size || fim.tamanho > MAX_DIRETORIO_CENTRAL) break;
    return fim;
  }
  throw new ErroDeZip("invalido");
}

/** Lê a entrada que começa em `posicao` do diretório central: a entrada e onde a próxima começa. */
function lerEntrada(central: DataView, posicao: number): { entrada: EntradaDoZip; proxima: number } {
  if (posicao + TAMANHO_DA_CENTRAL > central.byteLength || u32(central, posicao) !== ASSINATURA_CENTRAL) throw new ErroDeZip("invalido");
  const [flags, metodo, comprimido, tamanho] = [u16(central, posicao + 8), u16(central, posicao + 10), u32(central, posicao + 20), u32(central, posicao + 24)];
  if (flags & CRIPTOGRAFADO || metodo !== 0 || comprimido !== tamanho) throw new ErroDeZip("metodo");
  const [nomeLen, extraLen, comentarioLen] = [u16(central, posicao + 28), u16(central, posicao + 30), u16(central, posicao + 32)];
  const proxima = posicao + TAMANHO_DA_CENTRAL + nomeLen + extraLen + comentarioLen;
  if (proxima > central.byteLength) throw new ErroDeZip("invalido");
  const bytesDoNome = new Uint8Array(central.buffer, central.byteOffset + posicao + TAMANHO_DA_CENTRAL, nomeLen);
  const nome = new TextDecoder("utf-8", { fatal: true }).decode(bytesDoNome);
  return { entrada: { nome, tamanho, crc: u32(central, posicao + 16), deslocamento: u32(central, posicao + 42) }, proxima };
}

/** As entradas do ZIP, lidas do diretório central (só o fim do arquivo é lido). Joga `ErroDeZip` se não é um ZIP do tipo que `montarZip` faz (sem compressão, sem ZIP64). */
export async function listarZip(arquivo: Blob): Promise<EntradaDoZip[]> {
  const { quantas, tamanho, deslocamento } = await lerOFim(arquivo);
  const central = new DataView(await arquivo.slice(deslocamento, deslocamento + tamanho).arrayBuffer());
  const entradas: EntradaDoZip[] = [];
  for (let posicao = 0, i = 0; i < quantas; i++) {
    const lida = lerEntrada(central, posicao);
    entradas.push(lida.entrada);
    posicao = lida.proxima;
  }
  if (new Set(entradas.map((e) => e.nome)).size !== entradas.length || !entradas.every((e) => nomeValido(e.nome))) throw new ErroDeZip("invalido");
  return entradas;
}

/** Os dados de uma entrada, como um pedaço do arquivo (nada é copiado). Joga se o cabeçalho local não bate ou os dados passam do fim. */
export async function dadosDe(arquivo: Blob, entrada: EntradaDoZip): Promise<Blob> {
  const local = new DataView(await arquivo.slice(entrada.deslocamento, entrada.deslocamento + TAMANHO_DO_LOCAL).arrayBuffer());
  if (local.byteLength < TAMANHO_DO_LOCAL || u32(local, 0) !== ASSINATURA_LOCAL) throw new ErroDeZip("invalido");
  const inicio = entrada.deslocamento + TAMANHO_DO_LOCAL + u16(local, 26) + u16(local, 28);
  if (inicio + entrada.tamanho > arquivo.size) throw new ErroDeZip("invalido");
  return arquivo.slice(inicio, inicio + entrada.tamanho);
}

/** Confere o CRC-32 dos `dados` com o que o diretório central diz; joga `ErroDeZip("crc")` se não bate (arquivo corrompido ou cortado). */
export async function conferirCrc(dados: Blob, entrada: EntradaDoZip): Promise<void> {
  if ((await crcDe(dados)) !== entrada.crc) throw new ErroDeZip("crc");
}
