#!/bin/bash
# Start Jiafei Studio.command developed by Bob Tianqi Wei

cd -- "$(dirname -- "$0")" || exit 1

if ! command -v npm >/dev/null 2>&1; then
  printf '%s\n' 'npm was not found. Install Node.js 22 and reopen this launcher.' >&2
  exit 1
fi

if [ ! -x node_modules/.bin/vite ] || [ ! -f public/model/model.json ]; then
  npm ci || exit 1
fi

export BROWSER='/Applications/Google Chrome.app'
exec npm run dev -- --open
