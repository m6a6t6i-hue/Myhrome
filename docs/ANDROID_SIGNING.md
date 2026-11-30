# Android upgrade signing

The package ID is `io.myhrome.browser`. Android requires a matching signing certificate (or a valid rotation lineage) to update an installed package without clearing its data. A fresh CI runner's default debug keystore is not a stable release key.

## Recovery
- Preserve the existing installation. Export the existing encrypted library backup where possible (bookmarks and optional history only); save important notes separately. Do not clear app data.
- Identify the signer of the installed APK or the exact APK previously installed: `apksigner verify --print-certs old.apk`. The SHA-256 certificate digest is public; the private key is not recoverable from the APK.
- Locate the original matching keystore (e.g. `android/.signing/myhrome-debug.keystore` or the original build machine's debug keystore). Do not commit or send the keystore in chat. Back it up securely.
- In the repository's Settings > Secrets and variables > Actions, set repository secret `MYHROME_DEBUG_KEYSTORE` to the base64 encoding of the matching keystore; set repository variable `MYHROME_ANDROID_CERT_SHA256` to its established certificate SHA-256 (hex, optional colons). Set repository secret `MYHROME_ANDROID_KEYSTORE_PASSWORD` to the keystore password as well. Gradle expects alias `androiddebugkey` and the same store/key password. For a new signing identity, use the bootstrap script below. Do not change the established certificate to make a mismatched APK pass.
- Increment the version code and version name for the next new distributed build. Verify the signed APK and test installing it over the exact existing APK on a test device with data before advertising a compatible update.
- If the original signing key is irretrievably lost, an in-place update from that particular installation is not possible under ordinary Android signing rules. Export supported data first and migrate once to a new stable signing key; never disable Android verification.

CI blocks missing/mismatched signing keys before build and verifies APK signatures before artifact upload and both normal and recovered release publication. Local debug development may still use the machine's debug keystore; such APKs are not distributable upgrades unless signed with the established key.

## One-time new identity (only after deciding to migrate from unrecoverable old debug keys)

On your own computer install Python 3, Java JDK 17+ (keytool), and GitHub CLI (gh). Run `gh auth login`, then `python tools/setup-android-signing.py`. The script makes a password-protected PKCS#12 keystore under your home directory (outside the repository), prompts for a strong password without echo, pins the public certificate fingerprint and sends the private keystore and password directly to GitHub Actions secrets using gh's encrypted-secret API. It never writes secrets to the repository or prints them. Rerunning uses the same local key; it refuses a different pinned fingerprint. Back up the keystore and password in separate protected locations. It can dispatch the build workflow after setup. Any previously installed APK signed by a lost temporary key will require a one-time migration; subsequent releases must use this same key.

CI builds an unsigned debug APK with `-PmyhromeCiUnsigned`, aligns it with pinned Android build tools, then explicitly signs it with the verified persistent keystore. The unsigned intermediate is removed and never uploaded. The final APK is independently verified before artifact upload and again before publication. Android-only signing fixes can trigger the build with an `[android-only]` commit marker without recompiling an unchanged Windows package.

All signing, upload and publication verification uses Android build-tools 36.0.0. Do not select the newest installed apksigner by sorting SDK directories: different versions may emit different certificate report formats. The APK signed with the established key passed the explicit 36.0.0 check in run 46452606647, but a second verifier selected from the SDK failed to parse a certificate digest. Publication remained blocked. The pinned-verifier fix is pending a successful full run.
