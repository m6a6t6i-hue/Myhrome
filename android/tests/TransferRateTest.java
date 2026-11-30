package io.myhrome.browser;
public final class TransferRateTest {
 public static void main(String[] args){
  TransferRate r=new TransferRate();
  if(r.value(0)!=-1)throw new AssertionError("inactive");
  r.start(0);r.add(1000000,250);r.add(1000000,1000);
  if(r.value(1000)!=2000000)throw new AssertionError("network transfer");
  if(r.value(3600)!=0)throw new AssertionError("stall");
  r.stop();if(r.value(3600)!=-1)throw new AssertionError("stop");
  r.start(5000);r.add(500000,6000);if(r.value(6000)!=500000)throw new AssertionError("resume");
  System.out.println("TransferRateTest passed");
 }
}
