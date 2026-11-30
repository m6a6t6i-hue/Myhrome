package io.myhrome.browser;
public final class TabMotionTest{
 public static void main(String[] args){
  if(TabMotion.cold(false,false,false,true,true,true))throw new AssertionError("warm tab must not load");
  if(!TabMotion.cold(true,false,false,true,true,true)||!TabMotion.cold(false,false,false,true,true,false))throw new AssertionError("cold tab");
  if(TabMotion.ready(true,true,true,true,false,200)||TabMotion.ready(false,true,true,false,false,200)||TabMotion.ready(false,false,true,true,false,200))throw new AssertionError("premature reveal");
  if(!TabMotion.ready(false,true,true,true,false,200)||!TabMotion.ready(false,true,false,false,false,100))throw new AssertionError("ready surface");
  if(!TabMotion.ready(false,false,true,false,true,300)||TabMotion.canReveal(1,2,true))throw new AssertionError("error or stale generation");
 }
}
