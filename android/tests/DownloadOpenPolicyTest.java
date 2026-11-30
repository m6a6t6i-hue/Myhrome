package io.myhrome.browser;
public final class DownloadOpenPolicyTest{
 public static void main(String[] args){
  if(!DownloadOpenPolicy.APK.equals(DownloadOpenPolicy.normalizeMime("Myhrome.APK","application/octet-stream")))throw new AssertionError("APK mime");
  if(!DownloadOpenPolicy.isApk("file.bin","Application/vnd.android.package-archive; charset=utf-8"))throw new AssertionError("APK content type");
  if(DownloadOpenPolicy.isApk("file.apk.zip","application/zip")||DownloadOpenPolicy.isApk("file.xapk",null)||DownloadOpenPolicy.isApk("file.apks",null))throw new AssertionError("Not a single APK");
  if(!"video/mp4".equals(DownloadOpenPolicy.normalizeMime("film.mp4","video/mp4")))throw new AssertionError("Preserve other types");
  for(String u:new String[]{"content://media/external/downloads/12","content://media/external_primary/downloads/999"})if(!DownloadOpenPolicy.validUri(u))throw new AssertionError(u);
  for(String u:new String[]{null,"file:///sdcard/a","content://evil/external/downloads/12","content://media/external/downloads","content://media/external/downloads/1?x=y","content://media/external/images/1","content://media/external/downloads/../1"})if(DownloadOpenPolicy.validUri(u))throw new AssertionError(u);
 }
}
