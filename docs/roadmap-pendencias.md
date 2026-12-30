# Nicska — pendências

Tudo o que ainda **não** está feito ou validado (atualizado em 2026-12-30). O que já foi feito está resumido em [`archive/roadmap-implementadas.md`](archive/roadmap-implementadas.md), com links para os roadmaps completos; as ideias em aberto, em [`roadmap-ideas.md`](roadmap-ideas.md). Ao concluir um item, mova-o para [`archive/roadmap-pendencias-concluidas.md`](archive/roadmap-pendencias-concluidas.md) e resuma-o em `archive/roadmap-implementadas.md`.

Legenda: **[R]** depende do responsável (decisão, aparelho, conta) · **[C]** é com o Claude · **P1/P2/P3** prioridade.

## Estado atual

O app está no GitHub (público), com CI e releases. A versão final mais recente é a **0.1.15**; a **0.1.16** saiu só como candidata (`v0.1.16-rc2`, pré-lançamento; a `rc1` falhou no workflow e não tem release). O app foi criado no Play Console (ficha e declarações) e o AAB 0.1.16 para o **teste fechado está em andamento** ([`lojas.md`](lojas.md)). O que falta está abaixo e depende, em sua maioria, de **você** (aparelho, campo, decisões).

## Plano de ação

O que fazer e em que ordem (fases, trilhas, responsáveis): [`plano-de-acao.md`](plano-de-acao.md). A auditoria que o originou, com os achados e os erros dos próprios relatórios: `00-consolidado.md` da auditoria de 2026-11-23 (arquivo local).

## 1. Validar no aparelho real (o estado e o último APK gerado estão em [`apk-de-teste.md`](apk-de-teste.md)) **[R]**

- [ ] **Roteiro passo a passo com folha de anotação** (escuta com tela bloqueada primeiro, 2 aparelhos, Etapa 1): [`roteiro-de-campo.md`](roteiro-de-campo.md).
- [ ] Compartilhar o áudio como Ogg (WhatsApp, Business, Telegram, Signal) e anotar se vira áudio, nota de voz ou documento (I-02, passo 5).
- [ ] **Batidas** (2 ou 3): ritmo novo (até 1 s entre elas, confirmação de 600 ms, APK 019); limiar de 7 m/s² nas 4 posições do celular; taxa real do `devicemotion`; batida que cancela (graça de 0,8 s).
- [ ] Voz "Standing by" (Spruce, seca) e tela "STAND BY": volume com abafador, não atrapalhar o detector, comportamento com fone/Bluetooth (t0 estimado).
- [ ] Importar/abrir JSON recebido de outro app; ranking com pessoas reais.
- [ ] Redesenho de UX (abas do histórico, Resultado, barra de ação fixa acima das abas; o Descartar hoje é a lixeira na pílula de enviar).
- [ ] **Silenciar o celular enquanto o timer está armado** (I-06, 0.1.16): validado só em emulador Android 17. Conferir num Samsung e num Android anterior ao 15: liga e desfaz ao parar, com erro e com o app encerrado; o apito e a voz continuam audíveis; revogar o acesso não derruba o serviço.
- [ ] Apito com mais de uma baia ativa: conferir no estande a janela do apito.
- [ ] Temas (6 paletas + Alto contraste) com o tema do sistema trocando com o app aberto; barras do Android (status e navegação) nas cores do tema (APK 017): confirmar no celular do responsável, onde a barra de baixo era branca; alguns fabricantes forçam essa cor.
- [ ] **Acento = Vermelho Óptico** (playbook v1.1): conferir no celular se o botão principal e o cronômetro ativo (`--tempo-*`, mesma família de cor) não se confundem; reverter é um commit.
- [ ] Vírgula da Sora no cronômetro com um tempo real (UX-20, P3).
- [ ] Trilha 1A da auditoria (CONS-001, 002, 008, 009: percurso no resultado, revisão montada com id estável, confirmação ao descartar, Parar visível em todas as abas): feita no código e coberta pelo e2e (verde na `main`); falta conferir no aparelho.
- [ ] **Spike de vídeo S1/S2/S3** (ferramenta já na `main`, mesclada): instalar o APK, Ajustes, rodapé, Teste de câmera; rodar os 7 passos e colar o relatório. Passo a passo e critérios: [`spike-video.md`](spike-video.md). Decide 1080p, 60 fps, 4K e se a câmera nativa vira necessária.
- [ ] **Vídeo no aparelho (APK 046)**: câmera da prévia emprestada ao gravador; dois gravadores no mesmo microfone sem picotar o detector; pulo ao disparo no quadro certo (deslocamento áudio × vídeo); duração do WebM; tela cheia (barras escondidas, Voltar, segurar 1 s para parar, TalkBack); overlay ao vivo × resultado; **exportar "Com os tempos"** (qual motor roda, tempo e tamanho de 30 s, MP4 no WhatsApp, memória em 3 min); envio do WebM cru no WhatsApp.
- [ ] Etapa 7: validação no estande contra um timer comercial (critérios da seção 9 do roadmap arquivado, `teste-de-uso.md`).

## 2. Decisões do responsável **[R]**

- [ ] **Licença da voz "Spruce"** (serviço neural): ler os Termos e Políticas vigentes sobre redistribuir o áudio em app MIT/loja; sem isso, trocar por TTS de API com licença clara ou voz livre (`licencas-de-terceiros.md`). **Urgente:** o repositório e os releases já são públicos com o arquivo, e a publicação na Play está em andamento.
- [x] Voz ligada por padrão, com o aviso único no primeiro Standby (decisão D2 do [`plano-de-acao.md`](plano-de-acao.md); o aviso está no app).
- [ ] "Reload and Standing By" entra? (padrão desligado, aviso de treino).
- [ ] **Batidas com a tela bloqueada** (pedido de 2026-11-22): hoje a tela fica acesa (`wakeLock`) e a WebView para o sensor ao bloquear. Para funcionar bloqueada, só com serviço nativo em primeiro plano lendo o acelerômetro (bateria, indicador permanente). Decidir se vale.
- [x] **Calibrar:** aba removida (2026-11-23); o áudio cru da Etapa 1 vem das tentativas normais do Cronômetro ("Enviar áudio").
- [ ] Ícone do app: hoje PNG da fase 2 (gerador `tools/gerar-icone-do-app-png.py`); o ícone monocromático (Android 13+) foi devolvido em 2026-11-24, **conferir no aparelho** (aparece menor que o colorido: zona segura de 66%) e a nova silhueta de cronômetro da notificação.
- [ ] Ícone: trocar para os SVG do responsável (fase 4), quando forem enviados; o `design/icone/icone.svg` é o legado.
- [ ] Etapa 10/11: pilha do site, identidade (apelido com código ou conta), privacidade, opção de confiança dos dados (seção 7 do roadmap arquivado).

## 3. Etapa 0: repositório

- [x] `HyakoV3/nicska` criado, público, sem co-autoria; CI verde; releases pelo `release.yml`.
- [x] Ícones de música da interface removidos (CONS-040): `icones.json` tem só os 11 em uso.
- [x] Revisão automática das PRs (Vandame, `claude-code-review.yml`), de novo a cada push.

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

As ideias em aberto, com o estado de cada uma, estão em [`roadmap-ideas.md`](roadmap-ideas.md). Aqui ficam só as que dependem de ação sua:

- Entrega dos APKs: via GitHub Releases (workflow `release.yml`).
- [ ] **Validar no aparelho (entrou depois do APK 046; usar a release atual)**: vibração 3/2/1 (durações dos toques), 4K (esquenta? recua?), tela cheia da reprodução (o `requestFullscreen()` num contêiner pode não funcionar no WebView do Tauri), limpeza de órfãos, trocar percurso, `.srt` no WhatsApp, taxa do sensor. Além disso (seção 1): I-01 batidas, I-03 voz, vídeo V1 a V3.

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

## 8d. Modo leve e desempenho de vídeo **[R]**

Feito no código (L-01 a L-05, [detalhes](archive/roadmap-pendencias-concluidas.md)). Falta, no aparelho:

- [ ] Medir o ganho do modo leve (cenário V4 de [`medicoes-desempenho.md`](medicoes-desempenho.md)) e decidir se entra no padrão ou só como sugestão.
- [ ] **L-02** (prévia sem imagem, chave do Laboratório): bateria baixa, 60 s ou mais, com e sem a chave; fps do arquivo com `ffprobe`; o vídeo salvo tem a duração toda; a prévia volta na tentativa seguinte (cenário V1). Decidir se o modo leve passa a ligá-la.
- [ ] A ponte `NkMemoria` responde e o relatório traz a memória; o "Copiar resumo" funciona no WebView do Tauri.

## 8e. Qualidade: Tezcat strict e duplicação

Feito ([plano](plano-qualidade-tezcat.md) Q0 a Q8, [detalhes](archive/roadmap-pendencias-concluidas.md)): 0 FAIL, 0 WARN, baseline vazio; a catraca é `npm run tezcat`, local.

- [ ] [R] Conferir no aparelho o que as refatorações tocaram (ver o plano).
- [ ] [R] Passo do Tezcat no CI: não feito, porque o repositório do Tezcat é privado.

## 8f. Auditoria de vídeo, desempenho, memória e energia (rodada 1)

A1 a A12 estão no código ([achados e consertos](archive/roadmap-pendencias-concluidas.md)). **Falta conferir no aparelho [R]:**

- [ ] A1: Standby com a câmera lenta (permissão na tela, câmera fria) sai com a prévia e o vídeo.
- [ ] A2: adaptação automática com bateria baixa de verdade (cenário V1, fps do arquivo); o limiar térmico 2 ainda precisa de calibração.
- [ ] A3: aviso de câmera lenta no enquadrar.
- [ ] A4 e A12: medir os cenários V3 (prévia × caixas opacas; latência da escuta interativa × equilibrada).
- [ ] A5: memória ao exportar um vídeo longo em 4K.
- [ ] A7 e A8: carga com o modo leve em tela de 90 a 120 Hz; medidor de fps quando a prévia abre depois.
- [ ] A9 e A10: escuta com troca de rota ou Bluetooth sem mudança; Revisão de 200 s sem travar.

## 8g. Revisão local das PRs #100 a #113 (2026-12-09)

O revisor automático estava sem créditos; a mesma revisão rodou localmente (só leitura). 1 P1 (a varredura do diagnóstico da câmera não cancela), 8 P2 e 29 P3, quase todos pré-existentes ou do código novo do diagnóstico. Nenhuma das 14 PRs muda comportamento de forma escondida. Itens R1 a R38 e a ordem sugerida em [`roadmap-revisao-local.md`](roadmap-revisao-local.md).

- [x] [C] R1 a R38 implementados (PRs #115 a #123).
- [ ] [R] O revisor voltou a funcionar: decidir se ainda vale refazer a revisão oficial das PRs #100 a #113 (comando no próprio documento).

## 9. Decisões do mantenedor (registro)

- **2026-11-24: zoom de pinça desabilitado em todo o app, a pedido do mantenedor** (`maximum-scale=1, user-scalable=no` em `src/app.html` e `touch-action: pan-x pan-y` no `html`; na tela cheia da gravação, `touch-action: none`). Motivo: a pinça mudava a escala da câmera e do overlay e atrapalhava os toques durante a tentativa. **Ressalva registrada:** isso contraria a WCAG 1.4.4 (redimensionar texto); fica mitigado porque o app segue o tamanho de fonte do sistema Android e usa `rem`. Se uma revisão de acessibilidade ou a Play Store questionar, a decisão foi do mantenedor, não uma omissão; reverter é voltar o viewport e tirar o `touch-action`.
- **2026-11-24: seleção azul e realce de toque desligados na tela cheia da gravação** (e o realce de toque em todo o app), também a pedido do mantenedor.
- **2026-11-24: botão de doação (PayPal) removido do app, a pedido do mantenedor** (seção em Ajustes, ponte `NkDoacao`/`PonteDoacao.kt`, chaves `doacao.*` e teste). "Qualquer coisa voltamos no futuro": o código está no histórico do Git antes desta data (commit `d00d82a` e anteriores) e no backup local do histórico completo.

## Parar e rearmar o timer em sequência (achado na review da PR #166, 2026-12-30)

- [ ] `desarmar` chama `stopService`, e o `onDestroy` só roda depois: se o Standby for tocado nesse intervalo, `PonteServico.ligar()` vê o serviço ativo e não o religa, e a sessão nova fica sem serviço em primeiro plano (e sem o silêncio). Anterior à opção de silêncio; a janela é de milissegundos.
