#!/usr/bin/env bash
# Sign exactly one intermediate APK using the already verified persistent identity.
set -euo pipefail
: "${MYHROME_ANDROID_KEYSTORE_PASSWORD:?Missing keystore password}"
: "${MYHROME_ANDROID_CERT_SHA256:?Missing certificate fingerprint}"
root=$(cd "$(dirname "$0")/.." && pwd)
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}
tools="$sdk/build-tools/36.0.0"
key="$root/android/.signing/myhrome-debug.keystore"
dir="$root/android/app/build/outputs/apk/debug"
test -s "$key"
test -x "$tools/apksigner"
test -x "$tools/zipalign"
test -x "$tools/aapt2"
shopt -s nullglob
files=("$dir"/*.apk)
if [[ "${#files[@]}" != 1 ]]; then echo "::error::Expected exactly one intermediate APK"; exit 1; fi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
badging=$("$tools/aapt2" dump badging "${files[0]}")
if grep -q "application-debuggable" <<<"$badging"; then echo "::error::Distributed APK must not be debuggable"; exit 1; fi
"$tools/zipalign" -f -P 16 4 "${files[0]}" "$work/aligned.apk"
"$tools/apksigner" sign --ks "$key" --ks-type PKCS12 --ks-key-alias androiddebugkey \
  --ks-pass env:MYHROME_ANDROID_KEYSTORE_PASSWORD --key-pass env:MYHROME_ANDROID_KEYSTORE_PASSWORD \
  --out "$work/signed.apk" "$work/aligned.apk"
APKSIGNER="$tools/apksigner" bash "$root/tools/verify-android-signature.sh" "$work/signed.apk"
"$tools/zipalign" -c -P 16 4 "$work/signed.apk"
rm -- "${files[0]}"
mv -- "$work/signed.apk" "$dir/app-debug.apk"
echo "Final signed APK staged for upload."
