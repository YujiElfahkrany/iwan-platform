#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/.env.local}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Error: .env.local not found at $ROOT_DIR"
  exit 1
fi

node --env-file="$ENV_FILE" "$SCRIPT_DIR/convert-one-on-one.mjs"
