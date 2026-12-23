#!/usr/bin/env bash
# What action.yml runs. It reads PATHS (one on each line), SURE and FAIL.
set -uo pipefail
espejo="$(dirname "${BASH_SOURCE[0]}")/espejo.js"

files=()
while IFS= read -r path; do
  path="${path%$'\r'}"
  [ -z "$path" ] && continue
  # A link in a pull request could point at anything on this machine.
  [ -e "$path" ] && [ ! -L "$path" ] || continue
  case "$path" in /*) files+=("$path") ;; *) files+=("./$path") ;; esac # a name that starts with a dash is still a name
done <<< "${PATHS:-}"
if [ ${#files[@]} -eq 0 ]; then
  echo "::error::Espejo found nothing to read. Write the files or folders in \"paths\", one on each line."
  exit 2
fi

sure=()
[ -n "${SURE:-}" ] && sure=(--sure "$SURE")
patch="$(node "$espejo" fix "${files[@]}" "${sure[@]}")"
if [ -n "$patch" ] && [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  # The fence is longer than any run of backticks inside, so nothing in there can close it.
  ticks="$(grep -oE '`{3,}' <<< "$patch" | sort | tail -n 1)"
  fence="${ticks:-\`\`\`}\`"
  printf '### What to write instead\n\n%sdiff\n%s\n%s\n' "$fence" "${patch:0:400000}" "$fence" >> "$GITHUB_STEP_SUMMARY"
fi

node "$espejo" check "${files[@]}" --github "${sure[@]}"
code=$?
# 1 is a way round, and may be allowed. 2 is that it could not read, and never is.
if [ "$code" -eq 1 ] && [ "${FAIL:-false}" != "true" ]; then exit 0; fi
exit "$code"
