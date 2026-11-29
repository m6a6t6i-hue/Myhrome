package io.myhrome.browser;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.*;

// Keeps page audio/video alive with the screen off and shows the controls on the lock screen and in the shade.
// MainActivity reports play / pause / stop from GeckoView's media session; buttons come back through Controls.
public class MediaService extends Service {
    public interface Controls { void play(); void pause(); void stop(); }
    static Controls controls;
    static final String CHANNEL = "myhrome-media";
    static final int ID = 7310;
    MediaSession session;
    boolean foreground;

    static void report(Context c, String title, String site, boolean playing) {
        Intent i = new Intent(c, MediaService.class).setAction("state").putExtra("title", title).putExtra("site", site).putExtra("playing", playing);
        try {
            if (playing) c.startForegroundService(i); else c.startService(i);
        } catch (Exception ignored) { }
    }
    static void end(Context c) {
        try { c.startService(new Intent(c, MediaService.class).setAction("end")); } catch (Exception ignored) { }
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public void onCreate() {
        super.onCreate();
        getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel(CHANNEL, L.t("Odtwarzanie w Myhrome"), NotificationManager.IMPORTANCE_LOW));
        session = new MediaSession(this, "Myhrome");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { if (controls != null) controls.play(); }
            @Override public void onPause() { if (controls != null) controls.pause(); }
            @Override public void onStop() { if (controls != null) controls.stop(); }
        });
        session.setActive(true);
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if ("toggle".equals(action)) {
            if (controls != null) { if (session.getController().getPlaybackState() != null && session.getController().getPlaybackState().getState() == PlaybackState.STATE_PLAYING) controls.pause(); else controls.play(); }
            return START_NOT_STICKY;
        }
        if ("end".equals(action) || "stop".equals(action) || intent == null) {
            if ("stop".equals(action) && controls != null) controls.stop();
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }
        String title = intent.getStringExtra("title"), site = intent.getStringExtra("site");
        boolean playing = intent.getBooleanExtra("playing", false);
        session.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, title == null || title.isEmpty() ? L.t("Odtwarzanie") : title).putString(MediaMetadata.METADATA_KEY_ARTIST, site == null ? "" : site).build());
        session.setPlaybackState(new PlaybackState.Builder().setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP)
                .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1).build());
        Notification n = notification(title, site, playing);
        try {
            if (playing) {
                if (Build.VERSION.SDK_INT >= 29) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK); else startForeground(ID, n);
                foreground = true;
            } else {
                if (foreground) stopForeground(STOP_FOREGROUND_DETACH);
                foreground = false;
                getSystemService(NotificationManager.class).notify(ID, n);
            }
        } catch (Exception e) {
            // background start refused by the system: keep the notification at least
            getSystemService(NotificationManager.class).notify(ID, n);
        }
        return START_NOT_STICKY;
    }

    Notification notification(String title, String site, boolean playing) {
        PendingIntent open = PendingIntent.getActivity(this, 1, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent toggle = PendingIntent.getService(this, 2, new Intent(this, MediaService.class).setAction("toggle"), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent stop = PendingIntent.getService(this, 3, new Intent(this, MediaService.class).setAction("stop"), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(title == null || title.isEmpty() ? L.t("Odtwarzanie") : title)
                .setContentText(site == null ? "" : site)
                .setContentIntent(open)
                .setDeleteIntent(stop)
                .setOngoing(playing)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .addAction(new Notification.Action.Builder(android.graphics.drawable.Icon.createWithResource(this, playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play), playing ? L.t("Pauza") : L.t("Odtwórz"), toggle).build())
                .addAction(new Notification.Action.Builder(android.graphics.drawable.Icon.createWithResource(this, android.R.drawable.ic_menu_close_clear_cancel), L.t("Zatrzymaj"), stop).build())
                .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1))
                .build();
    }

    @Override public void onDestroy() {
        session.setActive(false);
        session.release();
        super.onDestroy();
    }
}
