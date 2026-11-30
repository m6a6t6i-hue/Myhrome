package io.myhrome.browser;
public final class BackupCryptoTest {
 static byte[] hex(String s){byte[] b=new byte[s.length()/2];for(int i=0;i<b.length;i++)b[i]=(byte)Integer.parseInt(s.substring(i*2,i*2+2),16);return b;}
 public static void main(String[] args)throws Exception{char[] p="Zażółć hasło 123".toCharArray();byte[] vector=hex("4d5948424b303031000102030405060708090a0b0c0d0e0f101112131415161718191a1b4cabb560a1ddaf1f8dcbe3d6b5a20955881771540d5c7d676daf60b3732ccf0a53");if(!BackupCrypto.decrypt(vector,p).equals("{\"hello\":\"world\"}"))throw new AssertionError("Vector");byte[] a=BackupCrypto.encrypt("hello",p);if(!BackupCrypto.decrypt(a,p).equals("hello")||java.util.Arrays.equals(a,BackupCrypto.encrypt("hello",p)))throw new AssertionError("Roundtrip");a[40]^=1;boolean failed=false;try{BackupCrypto.decrypt(a,p);}catch(Exception e){failed=true;}if(!failed)throw new AssertionError("Tampered data accepted");System.out.println("Backup crypto tests passed");}
}
