package io.myhrome.browser;
public final class TabSearchTest{
 static void check(boolean b){if(!b)throw new AssertionError();}
 public static void main(String[] args){check(TabSearch.matches(false,false,"Łódź – wiadomości","https://onet.pl","lodz onet"));check(!TabSearch.matches(false,true,"Łódź","https://onet.pl","lodz"));check(!TabSearch.matches(true,false,"Łódź","",""));check(TabSearch.matches(true,true,"Karta prywatna","",""));check(!TabSearch.matches(false,false,"Notatka","","unknown"));check(!TabSearch.matches(false,false,"","",new String(new char[257])));}
}
