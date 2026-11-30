package io.myhrome.browser;
public final class ThreatRulesTest {
 public static void main(String[] args)throws Exception{
  StringBuilder b=new StringBuilder();for(int i=0;i<100;i++)b.append("https://site.test/path?id=").append(i).append('\n');
  java.util.Set<String> list=ThreatRules.parse(new java.io.ByteArrayInputStream(b.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8)));
  if(!list.contains(ThreatRules.key("https://SITE.test/path?id=1#frag"))||list.contains(ThreatRules.key("https://site.test/"))||ThreatRules.key("javascript:alert(1)")!=null)throw new AssertionError();
  if(!ThreatRules.risky("photo.jpg.EXE ","")||!ThreatRules.risky("download","application/vnd.android.package-archive")||ThreatRules.risky("movie.mp4","video/mp4"))throw new AssertionError();
  System.out.println("Threat rules tests passed");
 }
}
