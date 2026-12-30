# Nicska — pendências

Tudo o que ainda **não** está feito ou validado (atualizado em 2026-11-23). O que já foi feito está resumido em [`archive/roadmap-implementadas.md`](archive/roadmap-implementadas.md), com links para os roadmaps completos; as ideias em aberto, em [`roadmap-ideas.md`](roadmap-ideas.md). Ao concluir um item, mova-o para lá.

Legenda: **[R]** depende do responsável (decisão, aparelho, conta) · **[C]** é com o Claude · **P1/P2/P3** prioridade.

## Estado atual

As Fases 0 a 5A, 7B a 7D e 8 do plano de ação e a rodada dos pendentes sem dependência (9A a 9E) estão **feitas e na `main`** (APK 028; o vídeo, V1 a V3, entrou depois: APK 032 a 046, ver abaixo e em `apk-de-teste.md`). Item por item da auditoria: `status.md` da auditoria de 2026-11-23 (arquivo local). O que falta está abaixo e depende, em sua maioria, de **você** (aparelho, campo, decisões); o que não depende de ninguém são só os restos dos itens parciais, listados em "Pendentes sem dependência" do `status.md`.

## Plano de ação

O que fazer e em que ordem (fases, trilhas, responsáveis): [`plano-de-acao.md`](plano-de-acao.md). A auditoria que o originou, com os achados e os erros dos próprios relatórios: `00-consolidado.md` da auditoria de 2026-11-23 (arquivo local).

## 1. Validar no aparelho real (o estado e o último APK gerado estão em [`apk-de-teste.md`](apk-de-teste.md)) **[R]**

- [ ] **Roteiro passo a passo com folha de anotação** (escuta com tela bloqueada primeiro, 2 aparelhos, Etapa 1): [`roteiro-de-campo.md`](roteiro-de-campo.md).
- [ ] Compartilhar o áudio como Ogg (WhatsApp, Business, Telegram, Signal) e anotar se vira áudio, nota de voz ou documento (I-02, passo 5).
- [ ] **Batidas** (2 ou 3): ritmo novo (até 1 s entre elas, confirmação de 600 ms, APK 019); limiar de 7 m/s² nas 4 posições do celular; taxa real do `devicemotion`; batida que cancela (graça de 0,8 s).
- [ ] Voz "Standing by" (Spruce, seca) e tela "STAND BY": volume com abafador, não atrapalhar o detector, comportamento com fone/Bluetooth (t0 estimado).
- [ ] Importar/abrir JSON recebido de outro app; ranking com pessoas reais.
- [ ] Redesenho de UX (abas do histórico, Resultado, barra de ação fixa acima das abas; o Descartar hoje é a lixeira na pílula de enviar).
- [ ] Temas (6 paletas + Alto contraste) com o tema do sistema trocando com o app aberto; barras do Android (status e navegação) nas cores do tema (APK 017): confirmar no celular do responsável, onde a barra de baixo era branca; alguns fabricantes forçam essa cor.
- [ ] **Acento = Vermelho Óptico** (playbook v1.1): conferir no celular se o botão principal e o cronômetro ativo (`--tempo-*`, mesma família de cor) não se confundem; reverter é um commit.
- [ ] Vírgula da Sora no cronômetro com um tempo real (UX-20, P3).
- [ ] Trilha 1A da auditoria (CONS-001, 002, 008, 009: percurso no resultado, revisão montada com id estável, confirmação ao descartar, Parar visível em todas as abas): feita no código e coberta pelo e2e (verde na `main`); falta conferir no aparelho.
- [ ] **Spike de vídeo S1/S2/S3** (ferramenta já na `main`, mesclada): instalar o APK, Ajustes, rodapé, Teste de câmera; rodar os 7 passos e colar o relatório. Passo a passo e critérios: [`spike-video.md`](spike-video.md). Decide 1080p, 60 fps, 4K e se a câmera nativa vira necessária.
- [ ] **Vídeo no aparelho (APK 046)**: câmera da prévia emprestada ao gravador; dois gravadores no mesmo microfone sem picotar o detector; pulo ao disparo no quadro certo (deslocamento áudio × vídeo); duração do WebM; tela cheia (barras escondidas, Voltar, segurar 1 s para parar, TalkBack); overlay ao vivo × resultado; **exportar "Com os tempos"** (qual motor roda, tempo e tamanho de 30 s, MP4 no WhatsApp, memória em 3 min); envio do WebM cru no WhatsApp.
- [ ] Etapa 7: validação no estande contra um timer comercial (critérios da seção 9 do roadmap arquivado, `teste-de-uso.md`).

## 2. Decisões do responsável **[R]**

- [ ] **Licença da voz "Spruce"** (serviço neural): ler os Termos e Políticas vigentes sobre redistribuir o áudio em app MIT/loja; sem isso, trocar por TTS de API com licença clara ou voz livre (`licencas-de-terceiros.md`).
- [ ] Voz ligada por padrão ou não (risco: gente perto no estande); aviso "só para treino, não usar em prova nem com outra baia ativa".
- [ ] "Reload and Standing By" entra? (padrão desligado, aviso de treino).
- [ ] **Batidas com a tela bloqueada** (pedido de 2026-11-22): hoje a tela fica acesa (`wakeLock`) e a WebView para o sensor ao bloquear. Para funcionar bloqueada, só com serviço nativo em primeiro plano lendo o acelerômetro (bateria, indicador permanente). Decidir se vale.
- [x] **Calibrar:** aba removida (2026-11-23); o áudio cru da Etapa 1 vem das tentativas normais do Cronômetro ("Enviar áudio").
- [ ] Ícone do app: hoje PNG da fase 2 (gerador `tools/gerar-icone-do-app-png.py`); o ícone monocromático (Android 13+) foi devolvido em 2026-11-24, **conferir no aparelho** (aparece menor que o colorido: zona segura de 66%) e a nova silhueta de cronômetro da notificação.
- [ ] Etapa 10/11: pilha do site, identidade (apelido com código ou conta), privacidade, opção de confiança dos dados (seção 7 do roadmap arquivado).

## 3. Etapa 0: repositório **[R]**

- [ ] Criar `HyakoV3/nicska` no GitHub e fazer o primeiro push **só depois de um MVP** (regra: nicska é sem co-autoria).
- [ ] CI verde (depende do repositório). Os workflows `claude-*` herdados foram removidos (CONS-004); não há mais segredos do Claude Code Review a configurar.
- [x] Ícones de música da interface removidos (CONS-040): `icones.json` tem só os 11 em uso.

## 4. Etapa 1: calibração com áudio real **[R] gravar, [C] analisar**

- [ ] Gravar 10 a 20 tentativas (Cronômetro com áudio cru, ou vídeo) com gabarito (timer comercial ou vídeo a 60 fps ou mais), incluindo baia vizinha, baia coberta, splits rápidos, recarga e transição.
- [x] [C] `tools/analisar-tentativas.py` (feito) envelope, limiar, tempo morto, Goertzel do apito, subida, pico e cauda de cada tiro, menor split e nível dos vizinhos, com relatório por tentativa (texto e JSON). Cópia do detector conferida com o TypeScript; testada só com WAV sintético e os 2 vídeos de WhatsApp (sem gabarito). Como usar: [`calibracao.md`](calibracao.md#ferramenta-toolsanalisar-tentativaspy).
- [ ] [C] Medir subida e pico do tiro, eco, nível dos vizinhos e o menor split real; conferir se Opus a 64 kbps desloca o início do tiro (senão o app grava PCM).
- [ ] [C] Registrar os números em `docs/calibracao.md`.

## 5. Etapa 2: motor de detecção

- [ ] Fixtures curtas reais da Etapa 1 no Git (WAV mono), testadas contra o gabarito.
- [ ] No aparelho: `AudioWorklet` na WebView, `getSettings()` com filtros desligados, latência de entrada, tela apagada.
- [ ] Plano B (só se o worklet falhar): captura nativa em Rust.

## 6. UX/UI: o que sobrou da auditoria

- [x] **P2 UX-18:** textos fixos em português na interface em inglês/espanhol: corrigido no código (o nome padrão vem de `atirador.padrao` no dicionário; a sugestão "Saque" tem a chave `drill.saque` traduzida nos três idiomas). Falta só rever no aparelho. Histórico em [`archive/roadmap-ux-ui.md`](archive/roadmap-ux-ui.md).
- [ ] **P3 UX-16:** grade de indicadores do Resultado (o 5º fica sozinho na última linha).
- [ ] Capturas que nunca foram feitas: Timer em uso, "STAND BY" grande, Opções do timer aberto, estados vazios e de erro.
- [ ] Testes do perfil não feitos: zoom 400% (**não se aplica à pinça**: ver a decisão abaixo; vale o tamanho de fonte do sistema), teclado, leitor de tela, tamanho real dos alvos de toque, contraste por componente (só os pares de cores foram medidos).
- [x] Mensagens: Apagar de tentativa e Descartar pedem confirmação, e o 2º toque se desarma sozinho em 4 s (CONS-008 e CONS-052, feitos).

- [ ] **Adaptar o kit de auditoria** (kit de perfis de auditoria, arquivo local): trocar os perfis musicais (06 a 11, 13) por perfis do Nicska (detecção de disparos, áudio do microfone, ranking, JSON) e rodar a primeira rodada.

## 7. Ideias abertas

Tudo o que é ideia (fala, V4, restos do vídeo, editar tentativa, nota S/A/B/C/D, detalhes de interface, varredura de frequência, apito com mais de uma baia) está em [`roadmap-ideas.md`](roadmap-ideas.md), com o estado de cada uma. Aqui ficam só as que dependem de ação sua:

- Entrega dos APKs: via GitHub Releases (workflow `release.yml`).
- [ ] **Validar no aparelho (APK 047)**: vibração 3/2/1 (durações dos toques), 4K (esquenta? recua?), tela cheia da reprodução (o `requestFullscreen()` num contêiner pode não funcionar no WebView do Tauri), limpeza de órfãos, trocar percurso, `.srt` no WhatsApp, taxa do sensor. Além disso (seção 1): I-01 batidas, I-03 voz, vídeo V1 a V3.

## 8. Técnicas

- [ ] Barra fixa: conferir no aparelho com teclado aberto e em tablet.
- [x] Feitos em 2026-11-24 (falta só validar no aparelho): taxa do `devicemotion` no diagnóstico, vídeos órfãos limpos ao abrir, retenção que não apaga o recém-salvo (mínimo 1 GB, padrão 2 GB), tela cheia da reprodução com overlay, acordeão exclusivo, trilha dos sliders, aliasing do `tanh` medido (-59 dB sem oversample, < -118 dB com 2x: sem problema), vibração 3/2/1, 4K (avançado, 30 fps, 18 Mbps, recua para 1080p), trocar percurso e exportar legenda `.srt` no Histórico.

## 8b. Investigação: travamento na gravação ao vivo (aberta, 2026-11-25)

- **Sintoma:** no 0.1.3 (e 0.1.4) a gravação ao vivo na tela cheia trava (720p/1080p, 30 e 60 fps); o 0.1.2 estava bom. O selo "Latest" ficou no v0.1.2 e o 0.1.3 a 0.1.5 estão como pré-lançamento.
- **Hipótese do mantenedor (plausível, ainda não testada):** foram as mudanças do 0.1.3 que tiraram a seleção azul e a pinça: `maximum-scale=1, user-scalable=no` no viewport, `touch-action` no `html` e na tela cheia, e `user-select: none` em todo elemento da tela cheia (`.tela-cheia *`). Entre o 0.1.2 e o 0.1.3 só mudaram isso (e a remoção da doação, que não afeta desempenho).
- **Outro suspeito (já existia):** o laço `requestAnimationFrame` do cronômetro ao vivo redesenhava o overlay a cada quadro; no 0.1.5 foi limitado (centésimo muda, 30 Hz) e o `Intl.NumberFormat` ganhou cache.
- **Como testar:** o 0.1.5 traz o Laboratório (overlay ao vivo, taxa 60/30/10 Hz, gravar vídeo sim/não) e o Diagnóstico de desempenho (Ajustes → compartilhar relatório). Próximo passo combinado: um interruptor "Bloqueios de toque (pinça e seleção)" no Laboratório, para comparar com e sem os três itens acima no mesmo APK.
- [x] [C] **Interruptor "Bloqueios de toque (pinça e seleção)" no Laboratório (feito, 2026-12-08).** Chave `bloqueiosDeToque` (padrão ligado = como desde o 0.1.3). Desligada, a tela cheia não aplica `touch-action: none` nem `user-select: none` (nem o bloqueio do menu de toque longo) e, enquanto ela está aberta, o `touch-action: pan-x pan-y` do `html` fica `auto` (atributo `data-sem-bloqueios-de-toque`). **O viewport (`maximum-scale=1, user-scalable=no`) não muda:** trocá-lo em tempo de execução pode deixar a página ampliada ao sair da tela cheia, e o efeito no WebView não foi testado; se o A/B não mostrar diferença, o próximo passo é um APK de teste sem essas duas palavras no `app.html`. O relatório grava `bloqueiosDeToque` (campo opcional, `versao` 1) e a lista mostra "sem bloqueios de toque".
- [ ] [R] Medir no aparelho: mesma qualidade e bateria, com e sem os bloqueios (cenário V3 de `medicoes-desempenho.md`).

- **1080p limitado a 30 fps (2026-11-27):** o relatório de desempenho no motorola edge 30 pro mostrou a câmera entregando ~6 fps reais em 1080p60 (720p60 ~30; 720p30 ~23 a 30), com a bateria abaixo de 10% e a economia de energia ligada. 1080p passou a só 30 fps, como o 4K (`taxasDa`/`normalizarQualidade`; preferência guardada 1080p60 é lida como 1080p30; 720p mantém 30 e 60). O relatório agora traz o fps ENTREGUE por fase (`cameraEntregue`, via `requestVideoFrameCallback`; `cameraReal.fps` é só o configurado), a bateria e a economia de energia (ponte `NkEnergia`) no início e no fim, e a gravação avisa (faixa de 6 s) com bateria <= 15% fora da tomada ou economia ligada. Reavaliar o 1080p60 após teste com a bateria carregada e sem economia.

## 8c. Alerta do Dependabot: `glib` (GHSA-wrw7-89jp-8q8g), aguardando o Tauri (2026-11-25)

- **O que é:** Dependabot #6, severidade média. `glib` 0.18.5, vindo de `tauri 2.12.7 → gtk 0.18`. Só entra no build de **desktop Linux**; o APK não o contém (`cargo tree --target aarch64-linux-android -i glib` não encontra nada).
- **Por que não atualizamos:** o `gtk` 0.18 exige `glib ^0.18`; `cargo update -p glib --precise 0.20.0` falha. O `tauri-runtime-wry` 2.12.5 (o último) exige `tao 0.37` e `wry 0.57`, enquanto `tao` 0.38 e `wry` 0.58 (24 e 25/11) já usam `glib` 0.22.
- **Estado no Tauri:** o PR tauri-apps/tauri#16170 (gtk 0.19) foi mesclado no `dev` em 25/11; falta o release (pacote de versões #16570, 2.13.0). Não comentar nas issues deles (os mantenedores pediram para não acumular).
- **Decisão do mantenedor (2026-11-25):** deixar o alerta ABERTO até o release do Tauri. Quando o Dependabot abrir o PR, rodar o CI e o release de teste antes de mesclar (é uma versão menor com recursos novos).
- **Se demorar:** passando uma ou duas semanas sem release, dispensar o alerta como "código vulnerável não é usado" (com este texto como justificativa). Nada de `[patch.crates-io]` apontando para o `dev`: muda o Tauri que compila o APK.

## 8d. Modo leve e desempenho de vídeo (do BibliotecaMusical, 2026-12-08)

Detalhes e confirmação item a item em [`roadmap-ideas.md`](roadmap-ideas.md) (L-01 a L-05). Ordem: L-04, L-01, L-02, L-03.

- [x] [C] **L-04** (feito) escrever `docs/medicoes-desempenho.md` (cenários de vídeo; relatório do Laboratório + adb) e um item de vídeo no roteiro de campo.
- [x] [C] **L-01** (feito) modo leve: preferência, cartão em Ajustes, preset (overlay ao vivo essencial e `taxaHz` 10), sugestão por RAM, campo no relatório, testes. Falta **[R]** medir o ganho no aparelho (cenário V4 de `medicoes-desempenho.md`).
- [x] [C] **L-02** (feito, experimental) prévia sem imagem na corrida, atrás da chave do Laboratório (desligada por padrão).
- [ ] [R] **L-02**: medir no aparelho com bateria baixa (60 s ou mais, com e sem a chave; fps do arquivo com `ffprobe`; o vídeo salvo tem a duração toda; a prévia volta na tentativa seguinte) e decidir se o modo leve passa a ligá-la. Cenário V1 de `medicoes-desempenho.md`.
- [x] [C] **L-03** (feito, versão mínima) memória do aparelho no relatório (`PonteMemoria.kt`, `memoria.ts`). O Kotlin compila (conferido com o JDK 21); falta **[R]** conferir no aparelho que a ponte `NkMemoria` responde e o relatório traz a memória.
- [x] [C] **L-05** (feito) `$state.raw` em `DetalhePercurso.svelte`.
- [ ] [R] Decidir se o modo leve entra no padrão ou só como sugestão, depois de L-04 medir o ganho.
- [x] [C] **Medição mais fácil (feito, 2026-12-08):** (a) chave do Laboratório "Modo leve inclui a prévia sem imagem" (`modoLeveComPrevia`, desligada por padrão; só o `semImagem` do `<Previa>`, o `fluxo` nunca é zerado), para o V4 ser uma rodada só; o relatório grava `modoLeve` e o `previaSemImagem` efetivo. (b) A lista marca "bateria baixa ou economia no início" (`energiaFracaNoInicio`, sobre `bateria.inicio`/`energia.inicio` com `avisoDeEnergia`). (c) Botão "Copiar resumo": uma linha por relatório no formato da tabela da seção 5 de `medicoes-desempenho.md` (`linhaDaTabela`); se a área de transferência falhar, mostra o texto para copiar à mão. Falta **[R]** conferir no aparelho que a cópia funciona no WebView do Tauri e que, com o modo leve e a chave nova, a prévia some na corrida e volta depois.

## 8e. Qualidade: Tezcat strict e duplicação (plano de 2026-12-08)

Plano completo em [`plano-qualidade-tezcat.md`](plano-qualidade-tezcat.md) (fases Q0 a Q8). Metas: 0 FAIL nos três escopos, metade ou menos dos WARN, e duplicação abaixo de 1% (CSS e marcação) e abaixo de 0,5% (JS/TS). **Só começa depois** das PRs de modo leve, medição de vídeo e `analisar-tentativas.py`.

- [x] [C] Q0 a Q8 (feitas, 2026-12-09) e o resto dos avisos pagos nas PRs #104 a #111: 0 FAIL e 0 WARN no `tools/tezcat.sh`, duplicação 0% nas três famílias. Falta [R] conferir no aparelho (ver o plano).
- [x] Baseline do Tezcat zerado (#112): não há mais dívida congelada; a catraca local falha em qualquer aviso.
- [ ] [R] Passo `tzt --fail-on fail` no CI: não feito, porque o repositório do Tezcat é privado; a catraca fica local.

## 8f. Auditoria de vídeo, desempenho, memória e energia: rodada 1 (2026-12-08)

Leitura do código (sem aparelho). Cada item: **bug** (real), **lacuna** ou **medir** (hipótese que o relatório do Laboratório confirma ou nega). Conserto de cada um = uma PR própria, depois das refatorações do [`plano-qualidade-tezcat.md`](plano-qualidade-tezcat.md) que mexem no mesmo arquivo.

**P1**
- [x] **A1, bug** (corrigido no código: a tela cheia espera a prévia que ainda abre a câmera e o gravador lê o fluxo dela na hora de abrir o vídeo; falta conferir no aparelho): com a câmera lenta (permissão na tela, câmera fria, bateria baixa), o Standby começa depois de 8 s **sem a prévia** (`TelaCheia.svelte:60-66`, `Timer.svelte:140` lê o fluxo na hora, ainda nulo) e o gravador abre a câmera uma segunda vez (`gravadorDeVideo.ts:67-80`): ou falha e a tentativa segue só com áudio, ou toma a câmera da prévia (a faixa termina e a prévia some no meio do Standby). Correção: não começar sem prévia enquanto ela está ligando, ou passar ao gravador um getter lido na hora do `iniciar`. Esforço P.
- [x] **A2, lacuna** (corrigido no código: `video/adaptacao.ts` decide e `video/adaptacaoDaTela.ts` aplica; **falta conferir no aparelho com bateria baixa de verdade**, cenário V1 de [`medicoes-desempenho.md`](medicoes-desempenho.md), fps do arquivo com `ffprobe`): com bateria <= 15%, economia ligada ou calor, só há um aviso de 6 s; a gravação não se adapta (`TelaCheia.svelte:79-92`, `energia.ts`). Correção: aplicar sozinho, só na sessão, o modo leve, a prévia sem imagem também no Standby e um teto de 1080p30 (ou 720p30); registrar no relatório que houve degradação automática. Esforço M. **É o caso do problema original.** Feito assim: decidido ao abrir a tela cheia (bateria, economia e térmico >= 2) e reavaliado só no enquadrar se o térmico subir; aplica o modo leve, a prévia sem imagem **só na corrida** (no Standby a imagem fica: o Standby começa assim que a câmera abre e é a única hora em que a pessoa confere o enquadramento) e o teto de 1080p30 (4K vira 1080p, 60 fps vira 30, nunca sobe); a faixa diz que a gravação foi adaptada; o relatório ganha `adaptacao` (motivos e qualidade escolhida). Chave no Laboratório "Adaptar a gravação à bateria baixa e ao calor" (padrão ligada). O limiar térmico 2 ainda precisa de calibração.

**P2**
- [x] **A3** (corrigido; falta conferir no aparelho: cada abertura pede `frameRate: { ideal, min: 0,8x }` e, se o aparelho recusar por restrição ou limite, pede de novo só com o `ideal`, como antes; aberta, um `getSettings().frameRate` abaixo de 0,8x do pedido vira a faixa discreta no enquadrar (`AvisoDoFps.svelte`) e o campo `cameraLenta` do relatório de desempenho): o fps da câmera é só `ideal` (`formato.ts:62`); com economia ou pouca luz o HAL pode entregar 15 fps e ninguém vê fora do Laboratório. Ler `getSettings().frameRate` ao abrir e testar `min: fps*0.8` com recuo em `OverconstrainedError`. P a M.
- [x] **A4** (metade no código, falta medir no aparelho: no modo leve e na adaptação à energia o overlay **ao vivo** usa caixas opacas, `OverlayDoVideo.svelte` com `opaco`; a Revisão e a exportação não mudam. A composição da prévia em si não mudou: sem a medição do experimento V3 de [`medicoes-desempenho.md`](medicoes-desempenho.md) (prévia com e sem imagem × caixas opacas ou translúcidas) não há o que cortar com segurança sem tocar no fluxo): a prévia compõe a câmera em resolução cheia, em tela cheia, a cada quadro, durante toda a gravação (`Previa.svelte`), com caixas translúcidas do overlay por cima (`OverlayDoVideo.svelte`). Comparar `cameraEntregue` com `previaSemImagem` ligado e desligado; no modo leve, caixas opacas. P.
- [x] **A5, bug de memória** (corrigido; falta conferir no aparelho: o som decodificado se solta antes da imagem, o MP4 é juntado em pedaços pelo `StreamTarget` sem o buffer que dobra nem a cópia do `slice`, e o vídeo acima de 256 MB vai primeiro ao motor B quando ele também grava MP4; medido com dublês, o pico vivo caiu de 4,4× para 2,0× o arquivo. A leitura do arquivo inteiro para decodificar o som ficou: é passageira, antes do muxer, e só se evita com um demuxer próprio. Resto do A5, os três achados do revisor na #62, também corrigidos: o `VideoFrame` e o `AudioData` fecham num `try/finally` mesmo se o `encode` jogar (o fechar do codificador já estava em `usarEFechar`), navegador sem `AudioEncoder` dá `MotorIndisponivel` antes de decodificar o som, e "o som do vídeo não decodificou" guarda a falha de origem em `cause`): a exportação "com os tempos" (motor A) tem pico grande (`motorWebCodecs.ts:36,142,147,152`): `video.arrayBuffer()` copia o vídeo cru, o `AudioBuffer` fica preso até o fim e o muxer em memória (`fastStart: "in-memory"`) mais o `new Blob` copiam a saída. Um 4K de 200 s (~431 MB) pode matar a WebView num aparelho de 4 GB. Demuxar só o áudio, soltar o buffer, usar `StreamTarget`, ou recusar acima de um tamanho. M.

**P3**
- [x] **A6** (corrigido: a faxina entra na fila em prioridade baixa, depois da gravação ou de 5 s sem gravação): apagar o vídeo anterior (`cancelar()` dentro de `iniciar`, `limparVideos` ao salvar) compete na fila única do banco com o começo da gravação (`gravadorDeVideo.ts:63,168,180`). Apagar no descarte, ou em fila de baixa prioridade depois da tentativa. P.
- [x] **A7** (corrigido no código: abaixo de 60 Hz um temporizador numa grade de `1000/taxaHz` ms, `video/lacoAoVivo.ts`; a 60 Hz segue o vsync; falta conferir no aparelho a carga da thread principal com o modo leve numa tela de 90 a 120 Hz): o laço do overlay ao vivo roda a cada vsync mesmo a 10 Hz (`OverlayAoVivo.svelte`): em tela de 90 a 120 Hz são 9 a 12 acordadas por atualização útil. `setTimeout` alinhado a `1000/taxaHz`. P.
- [x] **A8** (corrigido no código: `video/desempenhoReligar.ts` confere o <video> da prévia a cada 250 ms e religa o `requestVideoFrameCallback` quando o elemento ou o fluxo muda; o tempo sem <video> com fluxo (prévia ainda fechada ou sem imagem) fica fora da duração da fase e o relatório ganha `cameraEntregue.trocasDoVideo`; falta conferir no aparelho): o medidor fica preso ao `<video>` que existia quando a medição começou (`desempenhoNavegador.ts:23-38`); se a prévia abriu depois, `cameraEntregue` sai nulo ou baixo demais. Religar o `requestVideoFrameCallback` quando o fluxo mudar. P.
- [x] **A9** (corrigido no código: o worklet cobre o furo com um bloco fixo de 128 amostras de silêncio em laço, e o `Detector` devolve sempre o mesmo array de eventos, esvaziado a cada `processar`; o callback que posta os eventos é criado uma vez. A saída ficou bit a bit igual: a caracterização do detector (snapshot) e `tools/test_analisar_tentativas.py` passam sem mudança, e um teste novo compara os eventos depois de um furo fora do múltiplo de 128 com os de alimentar o detector com o silêncio inteiro. Falta conferir no aparelho, numa escuta com troca de rota ou Bluetooth, que nada muda): `new Float32Array(furo)` sem limite no worklet (`escuta.worklet.ts:309`) e um array `eventos` por quantum (`detector.ts:144`): bloco fixo em laço e array reaproveitado. P. **Detector: só com teste de caracterização.**
- [x] **A10** (corrigido no código: o reprocesso e o envelope rodam num Worker de uso único, `revisao.worker.ts` com `revisaoCalculo.ts`, a mesma função dos dois lados, então os números são os mesmos bit a bit (caracterização em `tests/revisao-caracterizacao.test.ts`); as amostras vão transferidas ao abrir e copiadas no reprocesso; sem Worker, calcula na thread principal como antes. Com a tela cheia aberta por cima, a Revisão tira o player da página (pausado e sem fonte, URL revogada) e solta as amostras e o envelope, guardando só o zero; se a pessoa sai sem começar, o áudio é decodificado de novo e só o envelope refeito (`revisaoCarga.svelte.ts`). A decodificação em si (`decodeAudioData`) já era assíncrona e fica. Falta conferir no aparelho a tarefa longa e a memória com 200 s): a Revisão decodifica 200 s de áudio (~38 MB) e reprocessa tudo na thread principal (`Revisao.svelte:62-77`), e continua montada debaixo da tela cheia na próxima tentativa (`Timer.svelte:205`). Worker; pausar e soltar o player ao abrir a tela cheia. M.
- [x] **A11** (corrigido: o ouvinte sai ao soltar a gravação): o ouvinte de `ended` na faixa emprestada nunca é removido (`gravadorDeVideo.ts:103`): hoje inofensivo, vazaria se a tela cheia ficasse aberta entre tentativas. P.
- [x] **A12, medir** (chave pronta; falta a medição no aparelho, roteiro no cenário V3 de `docs/medicoes-desempenho.md`: o padrão continua `"interactive"`, e o Laboratório ganhou "Latência de áudio da escuta" interativa/equilibrada, registrada no relatório como `latenciaDaEscuta`; preferência antiga sem a chave lê `"interactive"`): a escuta usa `latencyHint: "interactive"` (`escutaNavegador.ts:22`); medir `"balanced"` (consumo e fps) conferindo que a precisão do apito não muda. P.

**Os 3 que mais afetariam o fps com bateria baixa:** A2, A4 e A3 (e o A1 logo atrás: com a câmera lenta o recuo de 8 s dispara mais).

## 8g. Revisão local das PRs #100 a #113 (2026-12-09)

O revisor automático estava sem créditos; a mesma revisão rodou localmente (só leitura). 1 P1 (a varredura do diagnóstico da câmera não cancela), 8 P2 e 29 P3, quase todos pré-existentes ou do código novo do diagnóstico. Nenhuma das 14 PRs muda comportamento de forma escondida. Itens R1 a R38 e a ordem sugerida em [`roadmap-revisao-local.md`](roadmap-revisao-local.md).

- [ ] [C] Implementar R1 a R38 (uma PR por grupo, teste que falha antes, catraca do Tezcat sem piorar).
- [ ] [R] Quando o limite do revisor voltar, refazer a revisão oficial (comando no próprio documento) e acrescentar o que ela sugerir.

## 9. Decisões do mantenedor (registro)

- **2026-11-24: zoom de pinça desabilitado em todo o app, a pedido do mantenedor** (`maximum-scale=1, user-scalable=no` em `src/app.html` e `touch-action: pan-x pan-y` no `html`; na tela cheia da gravação, `touch-action: none`). Motivo: a pinça mudava a escala da câmera e do overlay e atrapalhava os toques durante a tentativa. **Ressalva registrada:** isso contraria a WCAG 1.4.4 (redimensionar texto); fica mitigado porque o app segue o tamanho de fonte do sistema Android e usa `rem`. Se uma revisão de acessibilidade ou a Play Store questionar, a decisão foi do mantenedor, não uma omissão; reverter é voltar o viewport e tirar o `touch-action`.
- **2026-11-24: seleção azul e realce de toque desligados na tela cheia da gravação** (e o realce de toque em todo o app), também a pedido do mantenedor.
- **2026-11-24: botão de doação (PayPal) removido do app, a pedido do mantenedor** (seção em Ajustes, ponte `NkDoacao`/`PonteDoacao.kt`, chaves `doacao.*` e teste). "Qualquer coisa voltamos no futuro": o código está no histórico do Git antes desta data (commit `d00d82a` e anteriores) e no backup local do histórico completo.

## Parar e rearmar o timer em sequência (achado na review da PR #166, 2026-12-30)

- [ ] `desarmar` chama `stopService`, e o `onDestroy` só roda depois: se o Standby for tocado nesse intervalo, `PonteServico.ligar()` vê o serviço ativo e não o religa, e a sessão nova fica sem serviço em primeiro plano (e sem o silêncio). Anterior à opção de silêncio; a janela é de milissegundos.
