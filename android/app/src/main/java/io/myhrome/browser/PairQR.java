package io.myhrome.browser;
import java.security.SecureRandom;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import java.util.regex.*;
import android.os.SystemClock;
final class PairQR {
 static final long TTL=120000;
 static final Pattern FORMAT=Pattern.compile("myhrome-pair-v1:([A-Za-z0-9_-]{1,100}):([a-f0-9]{32})");
 static class Invite {final String id,token;Invite(String i,String t){id=i;token=t;}}
 static final class Invitation {final String text,token;final long expires;Invitation(String text,String token,long expires){this.text=text;this.token=token;this.expires=expires;}}
 static Invite parse(String s){if(s==null||s.length()>170)return null;Matcher m=FORMAT.matcher(s);return m.matches()?new Invite(m.group(1),m.group(2)):null;}
 static Invitation create(String id){if(!Pairing.validId(id))throw new IllegalArgumentException();byte[] b=new byte[16];new SecureRandom().nextBytes(b);String token=Pairing.hex(b);return new Invitation("myhrome-pair-v1:"+id+":"+token,token,SystemClock.elapsedRealtime()+TTL);}
 static boolean valid(Invitation i,String token){return i!=null&&token!=null&&token.matches("[a-f0-9]{32}")&&SystemClock.elapsedRealtime()<i.expires&&MessageDigest.isEqual(i.token.getBytes(StandardCharsets.US_ASCII),token.getBytes(StandardCharsets.US_ASCII));}
}
