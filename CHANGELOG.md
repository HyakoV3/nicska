# Changelog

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

