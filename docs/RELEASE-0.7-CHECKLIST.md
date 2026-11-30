# Myhrome 0.7.0 release acceptance
Baseline candidate: 0.6.24, commit 5a4854b2111635532c342cb2a5ee594cd2bce122.
Date: 2026-11-30. This is a test plan, not an assertion that hardware tests passed.
Automated evidence: [build run](https://github.com/m6a6t6i-hue/Myhrome/actions/runs/46428397910) — APK/EXE compilation completed successfully; desktop unit suite 92 tests, 89 passed, 3 skipped, 0 failed. [Browser E2E](https://github.com/m6a6t6i-hue/Myhrome/actions/runs/46428397951) passed on Chromium and Firefox. These do not replace packaged application testing.
## P0 — release blockers
| Scenario | Expected result | Status |
| --- | --- | --- |
| Upgrade existing Windows and Android installations | Existing profile, passwords, bookmarks, notes and settings retained; Android signer compatible | Not run on hardware |
| 20 saved tabs including notes; restart twice | All normal tabs retained; active tab restores; only selected page loads; private tabs absent | Not run on hardware |
| Address field focus, cancel, edit and back | Cancel restores navigation controls; keyboard closes; no trap | Not run on hardware |
| Block ads and consent banners on real websites, including article pages | Filters load, remove supported ads and consent UI, collapse placeholders; core content works | Not run on hardware |
| Play and save non-DRM MP4, HLS and DASH samples | Correct duration, cadence, audio sync and resolution; no slow-motion output; cancel cleans partial file | Not run on hardware |
| Private tabs and downloads | No private history, login, preview or session restore; explicitly saved files retained; new private context isolated | Not run on hardware |
| Camera then microphone, same-URL reload, switch tabs during prompt | No cross-device permission escalation or stale approval; legitimate same-origin capture works | Not run on hardware |
| Unreadable profile / unavailable encryption (disposable profile only) | Existing encrypted data not overwritten, no plaintext fallback; warning visible | Not run on hardware |
| QR pair, live web tab, live note, bookmarks and history | Correct scope; no new parallel sync protocol; no unintended overwrite or deletion | Not run on hardware |
| Disconnect/reconnect LAN and revoke pairing | Live session ends safely; manual reconnect works; revoked requests denied | Not run on hardware |
| Download APK/EXE/ZIP and compare SHA-256 | Correct matching published hashes; previous release retained on failure | Publication verification in progress |
| Production installer identity | Authenticode signer verified; Android distribution key verified; upgrade path tested | Open; test artifacts are not production signed |
## P1 — quality and performance
Follow PERFORMANCE-BASELINE.md: three cold starts and 1/5/20-tab runs, same device/power settings/sites. Report medians for startup, process memory, CPU and Android battery. Confirm uninterrupted video/audio/downloads and dirty forms across tab changes. Do not equate preview bytes released with process memory reclaimed. Sleeping loaded pages is deliberately deferred until safe state preservation is established.
## Publication recovery
On GitHub Actions choose **Recover publication from existing build** → Run workflow (main), then enter the completed original run ID and platform. This downloads an existing artifact tied to the source commit, not a new binary; it does not rebuild. A legacy failed publication may be recovered if its artifact still exists. Lower versions never replace newer shared versions. Same version with different bytes is rejected. For the new build pipeline, rerun the failed publish job directly. Do not delete the previous public release to force a retry.
## Release decision
0.6.24 is a test candidate, not an approved 0.7.0 stable release. Do not bump the version just to mark these unchecked scenarios complete. The release decision requires recorded hardware results and signing status; resolve P0 regressions first. 
