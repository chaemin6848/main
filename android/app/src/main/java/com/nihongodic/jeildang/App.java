package com.nihongodic.jeildang;

import android.app.Application;

/** 잡히지 않은 오류로 앱이 꺼질 때 내용을 남긴다(다음 실행 때 CrashLog.showIfAny 가 보여 준다) */
public class App extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        final Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((t, e) -> {
            CrashLog.save(this, "꺼짐 (" + t.getName() + ")", e);
            if (prev != null) prev.uncaughtException(t, e);
        });
    }
}
