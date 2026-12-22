#!/bin/sh
# Installeur pour macOS et Linux. Options : ./install.sh --help
set -eu
if ! command -v node >/dev/null 2>&1; then
  echo "Il faut Node.js 20 ou plus : https://nodejs.org" >&2
  exit 1
fi
if [ "$(node -p 'Number(process.versions.node.split(".")[0]) >= 20')" != "true" ]; then
  echo "Il faut Node.js 20 ou plus. Votre version : $(node -v). Voir : https://nodejs.org" >&2
  exit 1
fi
exec node "$(dirname -- "$0")/scripts/setup.mjs" "$@"
