package io.myhrome.browser;
import java.util.Locale;
// Actual network bytes, aggregated across parallel segment readers. A monotonic clock is supplied by the caller.
final class TransferRate {
    private boolean active;
    private long at,bytes,last;
    private double rate;
    synchronized void start(long now){active=true;at=now;last=now;bytes=0;rate=-1;}
    synchronized void stop(){active=false;bytes=0;rate=-1;}
    synchronized void add(int count,long now){
        if(!active||count<=0)return;
        bytes+=count;last=now;
        if(now-at>=500){double measured=1000.0*bytes/(now-at);rate=rate>0?.6*measured+.4*rate:measured;bytes=0;at=now;}
    }
    synchronized double value(long now){
        if(!active)return -1;
        if(now-last>2500)return 0;
        return rate;
    }
    static long remaining(long received,long total,double speed){
        if(received<0||total<=0||received>=total||!Double.isFinite(speed)||speed<=0)return -1;
        double seconds=Math.ceil((total-received)/speed);
        return seconds>604800?-1:Math.max(1,(long)seconds);
    }
    static long remainingSegments(int done,int total,long elapsedMs,double speed){
        if(done<=0||total<=done||elapsedMs<1000||!Double.isFinite(speed)||speed<=0)return -1;
        return remaining(done,total,1000.0*done/elapsedMs);
    }
    static String duration(long seconds){
        if(seconds<0)return "";
        long h=seconds/3600,m=(seconds%3600)/60,s=seconds%60;
        return h>0?h+" h "+m+" min":m>0?m+" min "+s+" s":s+" s";
    }
    static String label(double speed){return String.format(Locale.getDefault(),"%.2f MB/s",Math.max(0,speed)/1000000.0);}
}
