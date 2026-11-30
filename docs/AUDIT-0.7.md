# Pre-0.7 audit – pass 1 (0.6.17)

Source inspection, not a penetration test or physical device benchmark. Fixed desktop session truncation (32 normal web/note tabs), note restore validation, selection index excluding private/blank tabs, and startup save race while shield assets load. Android retains up to its 24-tab cap. Desktop avoids private tab transition snapshots and scales normal screenshots to 1280px; Android thumbnail max dimension 720px. These are size limits, not measured memory savings. Desktop image copying and note paste bound the streamed response size and request/body lifetime, validate image MIME; media discovery can still update known entries at capacity. Close stops sync service/timer. Existing media remux logic unchanged; previous PTS fixes require real file playback verification. E2E unit suite now has individual test time limits. Tests added for saved sessions and bounded images.

## Release gates still open
- APK and EXE build + regression suite success for this revision.
- Physical-device tests: private sessions and downloads, restore notes, permission boundaries, WebAuthn, sync/QR/revocation, loss of LAN, video HLS/DASH with real audio/video timing, blocker on real sites, keyboard/address navigation.
- Dependency/security review and signed production distribution (currently debug APK; Windows signing not verified).
- Measure startup, 1/5/20-tab RAM, CPU idle, Android battery, video playback and download continuity before deciding on sleeping tabs. Do not claim performance gains without measurements.
- Sleeping tabs require explicit protections for media, downloads, dirty forms, notes and live sync; deferred until baseline. No 0.7.0 release yet.

## Pass 2 (0.6.18)
Added local, manually copied performance snapshots in the existing About screen. Windows: summed working-set memory, Electron-reported CPU, startup milestones and tab counts. Android: visible process RSS or clearly labelled UI PSS fallback, UI process CPU only, activity startup, shield readiness and first contentful paint. Android process memory sampling moves off the UI thread. No URLs, page titles, credentials, or telemetry in reports. Metrics differ by platform and must not be directly compared. Actual cold-start, idle and 1/5/20-tab measurements remain open. No automatic sleeping/closing/reloading tabs until dirty form, media, download and sync protection can be validated.

## Pass 3 (0.6.19)
Startup restores saved tab entries without loading all pages. The chosen tab loads after protection initialization; other restored entries load once selected. Windows retains existing WebContentsView allocation for compatibility, so this is deferred navigation, not renderer disposal. Android also defers GeckoSession.open for restored background entries. Android persists selected normal tab index separately, with legacy fallback to the last saved tab. Newly opened tabs and already loaded documents are not suspended or reloaded by this feature. Diagnostics include the number waiting to load. Real startup/RAM/battery gains must be measured. No automatic sleeping of loaded documents.
