# Release e APK no GitHub

O workflow [`.github/workflows/release.yml`](../.github/workflows/release.yml) gera os pacotes do Android.

| Gatilho | O que gera | Para quê |
|---|---|---|
| **Tag `vX.Y.Z`** (ex.: `v0.1.0`) | APK **e AAB assinados** com a chave de envio, `SHA256SUMS`, e o **GitHub Release** com tudo anexado (tag com sufixo, como `v0.2.0-rc1`, vira pré-lançamento; a versão dos arquivos pode vir só com o sufixo `-rcN`, e candidata **não** é enviada à Play) | Distribuir uma versão |
| **Sob demanda** (Actions → release → Run workflow) | APK de **teste** (chave descartável de 3 dias), só como artefato do job | Baixar um APK do que está na `main` ou numa branch |

A cada PR ou push o `ci.yml` roda (tipos, testes, e2e, Rust, `npm audit`/`cargo audit`); o release **não** roda a cada push (leva uns 15 minutos).

## Como lançar uma versão

1. Suba a versão **com `tools/bump.py X.Y.Z`** (sem opção só mostra o que mudaria; **`--aplicar`** grava). Ele muda, juntos, `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json` (têm que ser iguais; o workflow confere), os dois lockfiles e o "Estado (vX.Y.Z)" do README; recusa versão que não seja maior; e **escreve no `CHANGELOG.md`** o título da versão, a lista de mudanças (os commits da `main` desde a tag anterior, agrupados por tipo: Novidades, Correções, Desempenho, Código, Documentação, Testes, Automação, Manutenção) e o **bloco "🔬 Code Quality" do Tezcat** (`tzt --changelog-inject`, perfil strict, projeto inteiro; precisa do `tzt` instalado, `--sem-tezcat` pula, junto com `--aplicar`). Não mexe no histórico (tags, tabela de `docs/apk-de-teste.md`). O `versionCode` do Android sai da versão (`0.1.0` → 1000, `0.1.1` → 1001, `0.2.0` → 2000); **nunca reutilize** uma versão que já foi para a Play Store. Sem a tag da versão anterior (`git fetch --tags`) a lista de mudanças não é escrita. **O histórico** (versões antigas com tag que faltam no CHANGELOG, cada uma com a lista de mudanças e o bloco do Tezcat medido no commit da tag) é preenchido por `tools/changelog_historico.py [--aplicar]`; o Tezcat roda com a régua de hoje, então mostra como o código estava, não o que o Tezcat dizia na época.
2. Passe `npm run check`, `npm test`, `npm run test:e2e`; abra a PR do bump e mescle.
3. `git tag vX.Y.Z && git push origin vX.Y.Z`. O workflow confere a tag × versões, o portão (tipos e testes), compila, roda `apksigner verify` e `aapt dump permissions` (**falha se o APK pedir `INTERNET`**) e publica o release com as **notas por tipo de commit** (`tools/mudancas.py --notas <tag anterior> <tag nova>`, com os nomes das seções em português, inglês e espanhol); sem tag anterior, cai na lista automática do GitHub.

**Pelo comando `tools/release.py`** (os mesmos passos, com as conferências; é simulação por padrão e só grava com `--aplicar`):

- `tools/release.py preparar [X.Y.Z] [--aplicar]`: sugere a versão pelos commits desde a última tag (no 0.x, `!` ou `BREAKING CHANGE` sobe o menor e o resto sobe o patch), roda o `tools/bump.py`, confere que as três versões batem e que o `Cargo.lock` está em dia e abre a PR (`chore/release-X.Y.Z`) com assignee e a etiqueta `chore`, sem co-autoria.
- `tools/release.py tag [--rc] [--aplicar]`: depois do merge, cria e envia a tag `vX.Y.Z` (com `--rc`, `vX.Y.Z-rcN`, que vira pré-lançamento). **Recusa se o CI da `main` ainda não passou no commit** (App, Timer no Chrome e Rust) ou se a tag já existe; avisa se o commit não é o do bump.
- `tools/release.py conferir TAG`: espera o release aparecer e confere APK, AAB e `SHA256SUMS` (as somas e, com `apksigner`, o certificado).

## Segredos (Settings → Secrets and variables → Actions)

| Nome | O quê |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | a chave de envio (`.jks`) em base64 (`base64 -w0 nicska-upload.jks`) |
| `ANDROID_KEYSTORE_PASSWORD` | senha do keystore |
| `ANDROID_KEY_ALIAS` | alias da chave (`nicska`) |
| `ANDROID_KEY_PASSWORD` | senha da chave (se omitida, usa a do keystore) |
| `PLAY_SERVICE_ACCOUNT_JSON` | (opcional) conta de serviço do Play Console, para enviar o AAB |

Variáveis (não secretas): `ENVIAR_PLAY_STORE=true` liga o envio à faixa **interna** da Play Store (como rascunho) e `ANDROID_APPLICATION_ID` guarda o identificador do app.

**A chave nunca entra no Git** (`*.jks`, `*.keystore`, `keystore.properties` estão no `.gitignore`). Guarde uma cópia do `.jks` e das senhas num cofre seu. Com a Play App Signing ativa, a chave guardada é só a de **envio**: se for perdida, o Google permite trocá-la; a chave de assinatura final fica com o Google.

## Identificador do app (applicationId)

Hoje é `app.nicska` (`tauri.conf.json`, `build.gradle.kts`, pacote Kotlin e testes), o nome de pacote cadastrado no Play Console. **Não pode mudar depois de publicado na Play Store.** Se mudar, é uma troca em bloco do identificador e da pasta `java/app/nicska`.

## Limites conhecidos

- **arm64 e armv7** (`--target aarch64 armv7`), a partir da 0.1.16: o armv7 existe porque alguns aparelhos de 64 bits rodam o sistema em 32 bits (como alguns Galaxy A13), que apareciam como não compatíveis no Play. Emuladores x86 não instalam o APK do release.
- O APK de release usa a chave de envio; o de teste usa uma chave descartável, **não serve para a loja nem para atualizar um APK de release já instalado**.
