package io.myhrome.browser;
final class MediaTimeline {
    long count,min=Long.MAX_VALUE,max=Long.MIN_VALUE;
    void sample(long pts){if(pts<0)throw new IllegalArgumentException("Invalid presentation timestamp");count++;min=Math.min(min,pts);max=Math.max(max,pts);}
    long span(){return count==0?0:max-min;}
    static boolean equivalent(MediaTimeline input,MediaTimeline output){return input.count>0&&input.count==output.count&&Math.abs(input.span()-output.span())<=Math.max(1000L,input.span()/100000);}
    static boolean durationMatches(long expected,long actual){return actual>0&&(expected<=0||Math.abs(expected-actual)<=Math.max(1000000L,expected/100));}
}
