#!/usr/bin/env bash
set -eo pipefail

report_resolution_hint() {
  local log=$1 guide
  if grep -Eq 'ERR_PNPM_LINKED_PKG_DIR_NOT_FOUND.*/native-texture-extension"' "$log" &&
     grep -Fq '@lynxtron-examples/native-texture-canvas@' "$log"; then
    guide='packages/lynxtron-example-packages/README.md#independent-installation'
    if [[ -n ${GITHUB_SHA:-} && -n ${GITHUB_REPOSITORY:-} ]]; then
      guide="${GITHUB_SERVER_URL:-https://github.com}/$GITHUB_REPOSITORY/blob/$GITHUB_SHA/$guide"
    fi
    echo "::error file=pnpm-workspace.yaml::Check the override for the pinned Native Texture Canvas version. See $guide"
  fi
}

log=$(mktemp "${TMPDIR:-/tmp}/lockfile-resolution.XXXXXXXX")
trap 'rm -f "$log"' EXIT
flags=(--resolution-only --lockfile-only --ignore-scripts --no-frozen-lockfile)
pnpm install "${flags[@]}" 2>&1 | tee "$log" || {
  status=$?
  report_resolution_hint "$log"
  exit "$status"
}

# Registry deprecation notices can change without affecting resolution or integrity.
git diff --exit-code --ignore-matching-lines='^[[:space:]]*deprecated:' -- pnpm-lock.yaml || {
  status=$?
  if [[ $status == 1 ]]; then
    echo '::error file=pnpm-lock.yaml::The committed pnpm-lock.yaml is inconsistent with the complete dependency resolution.'
    echo "Run pnpm install --force ${flags[*]}, then review and commit the lockfile changes."
  fi
  exit "$status"
}
