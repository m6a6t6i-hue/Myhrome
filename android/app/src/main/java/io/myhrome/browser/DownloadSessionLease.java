package io.myhrome.browser;
import java.util.IdentityHashMap;
// Main-thread ownership only. A detached tab is closed exactly once after its last response is consumed.
final class DownloadSessionLease<T> {
 private static final class Entry {int refs;boolean detached;Runnable close;}
 private final IdentityHashMap<T,Entry> entries=new IdentityHashMap<>();
 Runnable retain(T session){
  Entry e=entries.computeIfAbsent(session,k->new Entry());e.refs++;
  return new Runnable(){boolean released;public void run(){if(released)return;released=true;if(--e.refs==0){entries.remove(session);if(e.detached)e.close.run();}}};
 }
 void detach(T session,Runnable close){
  Entry e=entries.get(session);if(e==null){close.run();return;}
  if(!e.detached){e.detached=true;e.close=close;}
 }
}
