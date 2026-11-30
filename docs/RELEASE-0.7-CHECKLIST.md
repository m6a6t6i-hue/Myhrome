# Myhrome 0.7.0 release acceptance
Latest fully published candidate: 0.6.28, commit bd1afcc6e397cd7a8d7ae262cf7d4c2c0ff3c897. 0.6.29 pending CI.
Date: 2026-11-30. This is a test plan, not an assertion that hardware tests passed.
Automated evidence: [build run](https://github.com/m6a6t6i-hue/Myhrome/actions/runs/46428397910) — APK/EXE compilation completed successfully; desktop unit suite 92 tests, 89 passed, 3 skipped, 0 failed. [Browser E2E](https://github.com/m6a6t6i-hue/Myhrome/actions/runs/46428397951) passed on Chromium and Firefox. These do not replace packaged application testing.
Additional evidence: [0.6.28 build and publication](https://github.com/m6a6t6i-hue/Myhrome/actions/runs/46433894574) passed, 94 passed / 3 skipped / 0 failed desktop tests; [E2E](https://github.com/m6a6t6i-hue/Myhrome/actions/runs/46433894624) passed. 0.6.27 failed publication HTTP 403, so recovery remains necessary.
## P0 — release blockers
| Scenario | Expected result | Status |
| --- | --- | --- |
| Upgrade existing Windows and Android installations | Existing profile, passwords, bookmarks, notes and settings retained; Android signer compatible | Not run on hardware |
| 20 saved tabs including notes; restart twice | All normal tabs retained; active tab restores; only selected page loads; private tabs absent | Not run on hardware |
| Address field focus, cancel, edit and back | Cancel restores navigation controls; keyboard closes; no trap | Not run on hardware |
| Block ads and consent banners on real websites, including article pages | Filters load, remove supported ads and consent UI, collapse placeholders; core content works | Not run on hardware |
| Play and save non-DRM MP4, HLS and DASH samples | Correct duration, cadence, audio sync and resolution; no slow-motion output; cancel cleans partial file | Not run on hardware |
| Android notification tap (active/completed/failed) | Active opens Downloads, completed opens exact file and dismisses notification, risky file confirms, missing handler safe fallback | Not run on hardware |
| Private swipes and rotation | No private bitmap kept in transitions; navigation and rotation work normally | Not run on hardware |
| Private tabs and downloads | No private history, login, preview or session restore; explicitly saved files retained; new private context isolated | Not run on hardware |
| Camera then microphone, same-URL reload, switch tabs during prompt | No cross-device permission escalation or stale approval; legitimate same-origin capture works | Not run on hardware |
| Unreadable profile / unavailable encryption (disposable profile only) | Existing encrypted data not overwritten, no plaintext fallback; warning visible | Not run on hardware |
| QR pair, live web tab, live note, bookmarks and history | Correct scope; no new parallel sync protocol; no unintended overwrite or deletion | Not run on hardware |
| Disconnect/reconnect LAN and revoke pairing | Live session ends safely; manual reconnect works; revoked requests denied | Not run on hardware |
| Download APK/EXE/ZIP and compare SHA-256 | Correct matching published hashes; previous release retained on failure | 0.6.28 publication passed; hardware verification pending |
| Production installer identity | Authenticode signer verified; Android distribution key verified; upgrade path tested | Open; test artifacts are not production signed |
## P1 — quality and performance
Follow PERFORMANCE-BASELINE.md: three cold starts and 1/5/20-tab runs, same device/power settings/sites. Report medians for startup, process memory, CPU and Android battery. Confirm uninterrupted video/audio/downloads and dirty forms across tab changes. Do not equate preview bytes released with process memory reclaimed. Sleeping loaded pages is deliberately deferred until safe state preservation is established.
## Publication recovery
On GitHub Actions choose **Recover publication from existing build** → Run workflow (main), then enter the completed original run ID and platform. This downloads an existing artifact tied to the source commit, not a new binary; it does not rebuild. A legacy failed publication may be recovered if its artifact still exists. Lower versions never replace newer shared versions. Same version with different bytes is rejected. For the new build pipeline, rerun the failed publish job directly. Do not delete the previous public release to force a retry.
## Release decision
0.6.28 is the latest published test candidate; 0.6.29 awaits CI. Neither is an approved 0.7.0 stable release. Do not bump the version just to mark these unchecked scenarios complete. The release decision requires recorded hardware results and signing status; resolve P0 regressions first. 

## Additional automated stress coverage (0.6.29)
New browser E2E test replaces 24 advertising-related nodes per round, six rounds, checking collapse and article survival on Chromium and Firefox. Native Windows Electron workflow creates 20 tabs (five loaded local fixtures and 15 empty tabs) twice, checks the original unsaved form and JS state, waits for closed WebContents destruction and records process working sets before/after. Disposable profile; test uses development Electron, not installed EXE. These are short stress scenarios, not a multi-hour soak or a proof of absence of memory leaks. Results pending. No new release number or installable build needed for test-only commits; build workflow ignores docs and test-only changes, manual dispatch remains available. Hardware Android and production signing gates unchanged.

## Product decision 2026-11-30
Optimization implementation is closed; proceed directly to the 0.8 development series. No claim that 0.7 stable acceptance passed. 0.6.29 APK/EXE compilation and E2E passed, publication failed HTTP 403. Additional browser churn E2E passed. Native Windows stress did not start Electron (runner executable launch error); updated launcher resolves the actual installed executable. Physical device acceptance, reliable publication and signing remain pending; fix verified regressions as needed, no further speculative optimization.
