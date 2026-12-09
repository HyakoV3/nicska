# Calibração (Etapa 1)

Números, não impressões. Fonte: dois vídeos de treino de 2026-11-21 (WhatsApp, vídeo H.264 30 fps, áudio AAC): `20.08.56` (9 mm) e `20.09.06`
(.22). Áudio extraído em mono 48 kHz (ver `tests/fixtures/README.md`). **Sem gabarito de tiros ainda** (quantos tiros cada vídeo tem, ou o
tempo de um timer comercial): o que está abaixo é o que se vê na onda e no espectro.

## Apito

| Medida | Valor |
|---|---|
| Frequência | **2700 Hz** (bins de 50 Hz; fração do tom na energia do trecho ~0,55 a 0,60) |
| Duração | **~0,5 s** (começa com um transiente saturado; o nível pulsa por causa da compressão do áudio) |
| Atraso até o 1º tiro | 2,5 s (9 mm) e ~1,4 s (.22) |

A IPSC não manda frequência nem duração (só 1 a 4 s entre o "Stand by" e o sinal). Nenhum fabricante consultado publica a do timer (CED7000,
Pocket Pro, Kestrel KST1000 e AMG Lab Commander: só o Pocket Pro cita 1500 Hz, e é especificação do produto). O padrão do app é o que foi medido.

## Tiro

- Subida instantânea e saturada, seguida de **cauda de 0,5 a 1 s** (eco do estande e compressão do áudio).
- Consequência: **limiar fixo mais tempo morto não serve**. Contava 51 a 71 "disparos" por vídeo (a cauda e o ruído dentro dela).
- O detector usa uma **subida sobre a cauda**: o envelope (RMS de 2 ms) tem de passar de 2,2× a cauda de 4 ms atrás, que decai com constante
  de 60 ms, e de um piso de 0,05 (sensibilidade 0,6). Constante de 250 ms perdia o segundo tiro de um par a 100 ms.

## Primeiros resultados do detector (sem gabarito)

| Vídeo | Apito | Eventos de disparo | Observação |
|---|---|---|---|
| 9 mm (20.08.56) | 3,536 s | 18 | 1º tiro em 6,06 s |
| .22 (20.09.06) | 4,300 s | 18 (1 antes do apito, a 1,47 s) | 1º tiro em 5,74 s; o trecho final (31 a 34 s) é mais baixo e parece manuseio |

Pendente: gabarito de tiros, medir subida e pico, duração do eco e menor split real; conferir se o Opus a 64 kbps desloca o início do tiro
(o áudio aqui já é AAC de WhatsApp, mais comprimido que o do app); gravação crua do próprio app.

## Ferramenta: `tools/analisar-tentativas.py`

Analisa cada áudio de tentativa e escreve um relatório por tentativa (texto na tela e, com `--saida-json`, JSON). Só a biblioteca padrão do
Python (3.10 ou mais); o ffmpeg só é preciso para áudio que não seja WAV.

```bash
# um ou mais áudios: WAV direto; o .ogg/.webm do "Enviar áudio" do app passa pelo ffmpeg
python3 tools/analisar-tentativas.py tentativa-01.wav tentativa-02.ogg --saida-json relatorio.json
# com o backup do app: casa cada áudio com a sua tentativa pelo audio_sha256 e usa a sensibilidade e o tempo morto gravados nela
python3 tools/analisar-tentativas.py *.ogg --json backup.json
# com gabarito (timer comercial ou vídeo a 60 fps ou mais), em segundos desde o apito
python3 tools/analisar-tentativas.py *.wav --gabarito gabarito.csv --tolerancia-ms 20
# os testes (WAVs sintéticos gerados na hora; rodam no CI)
python3 tools/test_analisar_tentativas.py
python3 tools/test_analisar_tentativas_saida.py   # a saída inteira (texto, JSON, códigos de saída), byte a byte
```

`tools/analisar-tentativas.py` é só a linha de comando; o código mora ao lado, em `tools/tentativas_*.py` (`sinal`: constantes e Goertzel;
`detector`, `envelope` e `tom`: a cópia do detector; `wav`: leitura do áudio; `medidas` e `disparos`: o apito e cada tiro; `referencia`: gabarito,
documento do app e casamento; `analise`: o relatório de uma tentativa; `texto`: o relatório em texto). A saída esperada de
`test_analisar_tentativas_saida.py` fica em `tools/test_analisar_tentativas_saida.json`; só regrave (`--regravar`) quando a saída mudar de
propósito, revisando o diff.

O `gabarito.csv` tem `arquivo;disparos_s` (ex.: `tentativa-01.wav;1,48 1,73 1,98`). A referência é o gabarito do arquivo, se houver; senão os
`disparos_ms` da tentativa casada no JSON (o que o app guardou, já com as edições da revisão); senão nenhuma. O casamento pelo SHA-256 só funciona
com o arquivo **exatamente** como o app o enviou (o `audio_sha256` é dos bytes do Opus guardado); um WAV convertido dele não casa, e aí vale o gabarito.
O JSON sozinho, sem áudio, dá só o resumo do que foi guardado (contagem, splits, menor split).

O detector da ferramenta é uma cópia em Python de `src/lib/detector.ts` (em `tools/tentativas_detector.py`), com as mesmas constantes e os mesmos padrões (sensibilidade 0,6, tempo morto
60 ms, apito em 2700 Hz de `src/lib/apitoSom.ts`). `tools/test_analisar_tentativas.py` lê as constantes do TypeScript e falha se divergirem: mudou o
detector, muda a cópia. Conferido em 2026-12-08: nos dois vídeos de treino acima e num sinal sintético, a cópia dá **as mesmas amostras** de apito e
de disparo que o `analisar()` do TypeScript.

### O que cada número significa

| Campo (JSON) | Na tela | Significado |
|---|---|---|
| `envelope.ruido_fundo` | fundo | Mediana do envelope (RMS de 2 ms, escala 0 a 1) antes do apito: o ruído da baia. Também em dBFS (0 dB = fundo de escala). |
| `envelope.pico` | pico | O maior envelope do arquivo. |
| `parametros.piso`, `subida`, `tau_cauda_s` | detector | O limiar do detector: o envelope tem de passar do piso (da sensibilidade) **e** de 2,2× a cauda de 4 ms atrás, que decai com τ de 60 ms. |
| `apito.inicio_s` | apito | Início do apito (o zero da tentativa), achado pelo tom ou por uma subida que era tom. Sem apito, os tempos contam do início do arquivo. |
| `apito.fracao_tom` | fração | Goertzel na frequência do apito (±50 Hz): mediana, ao longo de 0,5 s, da fração da energia no tom em janelas de 20 ms, como o detector vê. O detector exige 0,3. |
| `apito.frequencia_medida_hz` | frequência medida | O bin de maior energia de 1000 a 5000 Hz (passo de 10 Hz) nos primeiros 100 ms do apito: confere se o padrão de 2700 Hz é o do timer usado. |
| `apito.duracao_tom_s` | tom por | Quanto tempo a fração ficou acima de 0,3 desde o início (janelas de 20 ms a cada 2,5 ms). |
| `disparos[].ms` | ms | Início de cada disparo detectado, em ms desde o apito (o mesmo número que o app guarda). Disparos antes do apito saem à parte e ficam fora da conta. |
| `disparos[].limiar` | limiar | O limiar que aquele disparo venceu: `max(piso, 2,2 × cauda)`. Acima do piso quer dizer que o tiro veio dentro da cauda de outro som. |
| `disparos[].margem` | margem | Pico ÷ limiar. Perto de 1: por pouco não foi contado (sensibilidade no limite). |
| `disparos[].pico_envelope`, `pico_dbfs`, `pico_amostra`, `saturadas` | pico dBFS, sat | Pico do envelope nos 20 ms depois do início; maior amostra; quantas amostras bateram em 0,99 (saturação do microfone). |
| `disparos[].subida_ms` | subida ms | Do início marcado (35% do pico) até o envelope chegar a 90% do pico. |
| `disparos[].cauda_ms` | cauda ms | Do pico até o envelope cair a 10% dele (−20 dB): o eco. "cortada" quando o disparo seguinte chegou antes. |
| `disparos[].nivel_rel_db` | rel dB | Pico em dB relativo à mediana dos picos da tentativa. |
| `disparos[].tom` | tom | Fração do tom do apito no trecho do disparo (0,3 ou mais o faria ser tomado por apito e ignorado). |
| `splits_ms`, `menor_split_ms` | splits, menor split | Intervalos entre disparos detectados e o menor deles. |
| `folga_tempo_morto_ms` | folga sobre o tempo morto | Menor split − tempo morto. Perto de zero: um split real mais curto seria engolido pelo tempo morto. |
| `referencia` | referência | Com gabarito ou tentativa casada: quantos disparos casaram (a ±`tolerancia_ms`), a diferença de cada um (detectado − referência), os perdidos e o menor split **real**. |
| `vizinhos` | vizinhos | Com referência: o que o detector contou e a referência não tem (baia vizinha, eco, manuseio), com o nível relativo. Sem referência: só **suspeitos**, disparos 10 dB ou mais abaixo da mediana; sem gabarito não dá para saber se são da baia vizinha. |

A saída sai 0, ou 1 se algum arquivo não pôde ser lido.

### O que ainda depende de gravações reais com gabarito **[R]**

A ferramenta está pronta, mas **nenhum número desta página saiu dela com gravação crua do app e gabarito**: só foi rodada em WAV sintético e nos
dois vídeos de WhatsApp acima (AAC, sem gabarito). Falta, na Etapa 1:

- gravar 10 a 20 tentativas com o app (áudio cru ou vídeo) e um gabarito (timer comercial ou vídeo a 60 fps ou mais), com baia vizinha, baia coberta,
  splits rápidos, recarga e transição (`roteiro-de-campo.md`);
- rodar a ferramenta com `--gabarito` e registrar aqui subida, pico, cauda (eco), nível dos vizinhos, menor split real e a diferença para o gabarito;
- rodar no mesmo disparo o áudio PCM e o Opus a 64 kbps do app e comparar `disparos[].ms` para ver se o Opus desloca o início do tiro;
- só então rever `SUBIDA`, `TAU_CAUDA_S`, o piso e o tempo morto em `src/lib/detector.ts` (e na cópia da ferramenta).
