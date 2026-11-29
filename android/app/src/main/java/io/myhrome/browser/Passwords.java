package io.myhrome.browser;

import android.content.Context;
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
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.HashSet;
import java.util.UUID;

// Saved logins, encrypted with an AES key that never leaves the Android Keystore.
final class Passwords {
    private static final String ALIAS = "myhrome-logins", PREF = "logins";

    private static SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(ALIAS)) return ((KeyStore.SecretKeyEntry) ks.getEntry(ALIAS, null)).getSecretKey();
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return g.generateKey();
    }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("myhrome", Context.MODE_PRIVATE); }

    static synchronized JSONArray load(Context c) {
        try{return loadStrict(c);}catch(Exception e){android.util.Log.e("MyhromePasswords","cannot read saved logins",e);return new JSONArray();}
    }
    private static JSONArray loadStrict(Context c)throws Exception{
        String stored = prefs(c).getString(PREF, null);
        if (stored == null) return new JSONArray();
            byte[] all = Base64.decode(stored, Base64.NO_WRAP);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, all, 0, 12));
            return new JSONArray(new String(cipher.doFinal(all, 12, all.length - 12), StandardCharsets.UTF_8));
    }

    static synchronized void save(Context c, JSONArray logins) {
        try {loadStrict(c);saveStrict(c,logins);}catch(Exception e){android.util.Log.e("MyhromePasswords","cannot save logins",e);}
    }
    private static void saveStrict(Context c,JSONArray logins)throws Exception{
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key());
            byte[] iv = cipher.getIV(), body = cipher.doFinal(logins.toString().getBytes(StandardCharsets.UTF_8));
            byte[] all = new byte[iv.length + body.length];
            System.arraycopy(iv, 0, all, 0, iv.length);
            System.arraycopy(body, 0, all, iv.length, body.length);
            if(!prefs(c).edit().putString(PREF, Base64.encodeToString(all, Base64.NO_WRAP)).commit())throw new java.io.IOException("Save failed");
    }
    static synchronized int[] importCSV(Context c,PasswordCSV.Result parsed)throws Exception{
        JSONArray all=loadStrict(c);HashSet<String> seen=new HashSet<>();int added=0,skipped=parsed.skipped;
        for(int i=0;i<all.length();i++){JSONObject o=all.optJSONObject(i);if(o!=null)seen.add(MainActivity.hostOf(o.optString("origin"))+"\0"+o.optString("username"));}
        for(PasswordCSV.Item x:parsed.items){String k=MainActivity.hostOf(x.origin)+"\0"+x.user;if(seen.contains(k)||all.length()>=PasswordCSV.LIMIT){skipped++;continue;}all.put(new JSONObject().put("guid",UUID.randomUUID().toString()).put("origin",x.origin).put("formActionOrigin",x.origin).put("username",x.user).put("password",x.password).put("changed",System.currentTimeMillis()).put("imported",true));seen.add(k);added++;}
        if(added>0)saveStrict(c,all);return new int[]{added,skipped};
    }
}
