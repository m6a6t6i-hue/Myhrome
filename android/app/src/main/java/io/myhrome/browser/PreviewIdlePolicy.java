package io.myhrome.browser;
/** Background snapshots must not compete with touch input or the initial inertial fling. */
final class PreviewIdlePolicy {
    static final long QUIET_MS=1400,HELD_RECHECK_MS=700;
    private boolean touching;
    private long quietUntil;
    void touch(boolean finished,long now){touching=!finished;quietUntil=now+QUIET_MS;}
    void cancel(long now){if(touching)touch(true,now);}
    long delay(long now){return touching?HELD_RECHECK_MS:Math.max(0,quietUntil-now);}
}
