# Plano de qualidade: Tezcat strict e duplicação

Roadmap para encaixar **depois** dos itens em andamento (modo leve e medição de vídeo, `analisar-tentativas.py`, auditoria de vídeo). Mexe nos mesmos arquivos (`video/desempenho.ts`, `preferencias.ts`), então só começa quando essas PRs estiverem mescladas. Medido em 2026-12-08 com `tzt . <escopo> --profile strict --dup --dup-profile strict --no-baseline` (relatórios completos ficam locais; refazer a medição no começo de cada fase).

## Metas

| Medida | Hoje (2026-12-08) | Meta |
|---|---|---|
| FAIL, Svelte e TS | 23 | **0** |
| FAIL, Kotlin | 1 | **0** |
| FAIL, Rust | 0 | 0 (manter) |
| WARN, Svelte e TS | 255 | **127 ou menos** (metade) |
| WARN, Kotlin | 15 | **7 ou menos** |
| Duplicação CSS | 18,4% (219 de 1191 linhas) | **abaixo de 1%** (cerca de 11 linhas) |
| Duplicação marcação (HTML/Svelte) | 3,5% (48 de 1357) | **abaixo de 1%** (cerca de 13 linhas) |
| Duplicação JS/TS | 0,88% (129 de 14647) | **abaixo de 0,5%** (cerca de 73 linhas) |
| Duplicação Rust e Kotlin | 0% | 0% (manter; já abaixo de 0,5%) |

Regra de ouro: **refatoração sem mudar comportamento**. Cada fase é uma PR própria, com `npm run check`, `npm test`, e2e e o Kotlin compilando (`JAVA_HOME` no JDK 21, ver `apk-de-teste.md`), e **o Tezcat strict reexecutado com a contagem antes e depois no corpo da PR**. Sem teste de aparelho, só o que o código e os testes cobrem; o que mexe em câmera ou áudio ganha teste novo antes de mexer.

## O que há para resolver

**FAIL, Svelte e TS (23):**
- `i18n/pt.ts`, `en.ts`, `es.ts`: tamanho (3). O `tezcat.toml` está **vazio**: a decisão D5 do plano de ação (desligar `clean` para os dicionários) nunca foi gravada.
- `video/desempenho.ts`: 4 (455 linhas, `iniciar` 50, `parar` 37, 13 métodos).
- `preferencias.ts`: 2 (293 linhas, 41 funções).
- `detector.ts`: 2 (298 linhas, `fracaoDeTom` com 5 parâmetros).
- SRP por 1 a 3 métodos: `escuta.ts`, `timer.ts`, `armazenamento/videos.ts`, `video/gravadorDeVideo.ts`.
- Parâmetros: `deveAtualizar` (`video/aoVivo.ts`), `layoutDoOverlay` (`video/overlayLayout.ts`), `alimentar` (`tests/taxaDoSensor.test.ts`); método longo: `codificarVideo` (`video/motorWebCodecs.ts`); testes: `tests/timer.test.ts` (534 linhas).
- Duplicação: `Barras.svelte` e `Grafico.svelte`; `spike/mime.ts` e `video/formato.ts`.

**FAIL, Kotlin (1):** `ServicoAudio.onStartCommand` (42 linhas).

**WARN, Svelte e TS (255):** Clean/Nesting 97, Clean/Params 85, Clean/Método 21, Clean/Tamanho 13, SRP 12, OCP 11, DIP 10, DRY 6. Quase tudo em `src/lib/video` (88 de Nesting e Params) e `src/lib` (83). Os 12 arquivos com mais WARN somam 106: `motorWebCodecs` 12, `overlayLayout` 12, `desempenho` 11, `detector` 10, `gravadorDeVideo` 9, `videoEscondido` 9, `timer` 8, `overlayCanvas` 8, `apito` 7, `armazenamento/videos` 7, `video/exportacao` 7, `overlayLayoutPe` 6. Resolvidos esses (e os FAIL, que levam parte deles junto), o total cai a cerca de 130; o resto da meta sai de `spike/compartilhar.ts` (5), `TelaCheia.svelte` (4) e dos que sobrarem.

**WARN, Kotlin (15):** 6 de Clean/Método, 2 de SRP, 2 de Tamanho, 2 de Params, 2 de Nesting, 1 de OCP, em `ServicoAudio.kt` e nas pontes, e 3 no `buildSrc`.

**Duplicação:**
- CSS: `tema.css` tem 93 linhas duplicadas por tema (o bloco `@media (prefers-color-scheme: dark)` repete o `[data-tema="escuro"]`, nos três estilos: padrão, titânio e telemetria), o que dá cerca de 190 das 219.
- Marcação: `Barras.svelte` e `Grafico.svelte` (5 blocos), `Graficos.svelte`, `ajustes/+page.svelte` (2 blocos iguais), `MeuPerfil.svelte`.
- JS/TS: `preferencias.ts` (bloco de 8 linhas ×4: ler e guardar um objeto), `spike/mime.ts` ↔ `video/formato.ts` (14), `tema.svelte.ts` (10), `apito.ts` (8), `servico.ts` (5).

## Fases (cada uma, uma PR)

| Fase | O que | Resolve | Risco |
|---|---|---|---|
| **Q0** | Gravar a decisão D5 no `tezcat.toml`: `clean = false` para `src/lib/i18n/{pt,en,es}.ts` (dados, sem lógica); mais `dry = false` só se uma duplicação for legítima e documentada. Registrar a medição de partida em `docs/` | 3 FAIL | nenhum |
| **Q1** | **Tema sem duplicação (CSS).** Opções, em ordem de preferência: (a) um script curto no `app.html` resolve "automático" para `data-tema` antes da pintura, e o `@media (prefers-color-scheme: dark)` some dos três estilos (confirmar que `tema.svelte.ts` já faz essa leitura; cuidado com o flash do tema errado e com `prefers-color-scheme` mudando com o app aberto); (b) se (a) não servir, gerar `tema.css` de uma fonte única por script em `tools/` com teste de sincronia, e declarar o arquivo gerado em `tezcat.toml` | CSS de 18,4% para menos de 1% | médio: aparência; conferir os 3 estilos × claro/escuro/automático/alto contraste com capturas |
| **Q2** | **Duplicação de marcação e JS.** `Barras` e `Grafico` (extrair eixo, grade e legenda comuns), `ajustes/+page.svelte` (loop ou componente), `MeuPerfil`; em `preferencias.ts` o ler e guardar do objeto (função genérica com validador); `spike/mime.ts` ↔ `video/formato.ts` (uma só lista de tipos MIME); `tema.svelte.ts`, `apito.ts`, `servico.ts` | marcação 3,5% para menos de 1%; JS/TS 0,88% para menos de 0,5%; 9 WARN/FAIL de DRY | baixo, coberto por testes |
| **Q3** | **`video/desempenho.ts` e `preferencias.ts`.** Do `desempenho.ts`: o coletor de bateria, energia e memória (`MedidorDeDesempenho` só orquestra), o cálculo de relatórios e a lista guardada em módulos próprios; `iniciar` e `parar` viram passos curtos. Do `preferencias.ts`: o Laboratório e os relatórios de desempenho em `preferenciasLaboratorio.ts` (reexportando para não quebrar imports) | 6 FAIL e cerca de 15 WARN | baixo, `tests/desempenho.test.ts` e `preferencias.test.ts` cobrem |
| **Q4** | **`detector.ts`, `escuta.ts`, `timer.ts`, `armazenamento/videos.ts`, `video/gravadorDeVideo.ts`.** `fracaoDeTom` recebe um objeto; extrair do `detector.ts` as peças puras (envelope, Goertzel) para o arquivo ao lado; tirar 1 a 3 métodos de cada classe para colaboradores. **Detector: só com a bateria de testes do detector verde e sem mudar um número**; a comparação com `analisar-tentativas.py` (quando existir) serve de rede | 8 FAIL e cerca de 30 WARN | médio no detector: o ganho de precisão não pode regredir |
| **Q5** | **Parâmetros e objetos de comando.** `deveAtualizar`, `layoutDoOverlay` e `overlayLayout.ts` inteiro (12 WARN), `overlayLayoutPe.ts`, o helper de `taxaDoSensor.test.ts` | 3 FAIL e cerca de 20 WARN | baixo |
| **Q6** | **Aninhamento e métodos longos em `src/lib/video`.** `motorWebCodecs.ts` (incluindo `codificarVideo`), `videoEscondido.ts`, `overlayCanvas.ts`, `video/exportacao.ts`, `apito.ts`: retornos antecipados, funções pequenas, tabelas no lugar de `if` encadeado | 1 FAIL e cerca de 45 WARN | médio: vídeo e áudio; os testes existentes mais o e2e |
| **Q7** | **Kotlin.** `onStartCommand` em passos (`ServicoAudio.kt`), os 6 métodos longos e o `buildSrc`; compilar com o JDK 21 | 1 FAIL e cerca de 8 WARN | baixo: sem teste automático do serviço; revisar com cuidado e conferir no aparelho |
| **Q8** | **Resto dos WARN** (`spike/compartilhar.ts`, `TelaCheia.svelte`, `tests/timer.test.ts` dividido por assunto) até a meta de metade; depois `tzt --baseline-write` (congela o que sobrar) e um passo no CI `tzt . --fail-on fail` para a dívida não voltar | meta de WARN | baixo |

**Ordem:** Q0 e Q1 primeiro (maior ganho com menor risco: 3 FAIL e quase toda a duplicação de CSS), depois Q2, Q3, Q5, Q6, Q4 (o detector por último entre os de código, com mais cuidado), Q7 e Q8. Reexecutar o Tezcat nos 3 escopos ao fim de cada fase e anotar a contagem aqui.

## Cuidados

- **Nada de aparelho:** o que muda em câmera, áudio, vibração ou telas não tem teste automático completo; antes de refatorar um trecho sem teste, escrever o teste que o prende ao comportamento atual.
- **Supressão inline** (`// tezcat:ignore <Princípio> <motivo>`) só com motivo escrito e só para API externa que obriga (ex.: assinatura imposta pelo navegador); nunca para esconder dívida.
- **Dicionários** continuam fora do `clean`, mas não do `dry`.
- A **auditoria de vídeo e desempenho** (rodada de 2026-12-08) pode acrescentar achados de código; os de severidade alta entram antes de Q6.

## Andamento

**Metas atingidas em 2026-12-09** (main `21db4d1`, cópia limpa do commit, `tzt` strict com `--dup --dup-profile strict --no-baseline`):

| Medida | Partida (2026-12-08) | Agora | Meta |
|---|---|---|---|
| FAIL, Svelte e TS | 23 | **0** | 0 |
| FAIL, Kotlin | 1 | **0** | 0 |
| FAIL, Rust | 0 | 0 | 0 |
| WARN, Svelte e TS | 255 | **116** (−55%) | 127 ou menos |
| WARN, Kotlin | 15 | **6** (−60%) | 7 ou menos |
| Duplicação CSS | 18,4% | **0,0%** | abaixo de 1% |
| Duplicação marcação | 3,5% | **0,0%** | abaixo de 1% |
| Duplicação JS/TS | 0,88% | **0,0%** | abaixo de 0,5% |
| Duplicação Rust e Kotlin | 0% | 0% | 0% |

- [x] Q0 (#52) · [x] Q1 (#65) · [x] Q2 (#59) · [x] Q3 (#68, #71) · [x] Q4 (#57, #61, #63, #66) · [x] Q5 (#56) · [x] Q6 (#53, #58, #60, #62, #64) · [x] Q7 (#54) · [x] Q8 (#67, #70, #72)
- Notas: a refatoração do `gravadorDeVideo.ts` (SRP) entrou antes, junto das PRs da Q6; o que sobra de WARN são sobretudo contratos públicos de 3 parâmetros (mudar a assinatura obrigaria a mexer nos chamadores sem ganho), avisos de "10 métodos" por 1 ou 2 métodos acima do aviso e os WARN do `buildSrc` (gerado pelo Tauri) que a PR #105 pagou. Hoje há **três** supressões inline, todas com motivo escrito (a plataforma impõe a assinatura): `ServicoAudio.kt:51` (`Service.onStartCommand`), `tests/apito-caracterizacao.test.ts:49` (`ProxyHandler.set`) e `tests/videoEscondido.test.ts:14` (`EventTarget.addEventListener`). Confira com `git grep -n "tezcat:ignore"`; a catraca imprime "3 violações suprimidas".
- **Falta (não é do plano, depende de aparelho):** conferir no aparelho o que as refatorações tocam em câmera, áudio e vídeo (exportação, escuta com a tela bloqueada, notificação do serviço, Voltar do Android, troca de tema do sistema com o app aberto), listado no corpo de cada PR.
**Concluído (2026-12-09), depois da Q8:** o que sobrou de WARN foi pago nas PRs #104 a #111 (scripts de `tools/`, `Historico`, `ListaTentativas`, `Timer`, `Apito`, `Escuta`, `GravadorDeVideo`, `BuildTask.kt` e os contratos com parâmetros em objeto). O `tools/tezcat.sh` passa com 0 FAIL e 0 WARN, sem nenhuma violação escondida: o `tezcat-baseline.json` foi regravado de 36 entradas para zero (#112). Em `Escuta.aoEnvelope` e nos campos de callback ficaram decisões de design registradas na PR #111.
- **Ainda aberto:** o passo `tzt --fail-on fail` no CI não foi feito, porque o repositório do Tezcat é privado e a ferramenta só roda no computador do responsável. A catraca continua local (`tools/tezcat.sh`).
- **A catraca também barra duplicação nova:** o modo padrão de `tools/tezcat.sh` roda `--dup --dup-profile strict` (os testes ficam fora da duplicação, como no padrão do `tzt`) e `--fail-on warn`. Conferido: 0 FAIL, 0 WARN e duplicação 0% no estado atual, e um arquivo copiado de propósito numa cópia descartável faz a catraca sair com 1. O `--tudo` virou o relatório completo sem a catraca (ignora o baseline e lista também a duplicação).
- **`BuildTask.kt` é gerado pelo Tauri e foi refatorado à mão** (`src-tauri/gen/android/buildSrc/src/main/java/io/github/hyakov3/nicska/kotlin/BuildTask.kt`, PR #105). Um `tauri android init` (ou uma atualização do Tauri que regenere o projeto) pode sobrescrevê-lo e trazer de volta os WARN: a catraca acusa na hora, porque `src-tauri/gen` **continua no escopo** do `tezcat.toml` (de propósito: o `ServicoAudio.kt` e o resto do Kotlin do app moram ali). Para reaplicar: `git diff 341c4dc^ 341c4dc -- src-tauri/gen/android/buildSrc` mostra a refatoração; restaure o arquivo com `git checkout HEAD -- src-tauri/gen/android/buildSrc` se o `init` o tiver sobrescrito, ou refaça a divisão em métodos menores no arquivo novo, e confirme com `npm run tezcat` e a compilação Kotlin (JDK 21).
- **Sem Tezcat no CI:** o repositório do Tezcat é privado, então nenhum passo do CI barra regressão; `npm run tezcat` à mão, antes de abrir a PR, é obrigatório (ver `CONTRIBUTING.md` e `docs/ci.md`).
