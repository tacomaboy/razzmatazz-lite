#!/usr/bin/env bash
# Runs the fleet rebuild (BRIEF.md) through the Codex CLI until PROGRESS.md says it is done, starting
# it again after a stop (time, usage limits): a fresh run each time, which reads PROGRESS.md and
# carries on. Logs go to tools/models/out/codex/.
set -u
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
CX="${CODEX:-/c/Program Files/WindowsApps/OpenAI.Codex_26.1117.3838.0_x64__2p2nqsd0c76g0/app/resources/codex.exe}"
logs="$root/tools/models/out/codex"
mkdir -p "$logs"
for attempt in $(seq 1 ${MAX_RUNS:-24}); do
  if grep -q "ALL RACES DONE" "$here/PROGRESS.md" 2>/dev/null; then echo "done after $((attempt - 1)) runs"; exit 0; fi
  stamp="$(date +%Y%m%d-%H%M%S)"
  echo "run $attempt at $stamp"
  "$CX" exec -C "$(cygpath -m "$root")" -s workspace-write -c model_reasoning_effort='"medium"' -o "$logs/last-$stamp.md" - < "$here/BRIEF.md" > "$logs/run-$stamp.log" 2>&1
  code=$?
  echo "run $attempt exited $code"
  if grep -q "ALL RACES DONE" "$here/PROGRESS.md" 2>/dev/null; then echo "done"; exit 0; fi
  # Usage limits and rate limits (Codex's own error lines, not the brief echoed into the log): wait
  # before trying again; anything else: a short pause.
  if grep -qiE "^ERROR: .*(usage limit|rate limit|quota|too many requests)" "$logs/run-$stamp.log"; then sleep "${LIMIT_WAIT:-1800}"; else sleep 60; fi
done
echo "gave up after ${MAX_RUNS:-24} runs"
exit 1
