package io.myhrome.browser;
final class DownloadOpenPolicy {
    // Only numeric MediaStore download item IDs; no file://, external providers, collections or query parameters.
    static boolean validUri(String uri){return uri!=null&&uri.matches("content://media/(external|external_primary)/downloads/[0-9]+");}
}
