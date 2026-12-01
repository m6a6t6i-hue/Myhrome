package io.myhrome.browser;
public final class DownloadLifetimeTest {
 static void check(boolean b){if(!b)throw new AssertionError();}
 public static void main(String[] args){
  DownloadSessionLease<Object> lease=new DownloadSessionLease<>();Object a=new Object(),b=new Object();int[] closed={0};
  Runnable one=lease.retain(a),two=lease.retain(a),three=lease.retain(b);
  lease.detach(a,()->closed[0]++);check(closed[0]==0);one.run();one.run();check(closed[0]==0);two.run();check(closed[0]==1);
  three.run();check(closed[0]==1);lease.detach(b,()->closed[0]++);check(closed[0]==2);
  check(DownloadResumePolicy.matches("bytes 100-199/200",100,200));
  check(!DownloadResumePolicy.matches("bytes 99-199/200",100,200));
  check(!DownloadResumePolicy.matches("bytes 100-199/201",100,200));
  check(!DownloadResumePolicy.matches(null,100,200));
  check(DownloadResumePolicy.retryableHttp(408));check(DownloadResumePolicy.retryableHttp(429));check(DownloadResumePolicy.retryableHttp(503));
  check(!DownloadResumePolicy.retryableHttp(403));check(!DownloadResumePolicy.retryableHttp(410));check(!DownloadResumePolicy.retryableHttp(200));
  System.out.println("Download lifetime and byte range OK");
 }
}
