package io.myhrome.browser;
/** Monotonic crash timestamps; -1 is the initial state, not device boot time. */
final class CrashRecovery {
    static boolean autoRetry(long previous,long now){return previous<0||now<previous||now-previous>=20_000;}
}
