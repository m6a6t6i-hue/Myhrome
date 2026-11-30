# Pre-0.7 audit – pass 1 (0.6.17)

Source inspection, not a penetration test or physical device benchmark. Fixed desktop session truncation (32 normal web/note tabs), note restore validation, selection index excluding private/blank tabs, and startup save race while shield assets load. Android retains up to its 24-tab cap. Desktop avoids private tab transition snapshots and scales normal screenshots to 1280px; Android thumbnail max dimension 720px. These are size limits, not measured memory savings. Desktop image copying and note paste bound the streamed response size and request/body lifetime, validate image MIME; media discovery can still update known entries at capacity. Close stops sync service/timer. Existing media remux logic unchanged; previous PTS fixes require real file playback verification. E2E unit suite now has individual test time limits. Tests added for saved sessions and bounded images.

## Release gates still open
- APK and EXE build + regression suite success for this revision.
- Physical-device tests: private sessions and downloads, restore notes, permission boundaries, WebAuthn, sync/QR/revocation, loss of LAN, video HLS/DASH with real audio/video timing, blocker on real sites, keyboard/address navigation.
- Dependency/security review and signed production distribution (currently debug APK; Windows signing not verified).
- Measure startup, 1/5/20-tab RAM, CPU idle, Android battery, video playback and download continuity before deciding on sleeping tabs. Do not claim performance gains without measurements.
- Sleeping tabs require explicit protections for media, downloads, dirty forms, notes and live sync; deferred until baseline. No 0.7.0 release yet.
