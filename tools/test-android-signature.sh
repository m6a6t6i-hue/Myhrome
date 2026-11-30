#!/usr/bin/env bash
# Regression test of tool selection and digest validation; not a cryptographic APK test.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export ANDROID_HOME="$work/sdk" ANDROID_SDK_ROOT="$work/sdk"
unset APKSIGNER
export MYHROME_ANDROID_CERT_SHA256=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
mkdir -p "$ANDROID_HOME/build-tools/36.0.0" "$ANDROID_HOME/build-tools/99.0.0"
cat > "$ANDROID_HOME/build-tools/36.0.0/apksigner" <<'EOF'
#!/usr/bin/env bash
[[ "$1" == verify && "$2" == --print-certs ]] || exit 2
case "${3##*/}" in
  correct.apk) printf 'Signer #1 certificate SHA-256 digest: %s\n' "$MYHROME_ANDROID_CERT_SHA256";;
  wrong.apk) printf 'Signer #1 certificate SHA-256 digest: %064d\n' 0;;
  missing.apk) printf 'No signer digest here\n';;
  multiple.apk) printf 'Signer #1 certificate SHA-256 digest: %s\nSigner #2 certificate SHA-256 digest: %064d\n' "$MYHROME_ANDROID_CERT_SHA256" 0;;
  invalid.apk) exit 1;;
  *) exit 2;;
esac
EOF
printf '#!/usr/bin/env bash\nexit 99\n' > "$ANDROID_HOME/build-tools/99.0.0/apksigner"
chmod +x "$ANDROID_HOME"/build-tools/*/apksigner
bash "$root/tools/verify-android-signature.sh" correct.apk
for apk in wrong.apk missing.apk multiple.apk invalid.apk; do
  if bash "$root/tools/verify-android-signature.sh" "$apk"; then echo "Unexpected acceptance: $apk"; exit 1; fi
done
echo "Signer selection and digest rejection tests passed."
