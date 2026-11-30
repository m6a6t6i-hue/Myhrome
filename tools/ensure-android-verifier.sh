#!/usr/bin/env bash
set -euo pipefail
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}
if [[ -z "$sdk" || ! -d "$sdk" ]]; then echo "::error::Android SDK not available"; exit 1; fi
if [[ ! -x "$sdk/build-tools/36.0.0/apksigner" ]]; then
  manager=$(find "$sdk/cmdline-tools" -type f -name sdkmanager | sort -V | tail -1)
  test -x "$manager"
  "$manager" --sdk_root="$sdk" "build-tools;36.0.0"
fi
test -x "$sdk/build-tools/36.0.0/apksigner"
