#!/usr/bin/env bash
# PostToolUse hook: format with Prettier and lint with ESLint every file Claude writes or edits.
set -uo pipefail

project_dir="${CLAUDE_PROJECT_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}"
file="$(jq -r '.tool_input.file_path // empty')"

[ -z "$file" ] && exit 0
[ -f "$file" ] || exit 0

case "$file" in
  "$project_dir"/*) ;;
  *) exit 0 ;;
esac

case "$file" in
  */node_modules/*|*/.next/*|*/references/*) exit 0 ;;
esac

cd "$project_dir" || exit 0

# Prettier: skips formats it does not support (for example .cs).
npx --no-install prettier --write --ignore-unknown "$file" >/dev/null 2>&1

# ESLint: JS/TS files only. Report remaining errors back to Claude.
case "$file" in
  *.js|*.jsx|*.ts|*.tsx|*.mjs|*.cjs)
    if ! output="$(npx --no-install eslint --fix "$file" 2>&1)"; then
      echo "ESLint found errors in $file:" >&2
      echo "$output" >&2
      exit 2
    fi
    ;;
esac

exit 0
