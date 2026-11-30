package io.myhrome.browser;
import java.net.URI;
import java.util.Locale;
final class SecurityBoundaries {
 static boolean secureSameOrigin(String page,String requester){String a=origin(page),b=origin(requester);return a!=null&&a.startsWith("https://")&&a.equals(b);}
 static String origin(String value){
  if(value==null||value.length()>32768)return null;
  try{URI u=new URI(value);String scheme=u.getScheme(),host=u.getHost();if(scheme==null||host==null||u.getRawUserInfo()!=null)return null;scheme=scheme.toLowerCase(Locale.ROOT);if(!scheme.equals("https")&&!scheme.equals("http"))return null;int port=u.getPort();if(port>65535)return null;boolean standard=port<0||scheme.equals("https")&&port==443||scheme.equals("http")&&port==80;return scheme+"://"+host.toLowerCase(Locale.ROOT)+(standard?"":":"+port);}catch(Exception e){return null;}
 }
}
