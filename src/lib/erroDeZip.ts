// O erro dos arquivos .zip do backup completo (leitura e escrita): o código diz o que houve, e `mensagemDeErro` (dados.ts) o traduz.

export type CodigoDoErroDeZip = "invalido" | "grande_demais" | "muitas_entradas" | "metodo" | "crc";

export class ErroDeZip extends Error {
  constructor(readonly codigo: CodigoDoErroDeZip) {
    super(`zip: ${codigo}`);
    this.name = "ErroDeZip";
  }
}
