# Medições de desempenho do vídeo

Como medir se a gravação de vídeo segura os quadros, e se o modo leve ([`roadmap-ideas.md`](roadmap-ideas.md), L-01 a L-03) ajuda. Nasceu do problema do celular com bateria baixa perdendo fps ao gravar (§8b de [`roadmap-pendencias.md`](roadmap-pendencias.md)). O que importa para o Nicska é o **vídeo final** e as **estatísticas**; a imagem exibida no WebView pode piorar se isso liberar CPU.

O método vem do `docs/medicoes-redmi-12c.md` do BibliotecaMusical (linha de base, um cenário por vez, commit anotado em cada medição), mas aqui a fonte principal é o **relatório do próprio app**, e o adb só completa o que ele não mede. Não repetir aqui os campos do relatório (ver `src/lib/video/desempenho.ts`), o spike ([`spike-video.md`](spike-video.md)) nem a história do travamento (§8b).

## 1. Antes de medir

- APK **release** (o de depuração distorce), gerado como em [`apk-de-teste.md`](apk-de-teste.md). Anote a versão e o commit.
- Anote o aparelho: modelo, RAM, Android e versão do WebView (o `userAgent` vem no relatório).
- Ajustes, Laboratório: **medir desempenho** ligado (é o padrão). Apague os relatórios antigos (o app guarda só os 10 últimos).
- Feche outros apps com WebView. Mesmo lugar, mesma luz, câmera traseira, mesma duração (60 s ou mais por gravação).
- Anote se o aparelho está na tomada, o nível da bateria e se a economia de energia está ligada. Carregando, os números de bateria e de calor saem distorcidos.

## 2. Fonte principal: o relatório

Ajustes, Diagnóstico de desempenho, Compartilhar (arquivo `nicska-desempenho-<data>.json`). O que ler em cada cenário, na fase `correndo`:

| Campo | Pergunta que responde |
|---|---|
| `cameraEntregue` (fps, p50/p95, `lentos`) | a câmera entregou os quadros que pedimos? |
| `quadrosDoVideo` (descartados, `fpsReal`) | a prévia descartou quadros? |
| `pedacosDeVideo` (intervalos do gravador) | o gravador atrasou? (nominal 1000 ms) |
| `fases.correndo` (p95 do rAF, quantos passaram de 33/50/100 ms) | a interface travou? |
| `tarefasLongas` | a thread principal ficou presa? |
| `bateria`, `energia` (economia, `termico`) | em que estado o aparelho estava, no início e no fim? |
| `laboratorio` | quais chaves estavam ligadas (para comparar A e B) |
| `adaptacao` (motivos, `qualidadeEscolhida`) | a gravação se adaptou sozinha à energia (A2)? Por quê (`economia`, `bateria`, `termico`) e o que a pessoa tinha escolhido; `qualidadePedida`, `modoLeve` e `previaSemImagem` já são os efetivos |

Três a cinco gravações por condição bastam: cada relatório já traz p50/p95 por dentro. Exporte a cada 10 relatórios (o app guarda 10).

A lista de Diagnóstico de desempenho já marca "bateria baixa ou economia no início" quando a gravação começou com 15% ou menos fora da tomada, ou com a economia ligada (mesma regra do aviso da tela cheia, sobre `bateria.inicio` e `energia.inicio`). Não precisa anotar à mão. Também marca "modo leve", "prévia sem imagem", "adaptada (motivo)" e "sem bloqueios de toque".

## 3. Complementos por adb (só o que o relatório não mede)

O pacote é `io.github.hyakov3.nicska`. Fora da tomada, ou com adb por Wi-Fi.

- Memória: `adb shell dumpsys meminfo io.github.hyakov3.nicska` e a do renderizador da WebView (`sandboxed_process`; ache o PID com `ps -A | grep sandboxed`).
- CPU por thread do renderizador: `adb shell top -H -p <pid>`.
- Calor e bateria: `adb shell dumpsys battery` e `dumpsys thermalservice` a cada 30 s numa gravação de 5 min.
- Consumo: `dumpsys batterystats --reset`, gravar, `dumpsys batterystats` (com `dumpsys battery unplug` se estiver na tomada; depois `dumpsys battery reset`).
- Fps do arquivo gravado: `ffprobe -count_frames -select_streams v -show_entries stream=nb_read_frames,r_frame_rate arquivo.webm`.
- Só se precisar de traço de Performance: build release com a feature `devtools` (não existe hoje; seria nas duas pontas da comparação e nunca publicado).

## 4. Cenários

| # | Cenário | Para quê |
|---|---|---|
| V1 | 720p30, bateria acima de 80% sem economia **×** 15% ou menos com economia ligada | o caso do problema original (motorola edge 30 pro) |
| V2 | 1080p30 e 720p60, carregado e sem economia | reavaliação pedida no §8b |
| V3 | Laboratório A/B no mesmo APK: overlay ao vivo sim/não; taxa 60/30/10 Hz; gravar vídeo sim/não; bloqueios de toque sim/não (0.1.3 × 0.1.2, §8b; o viewport não muda); latência de áudio da escuta interativa/equilibrada (A12, abaixo) | quanto cada chave custa |
| V4 | Modo leve ligado **×** desligado, mesmo APK e mesma bateria (depois do L-01). Para medir o modo leve com a prévia sem imagem numa rodada só, ligue no Laboratório "Modo leve inclui a prévia sem imagem" | o ganho do modo leve |
| V5 | 5 minutos gravando | calor e queda de fps ao longo do tempo |

**Adaptação automática (A2):** com bateria em 15% ou menos fora da tomada, economia ligada ou estado térmico 2 ou mais, a tela cheia aplica sozinha o modo leve, a prévia sem imagem na corrida e o teto de 1080p30 (a faixa diz "a gravação foi adaptada"). No lado "15% com economia" do V1 ela entra por padrão: para medir o V1 como antes (sem adaptação), desligue no Laboratório "Adaptar a gravação à bateria baixa e ao calor"; para medir o ganho da adaptação, faça o lado fraco com ela ligada e desligada e compare o fps **do arquivo** (`ffprobe`), porque a prévia fica sem imagem na corrida.

**Custo de composição da prévia (V3, auditoria A4):** a prévia compõe a câmera em resolução cheia, em tela cheia, a cada quadro, e o overlay ao vivo fica por cima. Com a GPU limitada (bateria baixa, calor) essa composição pode tirar quadros do codificador. No modo leve e na adaptação o overlay ao vivo já usa caixas opacas (sem a mistura translúcida com a câmera; a Revisão e a exportação seguem translúcidas). Para saber quanto cada parte custa, no mesmo APK, mesma qualidade (1080p30) e mesma bateria, com o modo leve ligado em Ajustes (para o overlay só com o essencial):

| Condição | Laboratório | O que muda |
|---|---|---|
| A | prévia sem imagem desligada, overlay ao vivo ligado, modo leve ligado | linha de base do modo leve: câmera + caixas opacas |
| B | prévia sem imagem **ligada**, resto igual a A | sem a composição da câmera na tela |
| C | overlay ao vivo **desligado**, resto igual a A | sem as caixas (só a câmera) |
| D | A com o modo leve **desligado** (caixas translúcidas e overlay completo) | o que as caixas opacas e o overlay essencial pouparam |

Compare o fps **do arquivo** (`ffprobe`) e os `pedacosDeVideo` em cada uma (o `cameraEntregue` some em B, porque o `<video>` fica sem imagem), três gravações de 60 s por condição, no lado fraco do V1 (15% ou menos com economia) e com a adaptação desligada no Laboratório (senão ela liga a prévia sem imagem sozinha na corrida). Se B ganhar bem mais que C e D, vale reduzir o custo da prévia na corrida (por exemplo, imagem menor ou com menos atualizações), sempre sem zerar o `fluxo` nem desligar a prévia; se não, a prévia não é o gargalo.

**Latência de áudio da escuta (A12, parte do V3):** o padrão continua `latencyHint: "interactive"` até haver medição. No Laboratório, "Latência de áudio da escuta" troca para "Equilibrada" (`"balanced"`); vale na próxima tentativa, o relatório guarda `latenciaDaEscuta` e o resumo marca "escuta equilibrada". Compare, no mesmo aparelho, mesma bateria e mesmo cenário (720p30, 5 tentativas de cada lado, alternando):

1. Consumo e fps: `dumpsys batterystats` (seção 3), fps **do arquivo** (`ffprobe`) e o fps entregue e o p95 do relatório.
2. Precisão do apito: as mesmas tentativas, com o apito do próprio app e tiros (ou palmas) em instantes conhecidos. O tempo do 1º tiro e os splits não podem mudar mais que a tolerância do detector. O `"balanced"` costuma aumentar o atraso de saída (o apito tocado pelo app sai mais tarde que o agendado) e o tamanho do bloco de entrada, então confira o zero com o apito do app e também com um apito externo.
3. Decisão: trocar o padrão só se o `"balanced"` ganhar em consumo ou fps **e** os tempos ficarem iguais; senão, a chave fica só como diagnóstico. Anote as linhas na tabela da seção 5 com "A12 interactive" ou "A12 balanced" no cenário.

Para a prévia sem imagem (L-02), repita V1 com e sem ela e compare o fps **do arquivo** (`ffprobe`), não o do relatório: sem a prévia o fps entregue medido pelo `<video>` some.

**Critério de sucesso:** o mesmo do S1 do spike, 28 fps reais ou mais e no máximo 1% de quadros perdidos, com o detector ligado.

## 5. Resultados

Uma linha por condição, com o nome do JSON exportado. O botão **Copiar resumo** (Ajustes, Diagnóstico de desempenho) copia uma linha por relatório já neste formato. Os campos que o app não sabe (o commit do APK, por exemplo) ficam como estão ou com "?". Na coluna de energia, `12%` é a bateria (`+` = carregando), `eco 1/0` a economia de energia e `T` o estado térmico (0 a 6), no início → no fim. A última coluna começa com o `quando` do relatório, que é a chave dele no JSON. Se a área de transferência falhar, o texto aparece numa caixa para copiar à mão.

| Data | Aparelho / RAM / WebView | APK (versão, commit) | Cenário | Bateria, economia, térmico (início → fim) | fps entregue (correndo) | p95 do rAF | Descartados | JSON / observações |
|---|---|---|---|---|---|---|---|---|
| | | | | | | | | |

## 6. Auditoria de vídeo (adendo)

A auditoria 17 do Nicska (local, em `docs/privado/`) é anterior ao vídeo. Ao revisar desempenho, conferir:

- liberação das faixas da câmera, do `requestAnimationFrame` e do `requestVideoFrameCallback` ao sair da tela cheia;
- laço do overlay limitado pela taxa (`deveAtualizar`);
- dois gravadores no mesmo microfone, sem picotar o detector;
- `limpezaDeOrfaos` dos vídeos;
- comportamento com economia de energia e calor.

Arquivos de partida: `src/lib/video/*` (câmera, gravador, motores, overlay, prévia, política, capacidades), `TelaCheia.svelte`, `escuta.ts`, `escutaGravador.ts` e `escuta.worklet.ts`.
