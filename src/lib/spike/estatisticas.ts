// SPIKE S1 (EXPERIMENTAL, descartável): contas puras do relatório (intervalos entre estalos, bytes por segundo, fps, seek, deriva do relógio). Fachada: a lógica fica nos módulos `estatisticas*.ts`.
export { numeroOuTexto } from "./estatisticasNumeros";
export { diferencaDeIntervalos, intervalosEntreEstalos } from "./estatisticasEstalos";
export { bytesPorSegundo, razaoDoEsperado } from "./estatisticasArquivo";
export { percentualDescartado, resumirFps, type ResumoFps } from "./estatisticasFps";
export { alvosDeSeek, erroDeSeek } from "./estatisticasSeek";
export { derivaDoRelogio, type AmostraDeRelogio, type Deriva } from "./estatisticasRelogio";
