# Roadmap: revisão local das PRs #100 a #113

**Estado (2026-12-30):** R1 a R38 feitos. O texto abaixo é o registro da revisão, como foi escrito.

Em 2026-12-09 o revisor automático (o bot `vandame`, job "Code Review") falhava em todas as PRs de #101 a #113: o Claude encerra em menos de 1 s, com custo zero e nenhuma chamada ao modelo (provável limite de uso dos tokens do workflow; o log não traz a mensagem). Cinco revisores Sonnet rodaram **a mesma revisão localmente, só leitura**, com os critérios do workflow (divisão por zero, vazamento de recursos, erro engolido, corrida, dados externos, injeção, mudança de comportamento escondida em refatoração). Nada foi postado nas PRs.

Nenhuma das 14 PRs muda comportamento de forma escondida: o detector, a escuta e a exportação seguem iguais (as refatorações têm teste de caracterização). Os achados abaixo são, em sua maioria, **problemas que já existiam** e que o código movido carregou, mais os do código novo do diagnóstico da câmera (#103). "Confirmado" = o revisor leu o código ou reproduziu; "hipótese" = plausível, sem prova.

**Regra para implementar:** uma PR por grupo, teste que falha antes de corrigir, `npm run check`, `npm test`, `tools/tezcat.sh` (catraca em 0 FAIL e 0 WARN: não pode piorar) e, no Kotlin, o JDK 21. O que só se prova no aparelho fica marcado `[ ]` na PR.

**Quando o limite do revisor voltar**, refazer a revisão oficial e acrescentar aqui o que ele sugerir:
```
for id in $(gh run list --workflow "Code Review" --limit 30 --json databaseId,conclusion --jq '.[]|select(.conclusion=="failure")|.databaseId'); do gh run rerun $id; done
```

## P1

- [x] **R1 · #103 · A varredura do diagnóstico da câmera não pode ser cancelada** (confirmado, M). `DiagnosticoDaCamera.svelte:69-81` e `video/cameraDiagnostico.ts:39-51`: sem botão Cancelar, sem `AbortSignal`, sem limpeza no desmonte. O roteiro completo tem 26 pedidos de 6 a 10 s cada; sair de Ajustes destrói o componente, mas `rodarPedidos` segue abrindo e fechando a câmera, o `MediaRecorder` e o `MediaStreamTrackProcessor` em segundo plano. O Android não abre a mesma câmera duas vezes: isso pode brigar com a prévia e o gravador do Timer, deixar o LED aceso e deixar `rodando` preso. Correção: um `AbortController` em `rodar`, o `signal` por `rodarDiagnostico`, `rodarPedidos` e `executarTeste`, checagem entre pedidos, propagação para `coletar` (que chama `terminar`), botão Cancelar e `$effect(() => () => ctrl.abort())`.

## P2

- [x] **R2 · #103 · `VideoFrame` não é fechado** (confirmado, P). `video/cameraTrilha.ts:25-31` (`lerQuadros`): `if (quadro.done || !ativo()) return;` sai antes de `quadro.value?.close()`; uma leitura pendente que resolve depois de `ativo=false` deixa o quadro aberto e segura buffers da câmera. Fechar antes de qualquer retorno.
- [x] **R3 · #103 · rVFC sem checagem, o fallback nunca roda** (confirmado, P). `video/cameraPrevia.ts:32` (`esperarPrimeiroQuadro`) chama `requestVideoFrameCallback` direto; o comentário promete `loadeddata` como reserva, mas sem rVFC lança `TypeError` e cada pedido vira erro. Checar `typeof video.requestVideoFrameCallback === "function"`.
- [x] **R4 · #103 · Listeners e callbacks sem cancelar** (confirmado, P). `cameraPrevia.ts:23-34` e `cameraMedicaoDeFps.ts:20-22`: o `loadeddata` com `{once}` fica no `<video>` compartilhado e dispara no pedido seguinte; o callback do rVFC não é cancelado (`cancelVideoFrameCallback`) quando vence o timeout de 4 s. Guardar o id e o handler e removê-los no fim.
- [x] **R5 · #103 · `pararGravador` pode lançar ou travar** (hipótese, P). `video/cameraGravacao.ts:33-40`: espera `onstop` sem prazo nem `onerror`; com o `MediaRecorder` já `inactive`, `stop()` lança `InvalidStateError` e a medição já feita se perde; se o `onstop` nunca vier, o diagnóstico trava com a câmera aberta. Checar `state !== "inactive"` e usar `Promise.race` com prazo de ~3 s.
- [x] **R6 · #111 · `aoEnvelope` virou campo simples** (confirmado, P). `escuta.ts`: antes, `escuta.aoEnvelope = f` avisava o worklet (`postMessage({t:"envelope", ligado})`); agora a atribuição direta não liga nem desliga o cálculo do envelope (CONS-048) e a proteção ficou só num comentário. Hoje ninguém atribui direto (só `definirEnvelope`), mas um chamador futuro deixaria a linha do tempo vazia. Voltar o setter delegando a `definirEnvelope`, ou tornar o campo privado.
- [x] **R7 · #110 · `falarVoz` não confere a geração depois do `await`** (hipótese, pré-existente, M). `apitoOperacoes.ts`: se o usuário cancela o Standby enquanto a voz ainda decodifica (primeira vez), `fonte.start()` roda depois do cancelamento, a voz toca mesmo cancelada e `e.voz` fica preenchido depois do `fecharApito`; duas chamadas simultâneas decodificam duas vezes (`??=` com `await`). Capturar `const minha = e.geracao` antes do `await` e devolver 0 se mudou.
- [x] **R8 · #110/#111 · `contextoDaEscuta(escuta)!` mascara o nulo** (hipótese, pré-existente, P). `timerLigacao.ts` e `prepararContexto` (`compartilhado`): com a escuta já solta, o `.resume()` lança `TypeError` dentro de `agendarApito` em vez de devolver `null` ("cancelado"). Cenário: cancelar logo depois de armar o apito. Tratar ctx nulo e devolver `null`.
- [x] **R9 · #101 · Teste de voz compara hash de PCM em ponto flutuante** (hipótese, P). `tools/test_voz.py` (`ESPERADO`) e `ci.yml`: numpy sem versão fixada, comparando SHA-256 de `cos`, `linspace`, `convolve`, `log10`. Uma atualização do numpy ou outra CPU (SIMD) do runner pode mudar 1 LSB e quebrar o CI sem regressão real. Fixar `numpy==X` no CI ou comparar com tolerância (`np.allclose`, ±1 LSB).

## P3: diagnóstico da câmera (#100 e #103)

- [x] **R10** `cameraFisicaTeto.ts:fpsMaximoNo` (confirmado, P): "tamanho inexistente" e "tamanho sem fps" viram o mesmo caso; para 3840×2160 fora da lista com AE máximo 60 devolve 60, e o diagnóstico poderia concluir "o hardware faz 60" para algo que o hardware não oferece. Separar os dois estados (devolver `null` ou um estado próprio).
- [x] **R11** `cameraFisicaTeto.ts:fpsMaximoDoTamanho` (confirmado, P): `superficie.find(igual) ?? yuv.find(igual)` para no objeto achado mesmo com `fpsMax: null`, então o YUV nunca é consultado. `[...superficie, ...yuv].filter(igual).find(t => t.fpsMax !== null)?.fpsMax ?? null`.
- [x] **R12** `LeitorDeCameras.kt:28-30` `cameraOuNulo` (confirmado, P): um erro em qualquer campo (por exemplo `getOutputMinFrameDuration` com tamanho que o mapa não aceita) derruba a câmera inteira do JSON, sem log, contradizendo a promessa de tolerar por campo. Um `try` por campo (cada um vira `[]`) e `Log.w`.
- [x] **R13** `PonteCamera.kt:21` (hipótese, P): `catch (e: Exception)` deixa passar `Error` (`NoSuchMethodError` em API antiga) pelo `@JavascriptInterface`. Pegar `Throwable` com cuidado para `OutOfMemoryError`.
- [x] **R14** `cameraFisicaTeto.ts:cameraDaLente` (hipótese, M): pega a primeira câmera da lente e assume que é a principal; com várias traseiras (ultrawide, tele, lógica e físicas) o teto sai de outra câmera. Preferir a lógica ou a de maior `superficie`, ou mostrar todas no relatório.
- [x] **R15** `cameraTrilha.ts:30` (confirmado, P): o instante é `performance.now()` na leitura, não o `timestamp` do quadro; com a leitura atrasada saem intervalos ~0 ms seguidos de picos, distorcendo p50, p95, `lentos` e `maxMs`, que são as métricas da conclusão. Usar `quadro.value.timestamp / 1000`.
- [x] **R16** `cameraResumoConclusao.ts:66` (confirmado, P): `semPonte` vem antes de `todosFalharam` e mascara "todos os pedidos falharam" no navegador (a conclusão vira "rode no APK" mesmo com erro de permissão em todas as linhas). Inverter a ordem.
- [x] **R17** `cameraGravacao.ts:22` (confirmado, trivial): `iniciarGravacao` é `async` sem `await`.

## P3: Timer, escuta, apito, histórico

- [x] **R18** `timerSessao.ts:56-58` `encerrar` (hipótese, pré-existente, M): `Promise.all([video.parar(), pararEscuta])` sem `try`; se `video.parar()` rejeitar, `encerrando` fica `true` e a tentativa nunca vira resultado nem erro (a UI trava até cancelar). Capturar o erro do vídeo e seguir com o áudio.
- [x] **R19** `SessaoDoTimer` (melhoria, P): `geracao`, `encerrando`, `prefs`, `id` e `inicioIso` viraram públicos e mutáveis e o `Timer` faz `sessao.geracao++` de fora. Expor `invalidar()`.
- [x] **R20** `ligarTimerDaAba` (pré-existente, P): se `ligarServicoAndroid` ou `interromperVideoAoEsconder` lançar, `soltar` nunca é devolvido e os listeners e a escuta ligados vazam. Montar em `try/catch` e soltar o que já foi ligado.
- [x] **R21** `Apito.agora()` removido e `estado` público e mutável (confirmado, P): manter um `agora()` fino na classe.
- [x] **R22** `ListaTentativas.svelte:concluirTroca` (hipótese, pré-existente, P): se `armazenamento.percursos()` rejeitar em `nomeDoPercursoPorId`, `onaviso` e `onmudou` nunca rodam. `.catch(() => "")`.
- [x] **R23** `compartilhar.ts:56-57` (hipótese, pré-existente, P): `await prepararOgg(original)` fora do `try`; se a conversão falhar, `compartilharArquivo` rejeita em vez de devolver `"erro"`. Mover para dentro do `try`.
- [x] **R24** `gravadorDeVideo.ts:33-41` `ouvirPedacos` (confirmado, P): função de módulo sobre um `WeakMap` com `!`; um gravador que não passou pelo construtor (mock ou Proxy) lança `TypeError` dentro do `$effect` da `TelaCheia`. Trocar `!` por `?.`.

## P3: spike, revisão, entradas inválidas

- [x] **R25** `spike/estatisticasFps.ts:20` e `estatisticasRelogio.ts:11` (hipótese, P): `Math.max(...lista)` com centenas de milhares de amostras estoura a pilha (`RangeError`). Trocar por `reduce`.
- [x] **R26** `revisaoLinha.ts:5` `janelaDaLinha` (hipótese, P): `duracaoMs` NaN devolve `fimMs` NaN e propaga NaN em `posicaoNaLinha` e `instanteNaLinha`. `Number.isFinite`.
- [x] **R27** `revisaoReprocesso.ts:reprocessar` (hipótese, P): divide por `taxa` sem checar zero. Guarda `taxa > 0`.

## P3: ferramentas, testes e CI

- [x] **R28** `tools/audio_voz.py:fade_out` (confirmado, reproduzido com numpy, P): `--cauda-ms 0` (ou `y` vazio) dá `ValueError: operands could not be broadcast` (`y[-0:]` é o array inteiro). `if f > 0:`.
- [x] **R29** `tools/recortar-voz.py:Opcoes` (confirmado, P): os padrões (`pre_ms=8`, `cauda_ms=80`, `pico_db=-1`) estão duplicados nos `add_argument`. Ler de `Opcoes._field_defaults`.
- [x] **R30** `tools/gerar-voz-standby.py:rodar` (confirmado, pré-existente, P): `capture_output=True` com `check=True` esconde o stderr do ffmpeg ou do espeak quando falha. Capturar `CalledProcessError`, imprimir o stderr e sair com `SystemExit`.
- [x] **R31** `tools/comparar_timer_saida.py:34` (confirmado, P): a anotação `"Criterios"` é string e não é importada; funciona em runtime, mas pyflakes ou mypy acusam nome indefinido. Importar de `comparar_timer_criterios`.
- [x] **R32** `tests/e2e/timer.mjs`, bloco 6b (confirmado, P): sobrescreve `HTMLAnchorElement.prototype.click` e `navigator.clipboard.writeText` e nunca restaura; downloads dos passos 7 a 12 passam a ser engolidos. Guardar o original e restaurar no fim.
- [x] **R33** `tests/e2e/timer.mjs`, passo 12 (hipótese, P): "segurar para parar" com `setTimeout` fixo de 1400 ms; instável se a duração do botão mudar ou o runner estiver lento. Ler a constante ou esperar o estado pelo DOM.
- [x] **R34** `tools/tezcat.sh` (confirmado, P): a catraca **não roda `--dup`**, mas a documentação diz "duplicação 0%". Alguém pode colar um bloco repetido e a catraca passa. Acrescentar `--dup --dup-profile strict` ao modo padrão (a duplicação exclui os testes: `--dup-include-tests`, decidir). O `--tudo` ficou igual ao modo normal com o baseline vazio: remover ou redefinir.
- [x] **R35** `docs/plano-qualidade-tezcat.md:83` (confirmado, P): a nota fala em "duas supressões" e em WARN que já foram pagos; hoje são **três** supressões (`ServicoAudio.kt:51`, `tests/apito-caracterizacao.test.ts:49`, `tests/videoEscondido.test.ts:14`), todas com motivo escrito. Atualizar.
- [x] **R36** `docs/TRADUCOES.md:22` (confirmado, P): ainda manda usar `i18n.tn("plural.tentativas", n)`; a assinatura é `i18n.tn(base, { n, params })`. Quem seguir o doc passa um número onde vai um objeto e o texto sai errado. Atualizar o exemplo para `{ n }`.
- [x] **R37** `BuildTask.kt` (hipótese, P): é código gerado pelo Tauri (`src-tauri/gen/android/buildSrc`) e foi refatorado à mão; um `tauri android init` ou atualização do Tauri pode sobrescrevê-lo e reintroduzir WARN (a catraca falharia). Documentar, ou excluir `src-tauri/gen/*` do escopo no `tezcat.toml` com o motivo escrito.
- [x] **R38** CI sem catraca do Tezcat (lembrete): o repositório do Tezcat é privado, então nada no CI barra regressão; a catraca depende de rodar `npm run tezcat` à mão. Decidir se vale instalar o `tzt` no CI.

## Conferido e aceito (não fazer)

- `Historico.svelte`: `onapagado` virou closure inline; mesma ordem e mesmo comportamento.
- `tests/e2e/timer.mjs`: `revokeObjectURL` em 10 s em `dados.ts:entregarArquivo` não vaza; o e2e só depende do prazo.
- `BuildTask.kt:30`: `throw e;` com ponto e vírgula, só estilo.
- `icone_inkscape.py` tem seu próprio `subprocess`: hoje nenhum teste faz patch assim.
- Estado de módulo compartilhado em `apitoOperacoes.ts` e `escutaOperacoes.ts` (a pergunta central da #110 e #111): **não há**; todo o estado vive em objetos por instância e a ordem de limpeza é idêntica à anterior.
- "Tezcat zerado" (#112 e #113): verdade, medido numa cópia limpa sem baseline: 632 classes, 0 FAIL, 0 WARN, duplicação 0% em todas as famílias.

## Ordem sugerida

1. **R1** (varredura sem cancelamento), com R2 a R5 e R15 e R16 na mesma PR do diagnóstico da câmera; R10 a R14 em outra PR (leitura do hardware).
2. **R6 a R8** (escuta e apito), com teste que falha antes; R18 a R20 (Timer).
3. **R9** (CI estável) e R34 a R36 (catraca e documentação).
4. O resto do P3, em lotes por arquivo.
