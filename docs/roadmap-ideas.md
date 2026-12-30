# Nicska — roadmap de ideias

Ideias em aberto: ainda não decididas ou só parcialmente feitas. Nada aqui está prometido: cada uma vira trabalho (e item de [`roadmap-pendencias.md`](roadmap-pendencias.md)) só depois de o responsável aprovar. O que já está feito vai para [`archive/roadmap-implementadas.md`](archive/roadmap-implementadas.md); o texto completo das ideias feitas, com decisões e revisões, está em [`archive/roadmap-ideas-feitas.md`](archive/roadmap-ideas-feitas.md), e o que falta validar no aparelho, nas pendências. Atualizado em 2026-12-30.

## Em aberto

| Ideia | Estado | O que falta |
|---|---|---|
| I-01 batidas pelo microfone | parcial (o detector de início de som existe) | adiar; só se o acelerômetro falhar no estande |
| I-01 batidas com a tela bloqueada | aberta, grande | serviço nativo lendo o acelerômetro (decisão nas pendências) |
| I-01 fala ("standby" por voz) | aberta, grande | só com módulo nativo e modelo offline (avaliar sherpa-onnx antes de Vosk) |
| I-03 "Reload and Standing By" | aberta; recomendação: cortar | manda recarregar a arma; se entrar, desligada por padrão e com aviso (decisão nas pendências) |
| I-03 "voz normal" como opção | aberta, baixa | outro arquivo de voz e um seletor |
| I-04 importar vídeo de fora | parcial (as peças existem) | rodar o `detector.ts` na trilha do vídeo importado; fazer depois do campo (exportar `.srt` já foi feito) |
| V4 quadro a quadro e comparação | aberta | WebCodecs; medir contra o detector |
| Posição ajustável do overlay | aberta | hoje só liga e desliga partes |
| `mp4-muxer` → Mediabunny | aberta | licença MPL-2.0 (decisão do responsável); juntar com a V4 |
| Avatar viajar no JSON/backup (P0b) | aberta, bloqueada | CSP ativa, validador de cabeçalho, opt-in |
| Varredura "Testar apito" | aberta, só se o apito for fraco | preferência, tela e frequência guardada (o aliasing do `tanh` já foi medido: sem problema) |
| Histórico: editar outros campos | parcial (pontuação e percurso já se editam) | data e demais campos; disparos continuam na Revisão |
| Nota de desempenho estilo fliperama (S, A, B, C, D) | aberta | derivar do HF ou dos seus tempos; não parecer classificação oficial |
| Parar a gravação sem segurar 1 s (ideia do mantenedor, 2026-11-24) | aberta, só ideia | alternativas: toque duplo, deslizar ou toque simples com desfazer; reavaliar se o diagnóstico mostrar travada no fim da fase "correndo" |
| Salvar fixo embaixo | aberta | decidir junto com o teste da barra fixa (teclado aberto) |
| Ícone em quadrado (fase 3) | aberta | só se for usado fora do overlay (`marca-nicska.webp` é 154 × 192) |

## I-01 — Standby sem tocar na tela (fala ou batidas)

As **batidas pelo acelerômetro** estão feitas (`src/lib/batidas.ts`). Em aberto: fala, batidas pelo microfone e com a tela bloqueada (tabela acima). Cuidados que continuam valendo: falso positivo é pior que falso negativo (um apito sem querer no meio da linha); a fala exigiria o microfone aberto na espera (opt-in e com limite de tempo). [Texto completo](archive/roadmap-ideas-feitas.md#i-01--ativar-o-standby-sem-tocar-na-tela-fala-ou-batidas).

## I-02 — Áudio como Ogg/Opus

Feita; falta o teste nos aplicativos (pendências §1). [Texto completo](archive/roadmap-ideas-feitas.md#i-02--enviar-o-áudio-da-tentativa-como-oggopus-trazido-do-bibliotecamusical).
