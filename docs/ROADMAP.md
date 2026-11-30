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
- 0.6.x: edit conflict resolution, password sync after review.
- 0.7: sleeping tabs, session restoration and memory/battery benchmarks; never suspend active downloads/media or dirty forms.
- 0.8: profiles, PiP, tab groups/pinning, PDF viewer, PWA support, DNS over HTTPS where platform permits, constrained extension compatibility after security review.
- 0.9: site compatibility, accessibility, offline/error conditions, long-running tests and signed installers.

No forced account, advertising, extra UI clutter or silent weakening of browser security. Not all platform capabilities are identical.

- 0.6.9 media hotfix: preserve sample PTS including B-frames, verify remux sample counts/spans and HLS duration; group confirmed HLS master/children and allow explicit quality selection on Android. Next sync conflict work deferred until verification.
