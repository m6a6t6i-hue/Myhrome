# Security phase 0.5.0

Targeted hardening, not a complete security audit. Regression smoke tests on real Windows and Android devices are still needed.

- Opening normal links in new tabs from private pages must remain private.
- Camera and microphone permission on a normal page must not silently authorize private browsing; decisions from private tabs must not be written to Android preferences or shared with normal desktop tabs.
- Android now uses origin-based keys, not legacy host-only permission keys. Existing decisions need to be granted again.
- Windows passwords match the exact scheme, hostname and port; Android fetches exact host only (Gecko controls further origin matching). Some legacy cross-origin/subdomain autofill will intentionally no longer occur.
- Internal note IPC is restricted to the exact top-level note page. Confirm note editing, image pasting and LAN sync still work.
- Test corrupted/unreadable desktop vault on a disposable profile: original data file must not be overwritten. Repair/recovery UI remains to be implemented.
- Test media playback/download, image copy, normal and private tabs, permissions and login on both platforms. No blocker or download pipeline changes.
- Remaining work: phishing and malware reputation, passkeys, full private session lifetime audit, download security and signed update distribution.
