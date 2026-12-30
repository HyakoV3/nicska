# Changelog

## [0.1.17] (2026-12-30)

### Mudanças

#### Novidades

* Voltar volta um passo e, na tela inicial, dois toques para sair (#173)

#### Correções

* texto de botões, abas e rótulos não é mais selecionável (#172)

#### Documentação

* atualiza a documentação e organiza os roadmaps (#171)
* link do vídeo do Play e países da faixa (#170)

<!-- tezcat: nicska v0.1.17 | Svelte 5 · SvelteKit -->

### 🔬 Code Quality

* ✅ **SRP** (Single Responsibility Principle).
* ✅ **OCP** (Open/Closed Principle).
* ✅ **LSP** (Liskov Substitution Principle).
* ✅ **ISP** (Interface Segregation Principle).
* ✅ **DIP** (Dependency Inversion Principle).
* ✅ **Clean Code** (tamanho, nesting, parâmetros).

* 🟢 Score médio **99.9/100** — 692/692 classe(s) aprovada(s).

## [0.1.16] (2026-12-30)

### Mudanças

#### Novidades

* silenciar o celular enquanto o timer está armado (#166)

#### Correções

* inclui o armv7 no APK e no AAB (#165)

#### Automação

* o Vandame revisa de novo a cada push na PR (#167)

<!-- tezcat: nicska v0.1.16 | Svelte 5 · SvelteKit -->

### 🔬 Code Quality

* ✅ **SRP** (Single Responsibility Principle).
* ✅ **OCP** (Open/Closed Principle).
* ✅ **LSP** (Liskov Substitution Principle).
* ✅ **ISP** (Interface Segregation Principle).
* ✅ **DIP** (Dependency Inversion Principle).
* ✅ **Clean Code** (tamanho, nesting, parâmetros).

* 🟢 Score médio **99.9/100** — 688/688 classe(s) aprovada(s).

## [0.1.15] (2026-12-29)

### Mudanças

#### Novidades

* links para nicska.app, política de privacidade e contato (#162)
* nicska.app com política de privacidade e telas do app (#160)
* meta de tempo e de hit factor (#159)
* calibrar a sensibilidade pelo número de tiros (#158)
* par time de treino, sem microfone (#157)
* ajuda longa vira uma linha com ícone de informação (#156)

#### Correções

* recusa o vídeo com os tempos que saiu cortado (#155)

#### Documentação

* ideia I-05, página Novidades no site (#163)

#### Manutenção

* o site mudou para o repositório nicska-landingpage (#161)

<!-- tezcat: nicska v0.1.15 | Svelte 5 · SvelteKit -->

### 🔬 Code Quality

* ✅ **SRP** (Single Responsibility Principle).
* ✅ **OCP** (Open/Closed Principle).
* ✅ **LSP** (Liskov Substitution Principle).
* ✅ **ISP** (Interface Segregation Principle).
* ✅ **DIP** (Dependency Inversion Principle).
* ✅ **Clean Code** (tamanho, nesting, parâmetros).

* 🟢 Score médio **99.9/100** — 682/682 classe(s) aprovada(s).

## [0.1.14] (2026-12-26)

### Mudanças

#### Novidades

* backup completo em .zip com o áudio e, se quiser, os vídeos (#153)

#### Correções

* separa o deslocamento do apito do espaçamento entre os tiros nas checagens de tempo (#151)

#### Manutenção

* compilar o APK de teste nas PRs do Android e conferir as permissões num script só (#149)
* sem cache do npm nos runners locais (o restore levava ~6 min por job) (#148)

<!-- tezcat: nicska v0.1.14 | Svelte 5 · SvelteKit -->

### 🔬 Code Quality

* ✅ **SRP** (Single Responsibility Principle).
* ✅ **OCP** (Open/Closed Principle).
* ✅ **LSP** (Liskov Substitution Principle).
* ✅ **ISP** (Interface Segregation Principle).
* ✅ **DIP** (Dependency Inversion Principle).
* ✅ **Clean Code** (tamanho, nesting, parâmetros).

* 🟢 Score médio **99.9/100** — 664/664 classe(s) aprovada(s).

## [0.1.13] (2026-12-24)

### Mudanças

#### Correções

* espaço vertical entre as linhas de botões da tentativa (#146)

#### Documentação

* aviso da troca de pacote da 0.1.11 e como migrar o histórico (#145)

<!-- tezcat: nicska v0.1.13 | Svelte 5 · SvelteKit -->

### 🔬 Code Quality

* ✅ **SRP** (Single Responsibility Principle).
* ✅ **OCP** (Open/Closed Principle).
* ✅ **LSP** (Liskov Substitution Principle).
* ✅ **ISP** (Interface Segregation Principle).
* ✅ **DIP** (Dependency Inversion Principle).
* ✅ **Clean Code** (tamanho, nesting, parâmetros).

* 🟢 Score médio **99.9/100** — 645/645 classe(s) aprovada(s).

## [0.1.12] (2026-12-24)

> **⚠️ Atenção ao atualizar de 0.1.10 ou anterior:** a partir do 0.1.11 o identificador do pacote Android passou de `io.github.hyakov3.nicska` para `app.nicska` (exigência do Play Console). Para o Android são apps diferentes: **o APK novo não atualiza o antigo, instala ao lado, vazio**, e o histórico, o áudio e o vídeo continuam no app antigo. Antes de desinstalar o antigo, exporte o backup nele e importe no novo (Ajustes → Dados e backup). O backup leva só os números das tentativas, **não o áudio nem o vídeo**: compartilhe esses pelo app antigo se quiser guardá-los. Do 0.1.11 em diante o identificador não muda mais e as atualizações são normais.

### Mudanças

#### Correções

* o teste do Timer espera os botões e tolera o jitter do detector (#144)
* botões da tentativa em linhas fixas, sem o rótulo Vídeo/Áudio quebrando letra por letra (#139)

#### Automação

* bump taiki-e/install-action (#143)
* bump @sveltejs/vite-plugin-svelte (#142)
* bump the tudo group with 2 updates (#137)
* bump the tudo group across 1 directory with 2 updates (#136)
* bump the tudo group across 1 directory with 5 updates (#138)

#### Manutenção

* Dependabot uma vez por mês em vez de toda semana (#140)

<!-- tezcat: nicska v0.1.12 | Svelte 5 · SvelteKit -->

### 🔬 Code Quality

* ✅ **SRP** (Single Responsibility Principle).
* ✅ **OCP** (Open/Closed Principle).
* ✅ **LSP** (Liskov Substitution Principle).
* ✅ **ISP** (Interface Segregation Principle).
* ✅ **DIP** (Dependency Inversion Principle).
* ✅ **Clean Code** (tamanho, nesting, parâmetros).

* 🟢 Score médio **99.9/100** — 645/645 classe(s) aprovada(s).

## [0.1.11] (2026-12-16)

> **⚠️ Atenção ao atualizar de 0.1.10 ou anterior:** a partir do 0.1.11 o identificador do pacote Android passou de `io.github.hyakov3.nicska` para `app.nicska` (exigência do Play Console). Para o Android são apps diferentes: **o APK novo não atualiza o antigo, instala ao lado, vazio**, e o histórico, o áudio e o vídeo continuam no app antigo. Antes de desinstalar o antigo, exporte o backup nele e importe no novo (Ajustes → Dados e backup). O backup leva só os números das tentativas, **não o áudio nem o vídeo**: compartilhe esses pelo app antigo se quiser guardá-los. Do 0.1.11 em diante o identificador não muda mais e as atualizações são normais.

### Mudanças

#### Correções

* nome de pacote app.nicska, o que o Play Console exige (#133)

#### Manutenção

* code review e resolve de threads nos runners locais claude-review (#134)

<!-- tezcat: nicska v0.1.11 | Svelte 5 · SvelteKit -->

### 🔬 Code Quality

* ✅ **SRP** (Single Responsibility Principle).
* ✅ **OCP** (Open/Closed Principle).
* ✅ **LSP** (Liskov Substitution Principle).
* ✅ **ISP** (Interface Segregation Principle).
* ✅ **DIP** (Dependency Inversion Principle).
* ✅ **Clean Code** (tamanho, nesting, parâmetros).

* 🟢 Score médio **99.9/100** — 645/645 classe(s) aprovada(s).

## [0.1.10] (2026-12-15)

### Mudanças

#### Novidades

* aviso 'aplicativo independente' de Ajustes com Concordo; depois some e o texto fica fixo em Sobre (#126)

#### Automação

* bump taiki-e/install-action (#129)
* bump serde in /src-tauri in the tudo group (#127)
* bump gradle-wrapper (#128)
* bump the tudo group with 4 updates (#130)
* runner local via variável CI_RUNNER no ci.yml, sem apt quando as bibliotecas do Tauri já existem (#131)

<!-- tezcat: nicska v0.1.10 | Svelte 5 · SvelteKit -->

### 🔬 Code Quality

* ✅ **SRP** (Single Responsibility Principle).
* ✅ **OCP** (Open/Closed Principle).
* ✅ **LSP** (Liskov Substitution Principle).
* ✅ **ISP** (Interface Segregation Principle).
* ✅ **DIP** (Dependency Inversion Principle).
* ✅ **Clean Code** (tamanho, nesting, parâmetros).

* 🟢 Score médio **99.9/100** — 645/645 classe(s) aprovada(s).

## [0.1.9] (2026-12-10)

### Mudanças

#### Novidades

* histórico do CHANGELOG com o Tezcat de cada versão (0.1.0 a 0.1.7) e teste do bump sem tocar no CHANGELOG do repositório (#124)
* diagnóstico da câmera com varredura de resoluções e taxas e medição do fps entregue (#103)
* leitura das características da câmera pela ponte NkCamera (diagnóstico de fps) (#100)

#### Correções

* escuta e apito (R6, R7, R8, R20, R21) (#119)
* teto de fps do hardware separa tamanho inexistente de sem fps, usa o YUV e escolhe a câmera principal (R10, R11, R14) (#123)
* diagnóstico da câmera cancelável e sem quadro, gravador ou listener pendurado (R1 a R5, R15 a R17) (#121)
* rejeições tratadas em concluirTroca, compartilharArquivo e ouvirPedacosDoVideo (R22, R23, R24) (#120)
* encerrar segue com o áudio se a parada do vídeo falhar; SessaoDoTimer com invalidar() (R18, R19) (#117)
* ferramentas de voz (R9, R28 a R31) (#118)
* máximo e mínimo sem espalhar a lista, janela da linha e reprocesso com entradas inválidas (R25 a R27) (#116)
* Diagnóstico da câmera tolera falha por campo e erros de API antiga (R12, R13) (#115)
* teste de memória do motor A estável sob carga (duas coletas síncronas completas) (#89)

#### Código

* Escuta com API em funções de módulo (Tezcat) (#111)
* Apito com API em funções de módulo (Tezcat) (#110)
* Histórico, lista de tentativas e Timer divididos em partes menores (Tezcat) (#109)
* gravador de vídeo e BuildTask do Android em partes menores (Tezcat) (#105)
* classes de escuta, timer e detector em módulos menores (Tezcat) (#108)
* parâmetros em objeto nos módulos de src/lib (#107)
* revisão e estatísticas do spike divididas por assunto (Tezcat) (#106)
* zera os avisos do Tezcat nos scripts de tools/ (comparar-com-timer, ícone do app) (#104)
* voz do Standby em objetos de opções e passos pequenos, com teste de caracterização no CI (Tezcat) (#101)
* efeitos da tela cheia e entrega dos relatórios em módulos; vídeo com parâmetros agrupados (#102)
* analisar-tentativas em módulos tools/tentativas_*.py (mesma CLI e mesma saída, byte a byte) (#96)
* geradores de ícone do app em passos pequenos, com os recortes comuns em tools/icone_comum.py (#98)
* aninhamento, if encadeado e parâmetros em src/lib fora do vídeo, spike e testes do timer (Tezcat) (#97)
* comparar-com-timer.py em funções menores, critérios agrupados e teste de caracterização no CI (#91)
* aninhamento e métodos longos do vídeo em passos pequenos (vigia do tocador, entrada da exportação, prévia e reprodução) (#94)
* scripts de tools/ (contraste, movimento, traduções, site, mudanças) em funções pequenas, com testes de caracterização (#93)
* parâmetros agrupados no vídeo, na exportação e no overlay (contrato do motor num pedido só) (#92)
* ponte de compartilhar com o arquivo de envio em classe própria (Tezcat, Kotlin) (#90)

#### Documentação

* roadmap da revisão local das PRs #100 a #113 (R1 a R38) (#114)
* Tezcat zerado (0 FAIL, 0 WARN, baseline vazio) (#113)

#### Testes

* testes do timer, da escuta, do armazenamento, do desempenho e do gravador de vídeo divididos por assunto, com os falsos em módulos próprios (Tezcat) (#99)

#### Manutenção

* e2e sem estado vazado, catraca do Tezcat com duplicação e docs corrigidos (R32 a R38) (#122)
* baseline do Tezcat zerado (nenhuma violação conhecida oculta) (#112)
* site/ declarado como saída gerada no tezcat.toml (as fontes em tools/ continuam analisadas) (#95)
* baseline do Tezcat em strict (catraca: tools/tezcat.sh e npm run tezcat) (#88)

<!-- tezcat: nicska v0.1.9 | Svelte 5 · SvelteKit -->

### 🔬 Code Quality

* ✅ **SRP** (Single Responsibility Principle).
* ✅ **OCP** (Open/Closed Principle).
* ✅ **LSP** (Liskov Substitution Principle).
* ✅ **ISP** (Interface Segregation Principle).
* ✅ **DIP** (Dependency Inversion Principle).
* ✅ **Clean Code** (tamanho, nesting, parâmetros).

* 🟢 Score médio **99.9/100** — 644/644 classe(s) aprovada(s).

## [0.1.8] (2026-12-09)

### Mudanças

#### Novidades

* bump de versão e CHANGELOG com a lista de mudanças e o resultado do Tezcat (trazido do BibliotecaMusical) (#86)
* chave de Laboratório para a latência de áudio da escuta (interactive|balanced), registrada no relatório (A12) (#82)
* modo leve com prévia sem imagem, energia fraca e Copiar resumo nas medições de vídeo (#55)
* ferramenta de análise das tentativas da calibração (Etapa 1) (#50)
* interruptor de bloqueios de toque no Laboratório (§8b) (#48)
* memória do aparelho no relatório de desempenho do vídeo (L-03) (#45)
* prévia sem imagem na corrida, chave experimental do Laboratório (L-02) (#44)
* modo leve na gravação de vídeo (L-01) (#43)

#### Correções

* thread de áudio cobre o furo em bloco fixo e reaproveita o array de eventos do detector (A9) (#85)
* motor A fecha quadro e pedaço de som mesmo se o encode jogar, confere o AudioEncoder e guarda a causa do som que não decodifica (A5) (#84)
* Revisão solta o player e o áudio debaixo da tela cheia e reprocessa num Worker (A10) (#83)
* caixas opacas no overlay ao vivo do modo leve e da adaptação (A4) (#81)
* exportação com os tempos solta o som antes da imagem, junta o MP4 em pedaços e manda vídeo grande ao motor B (A5) (#78)
* câmera pede o fps mínimo com recuo e avisa quando abre abaixo do pedido (A3) (#79)
* laço do overlay ao vivo acorda na taxa e não a cada vsync (A7) (#80)
* medidor de quadros entregues religa no <video> da prévia quando ele ou o fluxo muda (A8) (#77)
* gravação se adapta sozinha à bateria baixa, à economia e ao calor (A2) (#76)
* faxina do vídeo presa ao id do vídeo e ocupada desde o Standby (A6, achados da revisão da #73) (#74)
* Standby espera a prévia que liga e o gravador lê o fluxo na hora (A1); faxina do banco em prioridade baixa (A6); ouvinte ended solto ao fim (A11) (#73)
* sem puxar para atualizar nem elástico de fim de rolagem (overscroll-behavior e OVER_SCROLL_NEVER) (#47)
* atualiza serde_json para 1.0.157 (RUSTSEC-2026-0649, 0650 e 0659) (#40)

#### Código

* navegação, pilha do Voltar, apito e lista de tentativas sem os avisos do Tezcat (Q8) (#72)
* preferências do vídeo e do Laboratório em módulos próprios; marca de uma vez no lugar do clone (Q3) (#71)
* spike sem os avisos do Tezcat; envio, reprodução, banco e gravação em peças rasas e parâmetros agrupados (Q8) (#70)
* gravador de vídeo em colaboradores (câmera, gravação em curso e fila do banco) (Q4) (#69)
* diagnóstico de desempenho em módulos; MedidorDeDesempenho só orquestra (Q3) (#68)
* testes de caracterização sem FAIL do Tezcat; geradores de sinal e dublês em peças pequenas (Q8) (#67)
* armazenamento de vídeos em duas camadas (gravação e espaço) (Q4) (#66)
* tema sem paletas escuras repetidas em @media; o Automático vira data-tema antes da pintura (Q1) (#65)
* vídeo escondido da exportação com o laço de quadros em módulo próprio e ouvintes em lote (Q6b) (#64)
* Timer com 11 métodos; abertura da câmera e agenda do apito em timerPartida (Q4) (#63)
* motor WebCodecs em peças pequenas, com o som e os codificadores em módulos próprios (Q6b) (#62)
* abertura da escuta em arquivo próprio e Escuta com 11 métodos (Q4) (#61)
* sem duplicação de marcação nos gráficos, em Ajustes e no JS de perfil, MIME e serviço (Q2) (#59)
* pintura do overlay com um Pintor e uma tabela por tipo de peça (Q6) (#60)
* roteiro da exportação em passos pequenos (tentar motor, falha por etapa) (Q6b) (#58)
* detector em peças menores, com teste de caracterização bit a bit (Q4) (#57)
* apito sem bloco duplicado e com funções pequenas (Q6) (#53)
* objetos de parâmetros no overlay ao vivo, no layout do canvas e no helper da taxa do sensor (Q5) (#56)
* onStartCommand do ServicoAudio em passos nomeados e Kotlin sem métodos longos (Q7) (#54)

#### Documentação

* andamento do plano de qualidade (metas do Tezcat atingidas) (#75)
* achados da auditoria de vídeo, desempenho, memória e energia (rodada 1) (#51)
* plano de qualidade do Tezcat strict e da duplicação (Q0 a Q8) (#49)
* como compilar o Kotlin com o JDK 21 e correção da nota da L-03 (#46)
* roteiro de medição de desempenho do vídeo (L-04) e $state.raw no detalhe do percurso (L-05) (#42)
* roadmap do modo leve e do desempenho de vídeo (trazido do BibliotecaMusical) (#41)

#### Automação

* bump the tudo group across 1 directory with 6 updates (#38)
* bump the tudo group across 1 directory with 2 updates (#37)
* bump org.jetbrains.kotlin:kotlin-gradle-plugin (#39)

#### Manutenção

* desliga o clean do Tezcat nos dicionários de tradução (decisão D5, Q0) (#52)


<!-- tezcat: nicska v0.1.8 | Svelte 5 · SvelteKit -->

### 🔬 Code Quality

* ⚠️ **SRP** (Single Responsibility Principle) — 15 aviso(s).
* ❌ **OCP** (Open/Closed Principle) — 19 violação(ões) crítica(s).
* ✅ **LSP** (Liskov Substitution Principle).
* ✅ **ISP** (Interface Segregation Principle).
* ⚠️ **DIP** (Dependency Inversion Principle) — 5 aviso(s).
* ❌ **Clean Code** (tamanho, nesting, parâmetros) — 24 violação(ões) crítica(s).

* 🟢 Score médio **98.7/100** — 489/500 classe(s) aprovada(s), 11 reprovada(s).

## [0.1.7] (2026-12-02)

### Mudanças

#### Automação

* bump the tudo group across 1 directory with 8 updates (#33)
* bump gradle-wrapper (#32)
* bump taiki-e/install-action (#31)
* bump the tudo group across 1 directory with 2 updates (#30)
* resolução de threads também pula PRs do Dependabot (sem acesso aos secrets) (#35)
* revisão do Claude pula PRs do Dependabot (sem acesso aos secrets) (#34)

#### Outras mudanças

* v0.1.7: atualiza dependências (Dependabot) e os workflows de revisão pulam PRs do Dependabot (#36)

<!-- tezcat: nicska v0.1.7 | Svelte 5 · SvelteKit -->

### 🔬 Code Quality

* ❌ **SRP** (Single Responsibility Principle) — 6 violação(ões) crítica(s).
* ❌ **OCP** (Open/Closed Principle) — 11 violação(ões) crítica(s).
* ✅ **LSP** (Liskov Substitution Principle).
* ✅ **ISP** (Interface Segregation Principle).
* ⚠️ **DIP** (Dependency Inversion Principle) — 10 aviso(s).
* ❌ **Clean Code** (tamanho, nesting, parâmetros) — 24 violação(ões) crítica(s).

* 🟢 Score médio **97.4/100** — 340/365 classe(s) aprovada(s), 25 reprovada(s).

## [0.1.6] (2026-11-27)

### Mudanças

#### Documentação

* alerta do glib aguardando o release do Tauri (decisão: manter aberto) (#28)
* ideia de parar sem segurar e a investigação do travamento da gravação ao vivo (#26)

#### Outras mudanças

* v0.1.6: fps entregue, bateria e economia de energia no diagnóstico; 1080p só a 30 fps (#29)
* CodeQL: fecha os 8 alertas dos testes (remoção de comentários até estabilizar, escape de regex completo, </script > com espaço, literais seguros no e2e) (#27)

<!-- tezcat: nicska v0.1.6 | Svelte 5 · SvelteKit -->

### 🔬 Code Quality

* ❌ **SRP** (Single Responsibility Principle) — 6 violação(ões) crítica(s).
* ❌ **OCP** (Open/Closed Principle) — 11 violação(ões) crítica(s).
* ✅ **LSP** (Liskov Substitution Principle).
* ✅ **ISP** (Interface Segregation Principle).
* ⚠️ **DIP** (Dependency Inversion Principle) — 10 aviso(s).
* ❌ **Clean Code** (tamanho, nesting, parâmetros) — 24 violação(ões) crítica(s).

* 🟢 Score médio **97.4/100** — 340/365 classe(s) aprovada(s), 25 reprovada(s).

## [0.1.5] (2026-11-24)

### Mudanças

#### Outras mudanças

* v0.1.5: diagnóstico de desempenho, Laboratório e otimizações da gravação ao vivo (#25)

<!-- tezcat: nicska v0.1.5 | Svelte 5 · SvelteKit -->

### 🔬 Code Quality

* ❌ **SRP** (Single Responsibility Principle) — 5 violação(ões) crítica(s).
* ❌ **OCP** (Open/Closed Principle) — 11 violação(ões) crítica(s).
* ✅ **LSP** (Liskov Substitution Principle).
* ✅ **ISP** (Interface Segregation Principle).
* ⚠️ **DIP** (Dependency Inversion Principle) — 9 aviso(s).
* ❌ **Clean Code** (tamanho, nesting, parâmetros) — 22 violação(ões) crítica(s).

* 🟢 Score médio **97.5/100** — 337/361 classe(s) aprovada(s), 24 reprovada(s).

## [0.1.4] (2026-11-24)

### Mudanças

#### Outras mudanças

* Versão 0.1.4 (SvelteKit 3) (#24)
* SvelteKit 3 e adapter-static 4 (corrige os alertas do kit e do cookie) (#23)
* Apoio pelo GitHub Sponsors: FUNDING.yml, seção na landing page (pt/en/es) e linha no README; o app não pede doação

<!-- tezcat: nicska v0.1.4 | Svelte 5 · SvelteKit -->

### 🔬 Code Quality

* ❌ **SRP** (Single Responsibility Principle) — 5 violação(ões) crítica(s).
* ❌ **OCP** (Open/Closed Principle) — 11 violação(ões) crítica(s).
* ✅ **LSP** (Liskov Substitution Principle).
* ✅ **ISP** (Interface Segregation Principle).
* ⚠️ **DIP** (Dependency Inversion Principle) — 7 aviso(s).
* ❌ **Clean Code** (tamanho, nesting, parâmetros) — 19 violação(ões) crítica(s).

* 🟢 Score médio **97.6/100** — 329/351 classe(s) aprovada(s), 22 reprovada(s).

## [0.1.3] (2026-11-24)

### Mudanças

#### Outras mudanças

* Versão 0.1.3 (sem doação, sem zoom de pinça)
* Remove o botão de doação (PayPal), a ponte NkDoacao e os textos (a pedido do mantenedor; pode voltar no futuro)
* Sem zoom de pinça em todo o app, sem seleção/realce de toque na tela cheia da gravação (decisão do mantenedor, registrada nas pendências)

<!-- tezcat: nicska v0.1.3 | Svelte 5 · SvelteKit -->

### 🔬 Code Quality

* ❌ **SRP** (Single Responsibility Principle) — 5 violação(ões) crítica(s).
* ❌ **OCP** (Open/Closed Principle) — 11 violação(ões) crítica(s).
* ✅ **LSP** (Liskov Substitution Principle).
* ✅ **ISP** (Interface Segregation Principle).
* ⚠️ **DIP** (Dependency Inversion Principle) — 7 aviso(s).
* ❌ **Clean Code** (tamanho, nesting, parâmetros) — 19 violação(ões) crítica(s).

* 🟢 Score médio **97.6/100** — 329/351 classe(s) aprovada(s), 22 reprovada(s).

## [0.1.2] (2026-11-24)

### Mudanças

#### Outras mudanças

* Versão 0.1.2 (ícone do launcher com margens maiores)
* Landing page (site/, pt/en/es + privacidade) com Pages; ícone adaptativo com margens maiores (58% da tela)

<!-- tezcat: nicska v0.1.2 | Svelte 5 · SvelteKit -->

### 🔬 Code Quality

* ❌ **SRP** (Single Responsibility Principle) — 5 violação(ões) crítica(s).
* ❌ **OCP** (Open/Closed Principle) — 11 violação(ões) crítica(s).
* ✅ **LSP** (Liskov Substitution Principle).
* ✅ **ISP** (Interface Segregation Principle).
* ⚠️ **DIP** (Dependency Inversion Principle) — 7 aviso(s).
* ❌ **Clean Code** (tamanho, nesting, parâmetros) — 19 violação(ões) crítica(s).

* 🟢 Score médio **97.7/100** — 333/355 classe(s) aprovada(s), 22 reprovada(s).

## [0.1.1] (2026-11-24)

### Mudanças

#### Outras mudanças

* Versão 0.1.1
* Teste da revisão do vandame (#20)
* CI: dependabot ignora majors do SvelteKit, adapter-static, TypeScript e @types/node
* Revert "Bump typescript from 6.0.3 to 7.0.2 (#14)"
* Revert "Bump @sveltejs/adapter-static from 3.0.11 to 4.0.1 (#17)"
* Bump @sveltejs/adapter-static from 3.0.11 to 4.0.1 (#17)
* Bump actions/create-github-app-token from 1 to 3 (#16)
* Bump actions/checkout from 6 to 7 (#15)
* Bump typescript from 6.0.3 to 7.0.2 (#14)
* Bump @tauri-apps/api from 2.12.4 to 2.12.5 in the tudo group (#13)
* Dependências do Android: Gradle 9.9, Kotlin 2.4, material 1.14, appcompat 1.8 (#19)
* Atualiza svelte, tauri, vitest e cli (patches); Dependabot agrupado por ecossistema; revisão do Claude (vandame); porta do e2e configurável (#12)

<!-- tezcat: nicska v0.1.1 | Svelte 5 · SvelteKit -->

### 🔬 Code Quality

* ❌ **SRP** (Single Responsibility Principle) — 5 violação(ões) crítica(s).
* ❌ **OCP** (Open/Closed Principle) — 10 violação(ões) crítica(s).
* ✅ **LSP** (Liskov Substitution Principle).
* ✅ **ISP** (Interface Segregation Principle).
* ⚠️ **DIP** (Dependency Inversion Principle) — 7 aviso(s).
* ❌ **Clean Code** (tamanho, nesting, parâmetros) — 18 violação(ões) crítica(s).

* 🟢 Score médio **97.7/100** — 329/350 classe(s) aprovada(s), 21 reprovada(s).

## [0.1.0] (2026-11-24)

### Mudanças

#### Novidades

* primeira versão pública

<!-- tezcat: nicska v0.1.0 | Svelte 5 · SvelteKit -->

### 🔬 Code Quality

* ❌ **SRP** (Single Responsibility Principle) — 5 violação(ões) crítica(s).
* ❌ **OCP** (Open/Closed Principle) — 10 violação(ões) crítica(s).
* ✅ **LSP** (Liskov Substitution Principle).
* ✅ **ISP** (Interface Segregation Principle).
* ⚠️ **DIP** (Dependency Inversion Principle) — 7 aviso(s).
* ❌ **Clean Code** (tamanho, nesting, parâmetros) — 18 violação(ões) crítica(s).

* 🟢 Score médio **97.7/100** — 329/350 classe(s) aprovada(s), 21 reprovada(s).

