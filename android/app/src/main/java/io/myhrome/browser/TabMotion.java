package io.myhrome.browser;
// A switch is not a navigation. A cold tab needs both a rendered page and a settled shield.
final class TabMotion {
 static final long MAX_COVER_MS=2800, FRAME_FALLBACK_MS=120, SPINNER_DELAY_MS=950;
 static boolean cold(boolean deferred,boolean pending,boolean loading,boolean painted,boolean shield,boolean clean){
    return deferred||pending||loading||!painted||(shield&&!clean);
 }
 static boolean ready(boolean waitingForNavigation,boolean painted,boolean shield,boolean clean,boolean error,long elapsed){
    if(waitingForNavigation)return false;
    return (painted||error)&&(!shield||clean||error||elapsed>=MAX_COVER_MS);
 }
 static boolean canReveal(long generation,long current,boolean ready){return generation==current&&ready;}
}
