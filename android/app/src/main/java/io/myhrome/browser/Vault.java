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

    static String read(SharedPreferences prefs, String name, String fallback) {
        String stored = prefs.getString(name, null);
        if (stored == null) return fallback;
        if (!stored.startsWith(MARK)) return stored;
        try {
            byte[] all = Base64.decode(stored.substring(MARK.length()), Base64.NO_WRAP);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, all, 0, 12));
            return new String(cipher.doFinal(all, 12, all.length - 12), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return fallback;
        }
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
            return value;
        }
    }

    static void write(SharedPreferences prefs, String name, String value) {
        prefs.edit().putString(name, seal(value)).apply();
    }

    // encrypts whatever is still stored in the clear
    static void migrate(SharedPreferences prefs, String... names) {
        for (String n : names) {
            String v = prefs.getString(n, null);
            if (v != null && !v.startsWith(MARK)) write(prefs, n, v);
        }
    }

}
