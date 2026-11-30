#!/usr/bin/env bash
# Keep immutable build archives; never delete the shared release or other platform.
set -euo pipefail
platform=$1; version=$2; shift 2
[[ "$platform" == android || "$platform" == windows ]]
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
for file in "$@"; do test -s "$file"; done
tag="build-$platform-$version-${GITHUB_SHA:0:12}"
if gh release view "$tag" >/dev/null 2>&1; then
  gh release upload "$tag" "$@" --clobber
else
  gh release create "$tag" "$@" --prerelease --target "$GITHUB_SHA" --title "Myhrome $version ($platform)" --notes "Build $GITHUB_SHA"
fi
# The previous download remains available in the archive and on the shared release
# until every replacement file has uploaded successfully.
if ! gh release view build-latest >/dev/null 2>&1; then
  gh release create build-latest --prerelease --target "$GITHUB_SHA" --title "Myhrome latest builds" --notes "Latest successful build for each platform." || gh release view build-latest >/dev/null
fi
# Do not replace a higher version on a rerun of an older commit.
if [[ "$platform" == android ]]; then pattern='^Myhrome-([0-9]+\.[0-9]+\.[0-9]+)-arm64\.apk$'; else pattern='^Myhrome-([0-9]+\.[0-9]+\.[0-9]+)-Setup\.exe$'; fi
current=$(gh release view build-latest --json assets --jq '.assets[].name' | sed -nE "s/$pattern/\\1/p" | sort -V | tail -1)
if [[ -n "$current" && "$current" != "$version" && "$(printf '%s\n' "$current" "$version" | sort -V | tail -1)" == "$current" ]]; then
  echo "Keeping newer $platform build $current"; exit 0
fi
gh release upload build-latest "$@" --clobber
# Clean only older assets of this platform, after successful upload.
while IFS= read -r name; do
  if [[ "$platform" == android && "$name" =~ ^Myhrome-([0-9]+\.[0-9]+\.[0-9]+)-arm64\.apk$ ]] || [[ "$platform" == windows && "$name" =~ ^Myhrome-([0-9]+\.[0-9]+\.[0-9]+)-(Setup\.exe|Windows-x64\.zip)$ ]]; then
    [[ "${BASH_REMATCH[1]}" == "$version" ]] || gh release delete-asset build-latest "$name" --yes
  fi
done < <(gh release view build-latest --json assets --jq '.assets[].name')
