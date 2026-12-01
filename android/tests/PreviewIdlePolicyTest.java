package io.myhrome.browser;
public final class PreviewIdlePolicyTest {
 public static void main(String[] args){
  PreviewIdlePolicy p=new PreviewIdlePolicy();if(p.delay(0)!=0)throw new AssertionError("initial");
  p.touch(false,100);if(p.delay(5000)!=700)throw new AssertionError("held finger");
  p.touch(true,5000);if(p.delay(6000)!=400||p.delay(6400)!=0)throw new AssertionError("fling quiet period");
  p.touch(false,6500);p.cancel(6600);if(p.delay(7000)!=1000||p.delay(8000)!=0)throw new AssertionError("focus loss");
  p.touch(false,8100);p.touch(true,8200);p.touch(false,8300);if(p.delay(10000)!=700)throw new AssertionError("second gesture");
 }
}
