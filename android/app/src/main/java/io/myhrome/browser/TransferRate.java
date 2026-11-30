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
    static String label(double speed){return String.format(Locale.getDefault(),"%.2f MB/s",Math.max(0,speed)/1000000.0);}
}
