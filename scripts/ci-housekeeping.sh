#!/usr/bin/env bash
# CI housekeeping: prune old workflow runs, stale caches and leftover
# artifacts. Run weekly by .github/workflows/housekeeping.yml; safe to run by
# hand (needs an authenticated `gh`).
#
#   DRY_RUN=1 scripts/ci-housekeeping.sh     # list what would be deleted
#   scripts/ci-housekeeping.sh               # delete it
#
# Policy (env-overridable):
#   RUN_DAYS=30       delete COMPLETED workflow runs older than this
#   CACHE_DAYS=7      delete caches not accessed for this long
#   ARTIFACT_DAYS=3   delete artifacts older than this (upload-artifact steps
#                     already set retention-days: 3; this catches strays and
#                     artifacts uploaded before that policy existed)
# In-progress and queued runs, and anything younger than the limits, are never
# touched. Releases (including the rolling apt-repo / arch-repo ones) are not
# handled here.
set -euo pipefail

REPO="${REPO:-${GITHUB_REPOSITORY:-$(gh repo view --json nameWithOwner -q .nameWithOwner)}}"
RUN_DAYS="${RUN_DAYS:-30}"
CACHE_DAYS="${CACHE_DAYS:-7}"
ARTIFACT_DAYS="${ARTIFACT_DAYS:-3}"
DRY_RUN="${DRY_RUN:-0}"

# prune <label> <list-endpoint> <jq-filter producing "id" lines> <delete-endpoint-prefix>
prune() {
  local label="$1" endpoint="$2" filter="$3" prefix="$4" count=0 id
  while read -r id; do
    [ -n "$id" ] || continue
    count=$((count + 1))
    if [ "$DRY_RUN" = "1" ]; then
      echo "would delete $label $id"
    else
      gh api -X DELETE "repos/$REPO/$prefix/$id" --silent || echo "warn: could not delete $label $id" >&2
    fi
  done < <(gh api --paginate "$endpoint" --jq "$filter")
  if [ "$DRY_RUN" = "1" ]; then
    echo "$label: $count would be deleted (dry run)"
  else
    echo "$label: $count deleted"
  fi
}

prune "workflow runs older than ${RUN_DAYS}d" \
  "repos/$REPO/actions/runs?status=completed&per_page=100" \
  ".workflow_runs[] | select((.created_at | fromdateiso8601) < (now - ${RUN_DAYS}*86400)) | .id" \
  "actions/runs"

prune "caches idle for ${CACHE_DAYS}d" \
  "repos/$REPO/actions/caches?per_page=100" \
  ".actions_caches[] | select((.last_accessed_at | sub(\"[.][0-9]+\"; \"\") | fromdateiso8601) < (now - ${CACHE_DAYS}*86400)) | .id" \
  "actions/caches"

prune "artifacts older than ${ARTIFACT_DAYS}d" \
  "repos/$REPO/actions/artifacts?per_page=100" \
  ".artifacts[] | select((.created_at | fromdateiso8601) < (now - ${ARTIFACT_DAYS}*86400)) | .id" \
  "actions/artifacts"
