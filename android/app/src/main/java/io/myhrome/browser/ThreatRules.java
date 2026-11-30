package io.myhrome.browser;
import java.net.URI;
import java.util.*;
import java.io.*;
import java.nio.charset.StandardCharsets;

final class ThreatRules {
 static final int MAX=24*1024*1024;
 static String key(String raw){
  try{if(raw==null||raw.length()>32768)return null;URI u=new URI(raw);String origin=SecurityBoundaries.origin(raw);if(origin==null)return null;String path=u.getRawPath();if(path==null||path.isEmpty())path="/";return origin+path+(u.getRawQuery()==null?"":"?"+u.getRawQuery());}catch(Exception e){return null;}
 }
 static Set<String> parse(InputStream input)throws IOException{
  HashSet<String> out=new HashSet<>();try(InputStream in=input;ByteArrayOutputStream data=new ByteArrayOutputStream()){byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1){if(data.size()+n>MAX)throw new IOException("Too large");data.write(b,0,n);}try(BufferedReader r=new BufferedReader(new StringReader(new String(data.toByteArray(),StandardCharsets.UTF_8)))){String line;while((line=r.readLine())!=null){String k=key(line.trim());if(k!=null)out.add(k);if(out.size()>250000)throw new IOException("Too many entries");}}}
  if(out.size()<100)throw new IOException("Incomplete");return out;
 }
 static final Set<String> RISK=new HashSet<>(Arrays.asList("exe msi msp msix appx appxbundle apk apks xapk aab bat cmd com scr pif cpl reg ps1 psm1 vbs vbe js jse wsf wsh hta jar lnk sh dmg pkg deb rpm iso img dll sys ocx chm url scf sct msc msi mst mht".split(" ")));
 static boolean risky(String name,String mime){if(name!=null&&java.util.regex.Pattern.compile("[\\u202a-\\u202e\\u2066-\\u2069]").matcher(name).find())return true;String n=java.text.Normalizer.normalize(name==null?"":name,java.text.Normalizer.Form.NFKC).replaceAll("[\\u202a-\\u202e\\u2066-\\u2069]","").trim().replaceAll("[. ]+$","");int i=n.lastIndexOf('.');return (i>=0&&RISK.contains(n.substring(i+1).toLowerCase(Locale.ROOT)))||(mime!=null&&mime.trim().matches("(?i)application/(?:vnd\\.android\\.package-archive|x-msdownload|x-msi|x-dosexec|x-executable|x-sh|java-archive)(?:;.*)?"));}
}
