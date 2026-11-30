#!/usr/bin/env bash
# Reject temporary, rotated or unexpected APK signing certificates, also during publication recovery.
set -euo pipefail
apk=${1:?APK required}
expected=$(printf '%s' "${MYHROME_ANDROID_CERT_SHA256:-}" | tr -d ':' | tr '[:upper:]' '[:lower:]')
if [[ ! "$expected" =~ ^[0-9a-f]{64}$ ]]; then echo "::error::Missing or invalid established Android certificate SHA-256"; exit 1; fi
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}
signer=${APKSIGNER:-}
if [[ -z "$signer" ]]; then
  if [[ -z "$sdk" || ! -d "$sdk/build-tools" ]]; then echo "::error::Android SDK build tools required for signing verification"; exit 1; fi
  signer="$sdk/build-tools/36.0.0/apksigner"
fi
if [[ -z "$signer" || ! -x "$signer" ]]; then echo "::error::apksigner not available"; exit 1; fi
report=$(LC_ALL=C "$signer" verify --print-certs "$apk")
actual=$(printf '%s\n' "$report" | awk '/^[[:space:]]*Signer #[0-9]+ certificate SHA-256 digest:[[:space:]]*/{sub(/^[^:]*:[[:space:]]*/, "");gsub(/[:[:space:]]/, "");print tolower($0)}')
if [[ "$actual" != "$expected" ]]; then
  echo "Verifier: $signer"
  echo "Expected public certificate SHA-256: $expected"
  printf 'Actual public signer digest(s): %s\n' "${actual:-not found}"
  echo "::error::APK certificate mismatch; refusing to distribute an incompatible update"
  exit 1
fi
echo "APK verified against established signing certificate: $actual"
