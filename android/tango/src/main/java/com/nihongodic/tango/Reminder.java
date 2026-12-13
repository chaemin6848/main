package com.nihongodic.tango;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/**
 * 매일 복습 알림.
 * - 켜면 정한 시각(처음엔 저녁 8시)에 하루 한 번 알림을 띄운다. AlarmManager 의 '대략 맞춤' 반복이라 몇 분 늦을 수 있다(정확한 알람 권한이 필요 없다).
 * - 그날 앱을 이미 열었으면 띄우지 않는다.
 * - 오늘 복습할 단어가 있으면 '오늘 복습' 화면(?mode=review)으로 연다. 날짜별 개수는 페이지(tango.js)가 JDAndroid.setReviewDays 로 알려 준다.
 * - 복습할 단어가 없고 모르는 단어가 있으면(JDAndroid.setReviewCount) '모르는 단어 풀기' 화면으로 연다.
 */
final class Reminder {
    static final String PREFS = "reminder";
    static final String CHANNEL = "review";
    static final String ACTION_FIRE = "com.nihongodic.tango.REVIEW_REMINDER";
    static final String EXTRA_PATH = "path";
    private static final int NOTIFY_ID = 1;

    private Reminder() {}

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
    static boolean enabled(Context c) { return prefs(c).getBoolean("enabled", false); }
    static int hour(Context c) { return prefs(c).getInt("hour", 20); }
    static int minute(Context c) { return prefs(c).getInt("minute", 0); }

    static String today() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()); }

    /** 앱을 연 날을 적어 둔다 (그날은 알림을 띄우지 않는다) */
    static void markOpened(Context c) { prefs(c).edit().putString("openedDay", today()).apply(); }

    static void setReviewCount(Context c, int n) { prefs(c).edit().putInt("reviewCount", Math.max(0, n)).apply(); }

    /** 날짜별 복습할 단어 수 {"날짜 번호": 개수} (날짜 번호 = 1970-01-01부터 센 그 지역 날짜, 페이지 unitsteps.js 의 today 와 같다) */
    static void setReviewDays(Context c, String json) { prefs(c).edit().putString("reviewDays", json == null ? "{}" : json).apply(); }

    /** 오늘(그 지역 날짜)까지 복습할 단어 수 */
    static int reviewDue(Context c) {
        long now = System.currentTimeMillis();
        long day = Math.floorDiv(now + java.util.TimeZone.getDefault().getOffset(now), 86400000L);
        int n = 0;
        try {
            org.json.JSONObject o = new org.json.JSONObject(prefs(c).getString("reviewDays", "{}"));
            java.util.Iterator<String> keys = o.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                try { if (Long.parseLong(k) <= day) n += Math.max(0, o.optInt(k, 0)); } catch (NumberFormatException ignored) {}
            }
        } catch (org.json.JSONException ignored) {}
        return n;
    }

    static void enable(Context c, int hour, int minute) {
        prefs(c).edit().putBoolean("enabled", true).putInt("hour", hour).putInt("minute", minute).apply();
        schedule(c);
    }

    static void disable(Context c) {
        prefs(c).edit().putBoolean("enabled", false).apply();
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am != null) am.cancel(alarmIntent(c));
    }

    /** 켜져 있으면 다음 알림 시각부터 하루 간격으로 예약한다. 재부팅 등으로 예약이 지워졌을 때도 부른다 */
    static void schedule(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null) return;
        PendingIntent pi = alarmIntent(c);
        am.cancel(pi);
        if (!enabled(c)) return;
        Calendar at = Calendar.getInstance();
        at.set(Calendar.HOUR_OF_DAY, hour(c));
        at.set(Calendar.MINUTE, minute(c));
        at.set(Calendar.SECOND, 0);
        at.set(Calendar.MILLISECOND, 0);
        if (at.getTimeInMillis() <= System.currentTimeMillis()) at.add(Calendar.DAY_OF_YEAR, 1);
        am.setInexactRepeating(AlarmManager.RTC_WAKEUP, at.getTimeInMillis(), AlarmManager.INTERVAL_DAY, pi);
    }

    private static PendingIntent alarmIntent(Context c) {
        Intent i = new Intent(c, ReminderReceiver.class).setAction(ACTION_FIRE);
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static boolean canNotify(Context c) {
        if (Build.VERSION.SDK_INT >= 33
                && c.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        return nm != null && nm.areNotificationsEnabled();
    }

    /** 알람이 울렸을 때: 오늘 앱을 안 열었으면 알림을 띄운다 */
    static void fire(Context c) {
        if (!enabled(c) || today().equals(prefs(c).getString("openedDay", "")) || !canNotify(c)) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "매일 복습 알림", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("하루 한 번 단어 복습을 알려 드려요");
            nm.createNotificationChannel(ch);
        }
        int due = reviewDue(c), n = prefs(c).getInt("reviewCount", 0);
        String title, text, path;
        if (due > 0) {
            title = "오늘 복습할 단어 " + due + "개";
            text = "잊어버릴 때쯤 다시 보면 오래 기억에 남아요.";
            path = "/japanese/?mode=review";
        } else if (n > 0) {
            title = "모르는 단어 " + n + "개가 기다리고 있어요";
            text = "틀렸던 단어를 다시 풀어 보면 오래 기억에 남아요.";
            path = "/japanese/?mode=wrong";
        } else {
            title = "오늘의 단어 한 장";
            text = "하루 몇 문제만 풀어도 단어가 쌓여요.";
            path = "/japanese/";
        }
        Intent open = new Intent(c, MainActivity.class)
                .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP)
                .putExtra(EXTRA_PATH, path);
        PendingIntent tap = PendingIntent.getActivity(c, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_notify)
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(tap)
                .setAutoCancel(true);
        nm.notify(NOTIFY_ID, b.build());
    }
}
