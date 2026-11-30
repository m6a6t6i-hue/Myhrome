package io.myhrome.browser;
public final class TranslationPolicyTest{
 static void check(boolean b){if(!b)throw new AssertionError();}
 public static void main(String[] args)throws Exception{String t=TranslationPolicy.url("https://example.com/a?q=a%26b#secret","de");check(t.startsWith("https://translate.google.com/translate?sl=auto&tl=de&u="));check(java.net.URLDecoder.decode(t.substring(t.indexOf("&u=")+3),"UTF-8").equals("https://example.com/a?q=a%26b"));check(TranslationPolicy.url("https://u:p@example.com","en")==null);check(TranslationPolicy.url("file:///a","en")==null);check(TranslationPolicy.url("https://example.com","bad")==null);}
}
