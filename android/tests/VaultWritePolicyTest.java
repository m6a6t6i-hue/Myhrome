package io.myhrome.browser;
import java.util.*;
public final class VaultWritePolicyTest{
 static void check(boolean b){if(!b)throw new AssertionError();}
 public static void main(String[] args){
  Map<String,String> data=new LinkedHashMap<>();data.put("tabs","[]");data.put("tabs-active","1");
  check(VaultWritePolicy.stage(data,k->true,x->"v1:cipher").size()==2);
  check(VaultWritePolicy.stage(data,k->!k.equals("tabs"),x->"v1:cipher")==null);
  check(VaultWritePolicy.stage(data,k->true,x->x.equals("1")?"":"v1:cipher")==null);
  check(VaultWritePolicy.stage(data,k->true,x->x)==null);
  check(VaultWritePolicy.stage(data,k->true,x->{throw new IllegalStateException();})==null);
 }
}
