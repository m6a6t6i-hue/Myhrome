package io.myhrome.browser;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
final class TranslationPolicy{
 static final String[] CODES={"pl","en","de","fr","es","it","uk","ja"},LABELS={"Polski","Angielski","Niemiecki","Francuski","Hiszpański","Włoski","Ukraiński","Japoński"};
 static String url(String source,String language){if(source==null||!Arrays.asList(CODES).contains(language))return null;try{URI u=new URI(source);if(!("https".equalsIgnoreCase(u.getScheme())||"http".equalsIgnoreCase(u.getScheme()))||u.getHost()==null||u.getRawUserInfo()!=null)return null;String clean=u.toASCIIString().split("#",2)[0];return "https://translate.google.com/translate?sl=auto&tl="+language+"&u="+URLEncoder.encode(clean,StandardCharsets.UTF_8.name());}catch(Exception e){return null;}}
}
