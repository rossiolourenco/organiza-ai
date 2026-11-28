#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
MODE="${1:-full}"
MODE="${MODE#--}"

fail() { echo "FAIL: $*" >&2; exit 1; }
ok() { echo "OK: $*"; }

case "$MODE" in
  full|static) ;;
  *) echo "uso: $0 [full|static]" >&2; exit 2 ;;
esac

echo "== Organiza Aí Mobile — premium gate ($MODE) =="
echo "commit: $(git rev-parse --short HEAD 2>/dev/null || echo 'sem git')"
echo "branch: $(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo 'sem git')"

# Framework: submódulo Git fixado na tag registrada no STACK.md (ADR-0002).
[ -f dev-standards/AI-GUIDELINES.md ] || fail "submódulo dev-standards não inicializado (git submodule update --init)"
[ -f STACK.md ] || fail "STACK.md ausente"
[ -f AGENTS.md ] || fail "AGENTS.md ausente"
[ -f opencode.jsonc ] || fail "opencode.jsonc ausente"
node - <<'JS' || fail "opencode.jsonc inválido"
const fs = require('fs');
let texto = fs.readFileSync('opencode.jsonc', 'utf8');
texto = texto.replace(/^\s*\/\/.*$/gm, '').replace(/,\s*([}\]])/g, '$1');
JSON.parse(texto);
JS

git config -f .gitmodules --get submodule.dev-standards.url >/dev/null 2>&1 \
  || fail "dev-standards ausente do .gitmodules"
TAG_DECLARADA="$(grep -oE 'dev-standards \*\*v[0-9]+\.[0-9]+\.[0-9]+\*\*' STACK.md \
  | grep -oE 'v[0-9]+\.[0-9]+\.[0-9]+' | head -1 || true)"
[ -n "$TAG_DECLARADA" ] || fail "tag do dev-standards não declarada no STACK.md"
TAG_ATUAL="$(git -C dev-standards describe --tags --exact-match 2>/dev/null || true)"
[ "$TAG_ATUAL" = "$TAG_DECLARADA" ] \
  || fail "dev-standards em '${TAG_ATUAL:-sem tag exata}', esperado '$TAG_DECLARADA' (ADR-0002)"
ok "dev-standards é submódulo na tag $TAG_DECLARADA"

# Versão única e rastreável do release.
[ -f VERSION ] || fail "VERSION ausente"
RELEASE_VERSION="$(tr -d '[:space:]' < VERSION)"
[ -n "$RELEASE_VERSION" ] || fail "VERSION vazio"
BASE_VERSION="${RELEASE_VERSION%%-*}"
RELEASE_VERSION="$RELEASE_VERSION" BASE_VERSION="$BASE_VERSION" node -e "
  const p = require('./package.json');
  const a = require('./app.json');
  if (p.version !== process.env.RELEASE_VERSION) {
    console.error('package.json=' + p.version + ' VERSION=' + process.env.RELEASE_VERSION);
    process.exit(1);
  }
  if (a.expo.version !== process.env.BASE_VERSION) {
    console.error('app.json=' + a.expo.version + ' esperado=' + process.env.BASE_VERSION);
    process.exit(1);
  }
" || fail "versão do Mobile divergente de VERSION"
ok "versão de release consistente ($RELEASE_VERSION, app $BASE_VERSION)"

# Rotas e componentes Premium.
[ -f src/features/profile/SecurityScreen.tsx ] || fail "SecurityScreen ausente"
[ -f app/'(main)'/seguranca.tsx ] || fail "rota /seguranca ausente"
[ -f src/features/dashboard/DashboardScreen.tsx ] || fail "DashboardScreen ausente"
[ -f src/features/tasks/TasksScreen.tsx ] || fail "TasksScreen ausente"
grep -q "Sua senha protege" src/features/profile/SecurityScreen.tsx || fail "marcador de segurança ausente"
grep -q "Seu dia, com mais intenção" src/features/dashboard/DashboardScreen.tsx || fail "marcador do dashboard ausente"
grep -q "Seu espaço" src/features/profile/ProfileScreen.tsx || fail "marcador do perfil ausente"
ok "rotas e componentes premium presentes"

# Não aceitar o app acadêmico (IP) no código ativo.
if grep -Rq "IP do servidor\|Organização simples para o seu dia" app src 2>/dev/null; then
  fail "marcador do app acadêmico encontrado no código ativo"
fi
ok "sem marcadores do app acadêmico no código ativo"

git diff --check || fail "whitespace/erro de diff"

echo "== Typecheck =="
npm run typecheck
echo "== Lint =="
npm run lint
echo "== Testes =="
npm test -- --silent

if [ "$MODE" = "full" ]; then
  echo "== Export =="
  npm run export
  [ -f dist/metadata.json ] || fail "metadata do export ausente"
  find dist/_expo/static/js/web -name '*.js' | grep -q . || fail "bundle Web ausente"
  find dist/_expo/static/js/ios -name '*.hbc' | grep -q . || fail "bundle iOS ausente"
  find dist/_expo/static/js/android -name '*.hbc' | grep -q . || fail "bundle Android ausente"
  ok "bundles Web/iOS/Android exportados"
fi

ok "gate Mobile concluído ($MODE)"
