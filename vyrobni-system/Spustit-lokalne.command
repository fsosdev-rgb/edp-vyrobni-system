#!/bin/sh
set -eu
cd "$(dirname "$0")"
if command -v node >/dev/null 2>&1; then
  edp_node="$(command -v node)"
else
  edp_node="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node"
fi
if [ ! -x "$edp_node" ]; then
  echo 'Nainstalujte Node.js 22+ a závislosti podle README.md.'
  exit 1
fi
if [ ! -f node_modules/next/dist/bin/next ]; then
  echo 'Chybí závislosti. V této složce spusťte pnpm install podle README.md.'
  exit 1
fi
export PATH="$(dirname "$edp_node"):$PATH"
export NEXT_TELEMETRY_DISABLED=1
printf '\nAplikace: http://localhost:3000\nUkončení: Ctrl+C\nBez Supabase konfigurace se zobrazí informace o nastavení.\n\n'
exec "$edp_node" node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1
