package com.nihongodic.tango;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;

import com.google.firebase.analytics.FirebaseAnalytics;

import org.json.JSONObject;

import java.util.EnumMap;
import java.util.Iterator;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Firebase Analytics (12월 18일). 어느 화면을 얼마나 보는지, 단원·테스트를 시작하고 마치는지 Firebase 콘솔에서 보려고 쓴다.
 * - Firebase 설정값은 build.gradle(FIREBASE_*). 비어 있으면 BuildConfig.ANALYTICS_ON 이 거짓이라 아무것도 보내지 않는다.
 * - 화면 보기(screen_view): 페이지 주소가 바뀔 때 MainActivity 가 screen(url) 을 부른다. 화면 이름은 경로 + tab·mode·level 만 쓴다.
 * - 학습 이벤트: 페이지(tango.js)가 JDAndroid.logEvent 로 study_start·study_done 을 보낸다. 이름과 값은 여기서 한 번 더 거른다.
 * - 동의: 동의가 필요한 지역(유럽 등, IABTCF_gdprApplies=1)에서는 광고 동의 창(UMP)에서 고른 목적대로 consent mode 를 맞춘다.
 *   그 밖의 지역은 기본값(허용). 설정의 '사용 통계 보내기'를 끄면 수집을 멈춘다(이 기기에 저장).
 * - 계정 식별값·단어·입력한 글은 보내지 않는다.
 */
class Analytics {
    private static final String PREF_OFF = "analytics_off";
    private static final Pattern NAME = Pattern.compile("[a-z][a-z0-9_]{0,39}");

    private final Context ctx;
    private final FirebaseAnalytics fa;
    private String lastScreen = "";

    Analytics(Context c) {
        ctx = c.getApplicationContext();
        fa = BuildConfig.ANALYTICS_ON ? FirebaseAnalytics.getInstance(ctx) : null;
        if (fa != null) fa.setAnalyticsCollectionEnabled(enabled());
    }

    boolean available() { return fa != null; }

    /** 설정에서 켬(기본)·끔 */
    boolean enabled() { return !prefs().getBoolean(PREF_OFF, false); }

    void setEnabled(boolean on) {
        prefs().edit().putBoolean(PREF_OFF, !on).apply();
        if (fa != null) {
            fa.setAnalyticsCollectionEnabled(on);
            if (!on) fa.resetAnalyticsData();   // 끄면 이 기기의 앱 인스턴스 ID 와 아직 안 보낸 기록을 지운다
        }
    }

    private SharedPreferences prefs() { return ctx.getSharedPreferences("analytics", Context.MODE_PRIVATE); }

    /** 광고 동의(UMP)를 받은 뒤 부른다. 동의가 필요한 지역이면 TCF 목적 동의를 consent mode 로 옮긴다 */
    void applyConsent() {
        if (fa == null) return;
        // UMP 는 TCF 값을 앱 기본 저장소(패키지이름_preferences)에 쓴다
        SharedPreferences tcf = ctx.getSharedPreferences(ctx.getPackageName() + "_preferences", Context.MODE_PRIVATE);
        Object applies = tcf.getAll().get("IABTCF_gdprApplies");
        boolean gdpr = applies != null && "1".equals(String.valueOf(applies));
        FirebaseAnalytics.ConsentStatus G = FirebaseAnalytics.ConsentStatus.GRANTED, D = FirebaseAnalytics.ConsentStatus.DENIED;
        Map<FirebaseAnalytics.ConsentType, FirebaseAnalytics.ConsentStatus> m = new EnumMap<>(FirebaseAnalytics.ConsentType.class);
        if (!gdpr) {
            m.put(FirebaseAnalytics.ConsentType.ANALYTICS_STORAGE, G);
            m.put(FirebaseAnalytics.ConsentType.AD_STORAGE, G);
            m.put(FirebaseAnalytics.ConsentType.AD_USER_DATA, G);
            m.put(FirebaseAnalytics.ConsentType.AD_PERSONALIZATION, G);
        } else {
            String p = tcf.getString("IABTCF_PurposeConsents", "");
            boolean p1 = on(p, 1), p3 = on(p, 3), p4 = on(p, 4), p7 = on(p, 7);
            m.put(FirebaseAnalytics.ConsentType.ANALYTICS_STORAGE, p1 ? G : D);
            m.put(FirebaseAnalytics.ConsentType.AD_STORAGE, p1 ? G : D);
            m.put(FirebaseAnalytics.ConsentType.AD_USER_DATA, p1 && p7 ? G : D);
            m.put(FirebaseAnalytics.ConsentType.AD_PERSONALIZATION, p3 && p4 ? G : D);
        }
        fa.setConsent(m);
    }

    private static boolean on(String s, int purpose) { return s != null && s.length() >= purpose && s.charAt(purpose - 1) == '1'; }

    /** 페이지 주소 → 화면 이름. 같은 화면이 연달아 오면 한 번만 */
    void screen(String url) {
        if (fa == null || url == null) return;
        Uri u = Uri.parse(url);
        String path = u.getPath() == null ? "/" : u.getPath();
        if (path.endsWith("index.html")) path = path.substring(0, path.length() - "index.html".length());
        StringBuilder name = new StringBuilder(path);
        for (String k : new String[]{"tab", "mode", "level"}) {
            String v = u.getQueryParameter(k);
            if (v != null && v.matches("[A-Za-z0-9_-]{1,20}")) name.append(name.indexOf("?") < 0 ? '?' : '&').append(k).append('=').append(v);
        }
        String n = name.length() > 100 ? name.substring(0, 100) : name.toString();
        if (n.equals(lastScreen)) return;
        lastScreen = n;
        Bundle b = new Bundle();
        b.putString(FirebaseAnalytics.Param.SCREEN_NAME, n);
        b.putString(FirebaseAnalytics.Param.SCREEN_CLASS, "WebView");
        fa.logEvent(FirebaseAnalytics.Event.SCREEN_VIEW, b);
    }

    /** 페이지가 보내는 이벤트. 이름·키는 소문자·숫자·밑줄, 값은 글자(100자까지)·숫자·참거짓만, 10개까지 */
    void event(String name, String json) {
        if (fa == null || name == null || !NAME.matcher(name).matches() || name.startsWith("firebase_") || name.startsWith("google_")) return;
        Bundle b = new Bundle();
        try {
            JSONObject o = new JSONObject(json == null || json.isEmpty() ? "{}" : json);
            int n = 0;
            for (Iterator<String> it = o.keys(); it.hasNext() && n < 10; ) {
                String k = it.next();
                if (!NAME.matcher(k).matches()) continue;
                Object v = o.get(k);
                if (v instanceof Boolean) b.putLong(k, (Boolean) v ? 1 : 0);
                else if (v instanceof Integer || v instanceof Long) b.putLong(k, ((Number) v).longValue());
                else if (v instanceof Number) b.putDouble(k, ((Number) v).doubleValue());
                else if (v instanceof String) { String s = (String) v; b.putString(k, s.length() > 100 ? s.substring(0, 100) : s); }
                else continue;
                n++;
            }
        } catch (Exception ignored) {}
        fa.logEvent(name, b);
    }
}
