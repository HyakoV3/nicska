/**
 * O arquivo escolhido num `<input type="file">` (no `onchange`), já limpando a entrada: assim escolher o mesmo arquivo de novo
 * dispara o `change` outra vez. `undefined` quando a pessoa cancelou.
 */
export function tirarArquivoEscolhido(e: Event): File | undefined {
  const entrada = e.currentTarget as HTMLInputElement;
  const arquivo = entrada.files?.[0];
  entrada.value = "";
  return arquivo;
}
