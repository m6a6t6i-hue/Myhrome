package io.myhrome.browser;
import java.text.Normalizer;
import java.util.Locale;
final class TabSearch{
 static String fold(String value){return Normalizer.normalize(value==null?"":value,Normalizer.Form.NFD).replaceAll("\\p{M}","").toLowerCase(Locale.ROOT).replace('ł','l');}
 static boolean matches(boolean scope,boolean priv,String title,String url,String query){
  if(scope!=priv||query==null||query.length()>256)return false;
  String hay=fold(title)+" "+fold(url);for(String part:fold(query).trim().split("\\s+"))if(!hay.contains(part))return false;return true;
 }
}
