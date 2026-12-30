# CI e cadeia de fornecimento (trilha 7B)

## Revisão automática das PRs (CONS-004)

Os workflows herdados de outro projeto foram apagados na trilha 7B (dependiam de segredos e de um GitHub App que o Nicska não tinha). Depois foram recriados com App e segredos próprios: `claude-code-review.yml` (o bot Vandame revisa na abertura da PR e **a cada push**) e `claude-resolve-threads.yml`, nos runners locais `claude-review`, sem alternativa hospedada. PRs do Dependabot ficam de fora (não enxergam os segredos).

## O que o `ci.yml` faz agora (CONS-037)

- Ações fixadas por SHA de commit completo, com a versão em comentário: `actions/checkout` v7, `actions/setup-node` v7 e `Swatinem/rust-cache` v2
  (SHA do commit, não da tag anotada). O Dependabot (`github-actions`) propõe as atualizações.
- Toolchain Rust fixa em `rust-toolchain.toml` (1.99.1, com `rustfmt` e `clippy`).
- `npm audit --omit=dev --audit-level=high` e `cargo audit` (cargo-audit 0.23.0): só vulnerabilidade derruba; avisos de manutenção não.
- `permissions: contents: read` já valia no workflow inteiro; nenhum passo usa segredo.
- `.github/dependabot.yml`: npm, cargo (`src-tauri`), github-actions e gradle (`src-tauri/gen/android`), uma vez por mês (agrupado por ecossistema).
- **Sem cache do npm:** o `ci.yml` usa `package-manager-cache: false`. Nos runners locais o restore do cache levava ~6 min por job (342 a 362 s medidos) e o `npm ci` leva 2 a 3 s; sem o cache os jobs caíram de 6 a 9 min para 1 a 4 min. O `release.yml` roda em máquina hospedada e mantém o cache.
- **`android-pr.yml`:** nas PRs que mexem em `src-tauri/**`, `package*.json` ou `rust-toolchain.toml`, compila o APK de teste (arm64 e armv7, chave descartável, sem segredos) e confere as permissões com `tools/conferir-permissoes-apk.sh`, o mesmo script do release: sem `INTERNET` e só as da lista (CAMERA, RECORD_AUDIO, serviço em primeiro plano, notificação, vibração, WAKE_LOCK, `MODIFY_AUDIO_SETTINGS` e `ACCESS_NOTIFICATION_POLICY`). Uma permissão nova de um plugin falha a PR; se for de propósito, entra na lista do script junto com o `AndroidManifest.xml`.
- **Árvore limpa no release:** `tools/conferir-arvore-limpa.sh` roda antes de compilar o APK e o AAB. O `vite.config.js` grava o commit do build e acrescenta `+` se `git status --porcelain` não for vazio; sem essa conferência, algo versionado que mudasse depois do checkout faria o app dizer "commit+" sem o código ter mudado.

## Pendências

- **SBOM:** `npm sbom` falhou na máquina local (ESBOMPROBLEMS, dependência opcional ausente), então não entrou passo sem testar.
  Tentar de novo no CI depois do `npm ci` e, para o Rust, `cargo cyclonedx`; publicar o SBOM junto do release (trilha 7C).
- `cargo deny` (licenças transitivas, CONS-037/15·LDT-004) não foi adicionado.
- **Tezcat não roda no CI:** o repositório do Tezcat (`tzt`) é privado, então o `ci.yml` não o instala e nada ali barra aviso ou duplicação nova. A catraca é `npm run tezcat` (`tools/tezcat.sh`, perfil strict, `--fail-on warn`, `--dup`), **obrigatória antes de abrir PR** (ver `CONTRIBUTING.md`). Instalar o `tzt` no CI fica para quando houver um jeito de acessá-lo sem expor o repositório.
