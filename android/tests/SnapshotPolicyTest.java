package io.myhrome.browser;
public final class SnapshotPolicyTest{
 public static void main(String[] args){if(SnapshotPolicy.privateBoundary(false,false)||!SnapshotPolicy.privateBoundary(true,false)||!SnapshotPolicy.privateBoundary(false,true)||!SnapshotPolicy.privateBoundary(true,true))throw new AssertionError();
  int[] portrait=SnapshotPolicy.previewSize(1080,1920),landscape=SnapshotPolicy.previewSize(1920,1080),small=SnapshotPolicy.previewSize(100,50);
  if(portrait[0]!=270||portrait[1]!=480||landscape[0]!=320||landscape[1]!=180||small[0]!=100||small[1]!=50)throw new AssertionError("preview aspect ratio");
  if(24L*320*480*2>12L*1024*1024)throw new AssertionError("preview budget");
  if(SnapshotPolicy.previewSize(0,100)[0]!=0)throw new AssertionError("invalid size");
  String id="0123456789abcdef0123456789abcdef";if(!SnapshotPolicy.matches(id,"https://a.test",id,"https://a.test")||SnapshotPolicy.matches(id,"https://b.test",id,"https://a.test")||SnapshotPolicy.validId("../file"))throw new AssertionError("preview identity");
 }
}
