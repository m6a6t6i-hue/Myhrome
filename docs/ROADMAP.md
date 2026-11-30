# Roadmap – daily driver

Every phase must pass APK/EXE build, existing tests and platform smoke tests before the next phase. Changes to blockers, media exports and privacy are regression-sensitive. Do not claim a capability until tested on actual Windows and Android devices.

- 0.4.0: bookmark HTML import/export (flat initially), reopen closed normal tabs, private-tab isolation.
- 0.4.1: bookmark folder labels and edit/move; explicit HTTPS password CSV import with OS-authenticated encrypted storage, no overwrite by default. Flat HTML interchange still applies.
- 0.4.2: nested bookmark HTML interchange (folder paths), Chrome Takeout/Myhrome JSON history import and export, without overwriting existing entries.
- 0.4.3: encrypted local form profile, OS authentication and explicit per-site fill of visible empty standard autocomplete text fields on HTTPS; top frame only, no payment or password fields, no automatic submission.
- 0.5.0: private child tabs retain privacy; isolate permission decisions by origin and private tab; restrict desktop credential and note IPC to origin/frame; guard against overwriting unreadable desktop vault.
- 0.5.1: local exact-URL phishing list and executable download warnings. No URL reputation queries for browsing history; no claim of antivirus scanning.
- 0.5.2: native GeckoView WebAuthn ActivityDelegate, Electron discoverable-credential account selection, deny HTTPS downgrade after TLS/certificate errors. Native device testing pending.
- 0.5.3: rotate private contexts after last private tab, retire old desktop context after downloads finish, isolate desktop media credentials, warn before opening executables on Android.
- 0.5.x: remaining security audit, malware/file reputation, signed updates, validate platform passkeys/WebAuthn with actual sites.
- 0.6.0: explicit one-way LAN bookmark/history transfer, AES-GCM transport with verification code displayed on both devices, additive merge, no password payloads.
- 0.6.1: optional persistent pairing after code verification, encrypted pair store, scoped mutual challenge/response on subsequent manual transfers, revocation.
- 0.6.2: opt-in foreground bidirectional bookmark exchange with paired devices, local deletion suppression, no automatic history/password transfer.
- 0.6.3: separate opt-in automatic history exchange with history-specific mutual proof, local time cutoff and suppression; clear-history disables automatic history exchange.
- 0.6.4: explicit settings transfer (theme, search engine, animations), code verification and receiver preview; no changes to security settings.
- 0.6.5: portable password-encrypted library backup and additive restore, AES-256-GCM and PBKDF2-SHA256; history optional, no credentials.
- 0.6.6: existing live tab and note sync uses the same paired device identity with mutual proof before any page or note content is sent; explicit per-session receiver consent and legacy one-time links retained; shared discovery coalesced.
- 0.6.7: unified Sync settings panel and standalone verified device pairing without library transfer, including live-only permission scope.
- 0.6.8: QR invitation for existing standalone pairing, Android camera scan, expiring single-use invitation and explicit code comparison; coalesced live sync tests use isolated ports and socket cleanup.
- 0.6.10–0.6.24: bookmark conflicts, device controls, remote tab list, sync recovery, session restoration, lazy loading, preview memory saver, energy saver, encrypted storage hardening, permission isolation and verified release publication. 0.6.24 build and browser E2E passed; physical acceptance still open.
- 0.6.25: bounded favicon cache, avoid redundant native view layout and encrypted session writes, coalesce diagnostics.
- 0.7 workstream closed by product decision 2026-11-30; 0.6.25–0.6.29 implemented startup, DOM, preview and storage optimizations. No further speculative optimization or loaded-page sleeping. Physical acceptance, native stress harness and signing remain outstanding quality tasks, not claimed complete.
- 0.8.0 development: local tab search (desktop menu/right-click/Ctrl+Shift+A; Android menu/long-press tab count); same privacy context only, no saved query or extra permanent toolbar controls. First development build, not a stable release.
- 0.8.1 development: persistent contextual pinned tabs.
- 0.8.2 development: named local tab groups with collapse/expand, active tab remains visible, encrypted per-tab session metadata; pinned and private tabs excluded. Native acceptance pending.
- 0.8.3 development: audited existing reader/PDF/translation and Android fullscreen PiP; desktop contextual native video PiP when supported, explicit translation destination and external URL disclosure, PDF navigation race guard, reader overflow restoration. Actual native playback and PDF viewing compatibility remain to be tested.
- 0.8.4 development: optional desktop split view for two loaded normal web tabs, contextual entry/exit, automatic suspend in narrow windows or side panels; direct Android offline PDF export via system file picker (desktop PDF export already exists). No offline interactive HTML/PWA archive yet. Artifact checksums and publishing failure summary; repository permissions still required for Releases. Native acceptance pending.
- 0.8.5 development: repair Windows native stress launcher and add native menu, pin, group, encrypted persistence and split-view assertions. Build 0.8.4 APK/EXE, browser E2E and publication passed. PWA installation deferred: Electron/GeckoView are embedded engines, not the complete Chrome/Firefox installation managers; shortcuts alone are not PWA installation. Interactive offline archive deferred pending resource capture, origin isolation and executable-content review. Existing offline PDF export is retained. No feature expansion before 0.9 regression acceptance.
- Android release blocker: logs confirmed missing persistent signing secret and runner-generated debug certificates in 0.6.24/0.6.29 and 0.8.0–0.8.5. Require established certificate fingerprint and keystore; fail closed at build and recovery/publication. No compatible upgrade for an already-installed APK unless its original private key is recovered. Verify upgrade preserving data before resuming feature work.
- 0.8.6: one-time signing setup script; password-protected persistent PKCS#12, strict CI signer checks. Publication blocked until owner provisions secrets and the certificate fingerprint. Test update preserving data across two newly signed versions before marking upgrade fixed.
- 0.8.6 signing gate passed in run 46453130301: established certificate verified on key and APK before upload and again at publication. Native Windows stress and browser E2E passed. Physical upgrade acceptance still pending.
- 0.9.0 development: platform-specific update metadata requires uploaded binary and checksum companion with SHA-256 asset digests; reject duplicates, incomplete releases, untrusted download URLs. Open fixed official asset download on explicit confirmation, no silent installation. Android versionCode 92 for in-place upgrade test against signed 0.8.6 (91). Windows Authenticode remains outstanding. The metadata check does not itself hash the downloaded file; Android OS verifies the installed APK signature.
- 0.9.1 urgent media regression hotfix: inline playback must not enter PiP automatically; Android PiP requires explicit context-menu selection and confirmed active fullscreen media; desktop page-world PiP requests rejected, trusted context-menu path retained. Fullscreen wrappers hidden until granted and rolled back on rejection/exit/navigation. Browser E2E regression added; confirm reported site/device behavior before calling fixed. No downloader changes.
- 0.9.1 follow-up: distinguish successful user-activated fullscreen from actual denied fullscreen in E2E; explicitly simulate asynchronous rejection and synchronous throw and verify exact original DOM position/styles, also through the media menu. Android explicit PiP starts fullscreen before waiting for playback. No further feature changes until acceptance.
- 0.9: site compatibility, accessibility, sync stability, backup improvements, security, long-running tests and signed installers. Optional durable notes/group sync and password sync only after explicit security review.
- 1.0: stable public release, signed distribution, safe upgrades, open-source documentation and no known critical regressions.

## Scope constraints confirmed 2026-11-30
No browser extensions, no user profiles, no UI redesign, no Media Downloader 2.0. Preserve the current look and interaction patterns; new features must be contextual and compatible. Do not remove existing functions. Group related work and avoid version churn. Test candidate is not a production release.

No forced account, advertising, extra UI clutter or silent weakening of browser security. Not all platform capabilities are identical.

- 0.6.9 media hotfix: preserve sample PTS including B-frames, verify remux sample counts/spans and HLS duration; group confirmed HLS master/children and allow explicit quality selection on Android. Next sync conflict work deferred until verification.
