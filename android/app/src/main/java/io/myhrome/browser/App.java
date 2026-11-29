package io.myhrome.browser;

import android.app.Application;

public final class App extends Application {
    @Override public void onCreate(){super.onCreate();L.init(this);}
}
