package io.myhrome.browser;
final class DownloadOpenPolicy {
    static final String APK="application/vnd.android.package-archive";
    static boolean isApk(String name,String mime){
        if(name!=null&&name.toLowerCase(java.util.Locale.ROOT).endsWith(".apk"))return true;
        return mime!=null&&APK.equalsIgnoreCase(mime.split(";",2)[0].trim());
    }
    static String normalizeMime(String name,String mime){return isApk(name,mime)?APK:mime;}
    // Only numeric MediaStore download item IDs; no file://, external providers, collections or query parameters.
    static boolean validUri(String uri){return uri!=null&&uri.matches("content://media/(external|external_primary)/downloads/[0-9]+");}
}
