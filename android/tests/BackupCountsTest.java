package io.myhrome.browser;
import java.util.*;
public final class BackupCountsTest {
 static void check(BackupCounts.Count c,int a,int d,int l){if(!c.equals(new BackupCounts.Count(a,d,l)))throw new AssertionError();}
 public static void main(String[] args){
  check(BackupCounts.count(List.of("a"),List.of("a","b","c"),2),1,1,1);
  check(BackupCounts.count(List.of("a","b"),List.of("a","c"),1),0,1,1);
  List<String> all=new ArrayList<>();for(int i=0;i<300;i++)all.add("https://example.test/"+i);
  check(BackupCounts.count(List.of(),all,200),200,0,100);
  check(BackupCounts.count(List.of(),List.of(),200),0,0,0);
  System.out.println("BackupCounts: tests passed");
 }
}
