# Android upgrade signing

The package ID is `io.myhrome.browser`. Android requires a matching signing certificate (or a valid rotation lineage) to update an installed package without clearing its data. A fresh CI runner's default debug keystore is not a stable release key.

## Recovery
- Preserve the existing installation. Export the existing encrypted library backup where possible (bookmarks and optional history only); save important notes separately. Do not clear app data.
- Identify the signer of the installed APK or the exact APK previously installed: `apksigner verify --print-certs old.apk`. The SHA-256 certificate digest is public; the private key is not recoverable from the APK.
- Locate the original matching keystore (e.g. `android/.signing/myhrome-debug.keystore` or the original build machine's debug keystore). Do not commit or send the keystore in chat. Back it up securely.
- In the repository's Settings > Secrets and variables > Actions, set repository secret `MYHROME_DEBUG_KEYSTORE` to the base64 encoding of the matching keystore; set repository variable `MYHROME_ANDROID_CERT_SHA256` to its established certificate SHA-256 (hex, optional colons). The current Gradle config expects alias androiddebugkey and the existing Android debug keystore password. Do not change the established certificate to make a mismatched APK pass.
- Increment the version code and version name for the next new distributed build. Verify the signed APK and test installing it over the exact existing APK on a test device with data before advertising a compatible update.
- If the original signing key is irretrievably lost, an in-place update from that particular installation is not possible under ordinary Android signing rules. Export supported data first and migrate once to a new stable signing key; never disable Android verification.

CI blocks missing/mismatched signing keys before build and verifies APK signatures before artifact upload and both normal and recovered release publication. Local debug development may still use the machine's debug keystore; such APKs are not distributable upgrades unless signed with the established key.
