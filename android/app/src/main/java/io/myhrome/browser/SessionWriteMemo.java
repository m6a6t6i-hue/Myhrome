package io.myhrome.browser;
import java.util.Objects;
// Only skip after a successful staged write, and only while the stored ciphertexts are unchanged.
final class SessionWriteMemo{
 private boolean saved;
 private String list,index,tabsRaw,indexRaw,notesRaw;
 boolean unchanged(String l,String i,String t,String a,String n){return saved&&Objects.equals(list,l)&&Objects.equals(index,i)&&Objects.equals(tabsRaw,t)&&Objects.equals(indexRaw,a)&&Objects.equals(notesRaw,n);}
 void saved(String l,String i,String t,String a,String n){saved=true;list=l;index=i;tabsRaw=t;indexRaw=a;notesRaw=n;}
}
