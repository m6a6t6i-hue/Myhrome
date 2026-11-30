package io.myhrome.browser;
public final class DownloadOpenPolicyTest{
 public static void main(String[] args){
  for(String u:new String[]{"content://media/external/downloads/12","content://media/external_primary/downloads/999"})if(!DownloadOpenPolicy.validUri(u))throw new AssertionError(u);
  for(String u:new String[]{null,"file:///sdcard/a","content://evil/external/downloads/12","content://media/external/downloads","content://media/external/downloads/1?x=y","content://media/external/images/1","content://media/external/downloads/../1"})if(DownloadOpenPolicy.validUri(u))throw new AssertionError(u);
 }
}
