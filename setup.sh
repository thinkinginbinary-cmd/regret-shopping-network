#!/usr/bin/env bash
# Runs on the Sprite. Tests Barry, then keeps him running and waking up on visits.
set -euo pipefail
cd "$(dirname "$0")"
node --version
node --test test/*.test.mjs 2>&1 | grep -E '^(# (pass|fail)|ℹ (pass|fail))'
LIST=$(curl -s -m 10 http://sprite.internal/v1/gateway/list || true)
ID=$(printf '%s' "$LIST" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const m=s.match(/gateway\/deepgram\/([A-Za-z0-9_-]+)/);console.log(m?m[1]:"")})')
sprite-env services delete web >/dev/null 2>&1 || true
ARGS=(--cmd "$(command -v node)" --args server.mjs --dir "$PWD" --http-port 8080)
if [ -n "$ID" ]; then ARGS+=(--env "DEEPGRAM_CONNECTION=$ID"); echo "Voice: connected"; else echo "Voice: not connected yet"; fi
sprite-env services create web "${ARGS[@]}" >/dev/null
for i in $(seq 15); do curl -fs -m 3 localhost:8080/health >/dev/null && break; sleep 1; done
curl -fs localhost:8080/health && echo " BARRY IS RUNNING"
