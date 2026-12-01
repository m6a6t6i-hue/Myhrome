# Android scroll smoothness 0.9.37

Conservative pass: defer automatic thumbnail capture and discard its result if touch starts before capture completes. Preserve the explicit tab-grid capture, tab-swipe/rotate gestures, fullscreen and pull-to-refresh behavior. The 1.4s quiet period is a heuristic for the initial fling; it is not a native frame-timing measurement. Coalesce delayed retries and skip very recent previews.

Android cleanup queues blocked-resource collapse and runs it after scrolling, without changing network blocking or filter rules. Cosmetic cleanup includes pending roots in the time budget (6ms target on Android; individual DOM operations can exceed it). The shared idle scheduler rechecks touch/scroll immediately before work. Cookie and secondary interstitial cleanup on Android use the same idle scheduler. No change to GeckoView backend, APZ prefs, renderer settings or display refresh rate.

Tests: idle callback race, preview gate, browser regression test for deferred cleanup and article survival. Physical Android frame pacing and long-fling performance still require measurement. During fast scroll, empty ad placeholders may collapse after the gesture rather than immediately.
