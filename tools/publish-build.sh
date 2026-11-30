#!/usr/bin/env bash
# Verify release asset digests and retry writes; never replace an existing binary.
set -euo pipefail
platform=$1; version=$2; shift 2
[[ "$platform" == android || "$platform" == windows ]]
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
[[ "$GITHUB_SHA" =~ ^[0-9a-f]{40}$ ]]
if [[ "$platform" == android ]]; then
  [[ $# == 1 && "$1" == "Myhrome-$version-arm64.apk" ]]
  bash "$(dirname "$0")/verify-android-signature.sh" "$1"
  pattern='^Myhrome-([0-9]+\.[0-9]+\.[0-9]+)-arm64\.apk
else
  [[ $# == 2 && "$1" == "Myhrome-$version-Setup.exe" && "$2" == "Myhrome-$version-Windows-x64.zip" ]]
  pattern='^Myhrome-([0-9]+\.[0-9]+\.[0-9]+)-Setup\.exe$'
fi
checks=()
for file in "$@"; do
  test -s "$file"
  sha256sum "$file" > "$file.sha256"
  checks+=("$file.sha256")
done
tag="build-$platform-$version-${GITHUB_SHA:0:12}"
repo="$GITHUB_REPOSITORY"
retry(){
  local attempt
  for attempt in 1 2 3; do
    local code=0
    "$@" || code=$?
    if [[ "$code" == 0 ]]; then return 0; fi
    if [[ "$code" == 77 ]]; then return 77; fi
    if [[ "$attempt" != 3 ]]; then sleep "$((attempt*5))"; fi
  done
  return 1
}
ensure_release(){
  local tag="$1"
  if gh release view "$tag" -R "$repo" >/dev/null 2>&1; then return; fi
  local output
  if output=$(gh release create "$tag" -R "$repo" --prerelease --target "$GITHUB_SHA" --title "Myhrome $tag" --notes "Build $GITHUB_SHA; SHA-256 checksums attached." 2>&1); then printf '%s\n' "$output"; return 0; fi
  if gh release view "$tag" -R "$repo" >/dev/null 2>&1; then return 0; fi
  printf '%s\n' "$output" >&2
  if [[ "$output" == *"HTTP 403"* ]]; then echo "::error::Release write denied by GitHub; use this run artifacts and review Actions permissions."; return 77; fi
  return 1
}
asset_digest(){
  gh api "repos/$repo/releases/tags/$1" | jq -r --arg name "$2" '.assets[]|select(.name==$name and .state=="uploaded")|.digest // ""'
}
publish_asset(){
  local tag="$1" file="$2" expected actual
  expected="sha256:$(sha256sum "$file" | cut -d' ' -f1)"
  actual=$(asset_digest "$tag" "$file") || return 1
  if [[ -z "$actual" ]]; then
    gh release upload "$tag" "$file" -R "$repo" || return 1
    actual=$(asset_digest "$tag" "$file") || return 1
  fi
  if [[ "$actual" != "$expected" ]]; then
    echo "::error::SHA-256 mismatch or missing digest: $tag/$file"; return 1
  fi
}
retry ensure_release "$tag"
for file in "$@" "${checks[@]}"; do retry publish_asset "$tag" "$file"; done
retry ensure_release build-latest
current=$(gh release view build-latest -R "$repo" --json assets --jq '.assets[].name' | sed -nE "s/$pattern/\\1/p" | sort -V | tail -1)
if [[ -n "$current" && "$current" != "$version" && "$(printf '%s\n' "$current" "$version" | sort -V | tail -1)" == "$current" ]]; then
  echo "Keeping newer $platform build $current"; exit 0
fi
# Checksums first; preserve previous build until every replacement is verified.
for file in "${checks[@]}" "$@"; do retry publish_asset build-latest "$file"; done
while IFS= read -r name; do
  if [[ "$platform" == android && "$name" =~ ^Myhrome-([0-9]+\.[0-9]+\.[0-9]+)-arm64\.apk(\.sha256)?$ ]] || [[ "$platform" == windows && "$name" =~ ^Myhrome-([0-9]+\.[0-9]+\.[0-9]+)-(Setup\.exe|Windows-x64\.zip)(\.sha256)?$ ]]; then
    [[ "${BASH_REMATCH[1]}" == "$version" ]] || gh release delete-asset build-latest "$name" -R "$repo" --yes || echo "::warning::Could not prune old asset $name"
  fi
done < <(gh release view build-latest -R "$repo" --json assets --jq '.assets[].name')

else
  [[ $# == 2 && "$1" == "Myhrome-$version-Setup.exe" && "$2" == "Myhrome-$version-Windows-x64.zip" ]]
  pattern='^Myhrome-([0-9]+\.[0-9]+\.[0-9]+)-Setup\.exe$'
fi
checks=()
for file in "$@"; do
  test -s "$file"
  sha256sum "$file" > "$file.sha256"
  checks+=("$file.sha256")
done
tag="build-$platform-$version-${GITHUB_SHA:0:12}"
repo="$GITHUB_REPOSITORY"
retry(){
  local attempt
  for attempt in 1 2 3; do
    local code=0
    "$@" || code=$?
    if [[ "$code" == 0 ]]; then return 0; fi
    if [[ "$code" == 77 ]]; then return 77; fi
    if [[ "$attempt" != 3 ]]; then sleep "$((attempt*5))"; fi
  done
  return 1
}
ensure_release(){
  local tag="$1"
  if gh release view "$tag" -R "$repo" >/dev/null 2>&1; then return; fi
  local output
  if output=$(gh release create "$tag" -R "$repo" --prerelease --target "$GITHUB_SHA" --title "Myhrome $tag" --notes "Build $GITHUB_SHA; SHA-256 checksums attached." 2>&1); then printf '%s\n' "$output"; return 0; fi
  if gh release view "$tag" -R "$repo" >/dev/null 2>&1; then return 0; fi
  printf '%s\n' "$output" >&2
  if [[ "$output" == *"HTTP 403"* ]]; then echo "::error::Release write denied by GitHub; use this run artifacts and review Actions permissions."; return 77; fi
  return 1
}
asset_digest(){
  gh api "repos/$repo/releases/tags/$1" | jq -r --arg name "$2" '.assets[]|select(.name==$name and .state=="uploaded")|.digest // ""'
}
publish_asset(){
  local tag="$1" file="$2" expected actual
  expected="sha256:$(sha256sum "$file" | cut -d' ' -f1)"
  actual=$(asset_digest "$tag" "$file") || return 1
  if [[ -z "$actual" ]]; then
    gh release upload "$tag" "$file" -R "$repo" || return 1
    actual=$(asset_digest "$tag" "$file") || return 1
  fi
  if [[ "$actual" != "$expected" ]]; then
    echo "::error::SHA-256 mismatch or missing digest: $tag/$file"; return 1
  fi
}
retry ensure_release "$tag"
for file in "$@" "${checks[@]}"; do retry publish_asset "$tag" "$file"; done
retry ensure_release build-latest
current=$(gh release view build-latest -R "$repo" --json assets --jq '.assets[].name' | sed -nE "s/$pattern/\\1/p" | sort -V | tail -1)
if [[ -n "$current" && "$current" != "$version" && "$(printf '%s\n' "$current" "$version" | sort -V | tail -1)" == "$current" ]]; then
  echo "Keeping newer $platform build $current"; exit 0
fi
# Checksums first; preserve previous build until every replacement is verified.
for file in "${checks[@]}" "$@"; do retry publish_asset build-latest "$file"; done
while IFS= read -r name; do
  if [[ "$platform" == android && "$name" =~ ^Myhrome-([0-9]+\.[0-9]+\.[0-9]+)-arm64\.apk(\.sha256)?$ ]] || [[ "$platform" == windows && "$name" =~ ^Myhrome-([0-9]+\.[0-9]+\.[0-9]+)-(Setup\.exe|Windows-x64\.zip)(\.sha256)?$ ]]; then
    [[ "${BASH_REMATCH[1]}" == "$version" ]] || gh release delete-asset build-latest "$name" -R "$repo" --yes || echo "::warning::Could not prune old asset $name"
  fi
done < <(gh release view build-latest -R "$repo" --json assets --jq '.assets[].name')
