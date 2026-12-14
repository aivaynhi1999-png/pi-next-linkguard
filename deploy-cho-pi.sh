#!/usr/bin/env bash
# One-step deploy of Chợ Pi to the existing Render service "linkguard-pi" (assumed to auto-deploy from GitHub main; verified below).
# REQUIRES Li's explicit approval. Usage:  CONFIRM=LI_APPROVED ./deploy-cho-pi.sh
set -euo pipefail
[ "${CONFIRM:-}" = "LI_APPROVED" ] || { echo "Refused: run only after Li approves (CONFIRM=LI_APPROVED)"; exit 2; }
cd "$(dirname "$0")"
[ "$(git rev-parse --abbrev-ref HEAD)" = "cho-pi" ] || { echo "not on branch cho-pi"; exit 3; }
git diff --quiet && git diff --cached --quiet || { echo "uncommitted changes"; exit 4; }
(cd app && npm run lint && npm test)
git fetch -q origin main
git merge-base --is-ancestor origin/main HEAD || { echo "origin/main moved: rebase cho-pi onto origin/main, re-test, retry"; exit 5; }
git push origin cho-pi:main
URL=https://linkguard-pi.onrender.com
for i in $(seq 1 40); do
  sleep 15
  c=$(curl -s -o /dev/null -w '%{http_code}' "$URL/cho/" || true)
  n=$(curl -s "$URL/api/market/config" | grep -o '"network":"Pi Testnet"' || true)
  h=$(curl -s -o /dev/null -w '%{http_code}' "$URL/health" || true)
  echo "try $i: /cho/ $c  /health $h  $n"
  if [ "$c" = 200 ] && [ -n "$n" ] && [ "$h" = 200 ]; then echo "DEPLOYED: $URL/cho/"; exit 0; fi
done
echo "Not live after 10 min. Render dashboard -> linkguard-pi -> Manual Deploy (auto-deploy may be off). Rollback: Render -> Rollback."
exit 6
