package io.myhrome.browser;
import java.util.*;
final class BackupCounts {
 static final class Count {
  final int added,duplicates,limited;
  Count(int a,int d,int l){added=a;duplicates=d;limited=l;}
  @Override public boolean equals(Object o){return o instanceof Count c&&added==c.added&&duplicates==c.duplicates&&limited==c.limited;}
  @Override public int hashCode(){return Objects.hash(added,duplicates,limited);}
 }
 static Count count(List<String> existing,List<String> incoming,int limit){
  Set<String> seen=new HashSet<>(existing);int added=0,duplicates=0,limited=0;
  for(String url:incoming){if(!seen.add(url)){duplicates++;continue;}if(existing.size()+added<limit)added++;else limited++;}
  return new Count(added,duplicates,limited);
 }
}
