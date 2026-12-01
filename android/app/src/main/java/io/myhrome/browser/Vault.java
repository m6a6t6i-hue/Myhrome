package io.myhrome.browser;

import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

// History, bookmarks, open tabs and downloads at rest: AES-GCM with a key that never leaves the Android Keystore.
// Values written before encryption existed are read as they are and encrypted on the next write.
final class Vault {
    private static final String ALIAS = "myhrome-data", MARK = "v1:";
    private static SecretKey key;
    private static final java.util.Set<String> unreadable=new java.util.HashSet<>();
    private static volatile boolean failed;
    static boolean hasFailure(){return failed;}
    private static void warn(){failed=true;android.util.Log.w("MyhromeVault","Encrypted storage operation failed; previous data retained");}
    private static boolean jsonValid(String name,String value){
        try{
            if("notes".equals(name))new org.json.JSONObject(value);
            else if(java.util.Arrays.asList("history","bookmarks","tabs","downloads","tabs-pinned","tabs-groups","tabs-preview-ids").contains(name))new org.json.JSONArray(value);
            return true;
        }catch(Exception e){return false;}
    }

    private static synchronized SecretKey key() throws Exception {
        if (key != null) return key;
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(ALIAS)) return key = ((KeyStore.SecretKeyEntry) ks.getEntry(ALIAS, null)).getSecretKey();
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return key = g.generateKey();
    }

    static synchronized String read(SharedPreferences prefs,String name,String fallback){
        if(unreadable.contains(name))return fallback;
        try{
            String stored=prefs.getString(name,null);
            if(stored==null)return fallback;
            String value=stored;
            if(stored.startsWith(MARK)){
                byte[] all=Base64.decode(stored.substring(MARK.length()),Base64.NO_WRAP);
                if(all.length<28)throw new IllegalArgumentException();
                Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,all,0,12));
                value=new String(cipher.doFinal(all,12,all.length-12),StandardCharsets.UTF_8);
            }
            if(!jsonValid(name,value))throw new IllegalArgumentException();
            return value;
        }catch(Exception e){unreadable.add(name);warn();return fallback;}
    }

    // Separate encrypted atomic preview files use the same Keystore key, never plaintext.
    static String openSealed(String stored)throws Exception{
        if(stored==null||!stored.startsWith(MARK))throw new IllegalArgumentException();
        byte[] all=Base64.decode(stored.substring(MARK.length()),Base64.NO_WRAP);
        if(all.length<28)throw new IllegalArgumentException();
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,all,0,12));
        return new String(cipher.doFinal(all,12,all.length-12),StandardCharsets.UTF_8);
    }

    static String seal(String value) {
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key());
            byte[] iv = cipher.getIV(), body = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
            byte[] all = new byte[iv.length + body.length];
            System.arraycopy(iv, 0, all, 0, iv.length);
            System.arraycopy(body, 0, all, iv.length, body.length);
            return MARK + Base64.encodeToString(all, Base64.NO_WRAP);
        } catch (Exception e) {
            warn();
            return "";
        }
    }

    static synchronized boolean canRead(String name){return !unreadable.contains(name);}
    static synchronized boolean writeDurable(SharedPreferences prefs,String name,String value){
        try{java.util.Map<String,String> staged=VaultWritePolicy.stage(java.util.Collections.singletonMap(name,value),n->!unreadable.contains(n)&&(!prefs.contains(n)||read(prefs,n,null)!=null),Vault::seal);
            if(staged==null){warn();return false;}String previous=prefs.getString(name,null);boolean ok=prefs.edit().putString(name,staged.get(name)).commit();if(!ok){SharedPreferences.Editor restore=prefs.edit();if(previous==null)restore.remove(name);else restore.putString(name,previous);restore.commit();warn();}return ok;
        }catch(Exception e){warn();return false;}
    }
    static boolean write(SharedPreferences prefs,String name,String value){
        return writeAll(prefs,java.util.Collections.singletonMap(name,value));
    }
    static synchronized boolean writeAll(SharedPreferences prefs,java.util.Map<String,String> values){
        try{
            java.util.Map<String,String> staged=VaultWritePolicy.stage(values,
                name->!unreadable.contains(name)&&(!prefs.contains(name)||read(prefs,name,null)!=null),Vault::seal);
            if(staged==null){warn();return false;}
            SharedPreferences.Editor editor=prefs.edit();
            for(java.util.Map.Entry<String,String> entry:staged.entrySet())editor.putString(entry.getKey(),entry.getValue());
            editor.apply();return true;
        }catch(Exception e){warn();return false;}
    }

    // encrypts whatever is still stored in the clear
    static void migrate(SharedPreferences prefs, String... names) {
        for (String n : names) {
            String v = prefs.getString(n, null);
            if (v != null && !v.startsWith(MARK)) write(prefs, n, v);
        }
    }

}
