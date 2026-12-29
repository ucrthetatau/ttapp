#!/usr/bin/env bash
# Waits until /api/health says it is running the given commit. Fails after WAIT_SECONDS.
# Usage: wait-for-version.sh https://address commit
set -euo pipefail

deadline=$((SECONDS + ${WAIT_SECONDS:-1200}))
while [ "$SECONDS" -lt "$deadline" ]; do
  live=$(curl --fail --silent --max-time 60 "$1/api/health" | jq -r '.commit // "unknown"') || live="no answer"
  if [ "$live" = "$2" ]; then
    echo "$1 is running $2"
    exit 0
  fi
  echo "Not yet ($live)"
  sleep "${WAIT_STEP:-15}"
done
echo "::error::$1 never started running $2. See docs/undo-a-release.md"
exit 1
