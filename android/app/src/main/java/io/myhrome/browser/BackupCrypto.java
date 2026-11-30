package io.myhrome.browser;
import java.io.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import javax.crypto.*;
import javax.crypto.spec.*;

final class BackupCrypto {
 static final byte[] MAGIC="MYHBK001".getBytes(StandardCharsets.US_ASCII);
 static final int MAX=4*1024*1024,HEADER=36,MAX_FILE=MAX+HEADER+16;
 static void password(char[] p){if(p==null||p.length<12||p.length>128)throw new IllegalArgumentException();for(int i=0;i<p.length;i++){if(p[i]==0)throw new IllegalArgumentException();if(Character.isHighSurrogate(p[i])){if(++i>=p.length||!Character.isLowSurrogate(p[i]))throw new IllegalArgumentException();}else if(Character.isLowSurrogate(p[i]))throw new IllegalArgumentException();}}
 static byte[] key(char[] p,byte[] salt)throws Exception{password(p);PBEKeySpec spec=new PBEKeySpec(p,salt,600000,256);try{return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();}finally{spec.clearPassword();}}
 static byte[] crypt(int mode,byte[] header,byte[] data,char[] p)throws Exception{byte[] k=key(p,Arrays.copyOfRange(header,8,24));try{Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(mode,new SecretKeySpec(k,"AES"),new GCMParameterSpec(128,Arrays.copyOfRange(header,24,36)));c.updateAAD(header);return c.doFinal(data);}finally{Arrays.fill(k,(byte)0);}}
 static byte[] encrypt(String text,char[] p)throws Exception{byte[] plain=text.getBytes(StandardCharsets.UTF_8);if(plain.length>MAX)throw new IOException("Too large");byte[] h=new byte[HEADER];new SecureRandom().nextBytes(h);System.arraycopy(MAGIC,0,h,0,8);try{byte[] enc=crypt(Cipher.ENCRYPT_MODE,h,plain,p);ByteArrayOutputStream out=new ByteArrayOutputStream();out.write(h);out.write(enc);return out.toByteArray();}finally{Arrays.fill(plain,(byte)0);}}
 static String decrypt(byte[] data,char[] p)throws Exception{if(data.length<HEADER+16||data.length>MAX_FILE||!Arrays.equals(MAGIC,Arrays.copyOfRange(data,0,8)))throw new IOException("Invalid backup");byte[] plain=crypt(Cipher.DECRYPT_MODE,Arrays.copyOfRange(data,0,HEADER),Arrays.copyOfRange(data,HEADER,data.length),p);try{return new String(plain,StandardCharsets.UTF_8);}finally{Arrays.fill(plain,(byte)0);}}
 static byte[] read(InputStream input)throws Exception{if(input==null)throw new IOException();try(InputStream in=input;ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1){if(out.size()+n>MAX_FILE)throw new IOException("Too large");out.write(b,0,n);}return out.toByteArray();}}
}
