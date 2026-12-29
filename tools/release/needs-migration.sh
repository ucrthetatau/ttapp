#!/usr/bin/env bash
# Prints migrate=yes if this version has database changes the live backend does not have yet.
# Usage: needs-migration.sh https://backend-address      (needs the full git history)
set -euo pipefail

# Render may be asleep, so give it a minute or two to wake.
live=$(curl --fail --silent --show-error --max-time 120 --retry 5 --retry-delay 10 \
  --retry-all-errors "$1/api/health" | jq -r '.commit // ""') || live=""

if [ -z "$live" ] || ! git merge-base --is-ancestor "$live" HEAD 2> /dev/null; then
  # Not sure what is live, so take the careful path. Migrating twice does nothing.
  echo "Could not tell which version is live. Treating this as a database change." >&2
  echo "migrate=yes"
elif [ -n "$(git diff --name-only "$live" HEAD -- backend/drizzle)" ]; then
  echo "Database changes since $live:" >&2
  git diff --name-only "$live" HEAD -- 'backend/drizzle/*.sql' >&2
  echo "migrate=yes"
else
  echo "No database changes since $live." >&2
  echo "migrate=no"
fi
