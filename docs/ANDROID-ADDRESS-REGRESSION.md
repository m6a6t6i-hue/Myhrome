# Android address bar regression checklist (0.4.4)

Device validation required; CI compilation and desktop E2E cannot verify Android focus/IME.

1. Open a normal HTTPS page. Tap the address. Left X replaces Home; the right copy and clear actions remain.
2. Enter a different URL without submitting. Tap left X. Keyboard and suggestions close, the current page stays in place, the original address returns, Home and normal controls return. No new tab or history navigation.
3. Repeat with empty text, a visible suggestion popup, a private tab, a new tab and a note tab. Repeat in portrait and landscape.
4. Tap right X: text clears, editing remains active. Tap Copy: address is copied, no navigation. Submit a valid URL or select a suggestion: navigation still works.
5. Press Android Back while the editor is focused (IME may consume first Back); when delivered to Activity, cancels editing before navigation/tab close. Physical Escape cancels editing.
6. Rapidly enter/cancel/re-enter and rotate: cancel remains reachable while focused. Verify normal star, sync, tabs and menu controls after cancellation.
