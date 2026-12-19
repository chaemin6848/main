package com.nihongodic.tango;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.TimePickerDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.speech.tts.TextToSpeech;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.Toast;

import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.webkit.WebViewAssetLoader;

import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.MobileAds;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * 단어 한 장 앱 화면 하나. 제1당 앱(app/ 의 MainActivity)과 같은 구조에 앱 전용 기능 두 가지를 더했다.
 * - 페이지 파일은 앱 안 assets/site/ 에 있고, https://appassets.androidplatform.net/ 주소로 WebView 에 띄운다
 *   (사이트와 같은 경로: /japanese/(퀴즈), /wordbook/(단어장), /shared/nav.js …). 그 밖의 주소(과외 신청 등)는 휴대폰 브라우저로 연다.
 * - HTML 을 내줄 때 </body> 앞에 /app/tango.js 를 끼워 넣는다(앱 전용 스크립트, 사이트 파일은 그대로).
 * - 페이지에는 window.JDAndroid 를 연다(제1당 앱과 같은 이름: nav.js·account.js 가 이걸 보고 앱 모드로 돈다):
 *   showBanner(보일지), hasGoogle(), googleSignIn(), version(),
 *   speak(일본어 글자) → 안드로이드 TTS 로 읽어 준다, setReviewCount(모르는 단어 수), setReviewDays(날짜별 복습할 단어 수 JSON), reminderSettings() → 복습 알림 설정 창, studied() → 첫 공부를 마침(복습 알림을 한 번 묻는다)
 * - 광고(12월 18일부터): 하단 배너에 더해 전면·보상형·네이티브(Ads.java). 페이지에는 interstitial(), rewardedReady(), showRewarded(종류),
 *   showNative(보일지)(단어장 탭에서 배너 자리에 네이티브 카드) 를 연다. 웹 멤버십(계정의 플러스)은 setWebPlus(끝나는 시각 ms) 로 받아 광고를 끈다.
 *   plusToken() 은 Play 플러스 구독 토큰(로그인하면 페이지가 서버로 보내 웹에서도 플러스가 되게).
 * - 광고: AdMob 하단 배너. 페이지에 들어 있는 AdSense 스크립트는 앱에서 막는다(WebView 안 AdSense 는 정책상 안 된다).
 * - 광고 없애기: Play 결제로 한 번 사면 배너·광고 동의 창을 띄우지 않는다(Billing.java).
 *   페이지에는 adFree(), adFreePrice(), adFreePending(), buyAdFree(uid), restoreAdFree() 를 연다. 상태가 바뀌면 window.__tgAdFree() 를 부른다
 * - 플러스 구독(Billing.PLUS, 월·연): 광고 없음 + 학습 통계·단어 내보내기·복습 설정, 그리고 오늘 복습 하루 20개 초과·N3~N1 단원 학습.
 *   페이지에는 plus(), plusPending(), plusPrices()(JSON), buyPlus(uid, plan), manageSubscription(), adFreeBought(), saveFile(이름, 형식, 글) 를 연다.
 *   adFree() 는 광고 없애기를 샀거나 플러스 구독 중이면 참. 구독 상태가 바뀔 때도 window.__tgAdFree() 를 부른다
 */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String HOME = "https://" + HOST + "/japanese/";
    /** HTML 마다 끼워 넣는 앱 전용 스크립트 (src/main/assets/site/app/tango.js) */
    static final String INJECT = "<script src=\"/app/tango.js\"></script>";
    static final String SITE = "https://nihongodic.com";

    private WebView web;
    private FrameLayout adBox;
    private AdView adView;
    private FrameLayout nativeBox;
    private Ads ads;
    private Analytics analytics;   // Firebase 사용 통계 (Analytics.java)
    private boolean wantNative = false;
    private ConsentInformation consent;
    private final AtomicBoolean adsReady = new AtomicBoolean(false);
    private boolean wantBanner = true;
    private Billing billing;
    private TextToSpeech tts;
    private boolean ttsInit = false, ttsReady = false;
    private String ttsPending = null;
    private boolean ttsWarned = false;

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int bg = getColor(R.color.bg);   // 밝은/다크 모드에 따라 values·values-night
        root.setBackgroundColor(bg);
        web = new WebView(this);
        root.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        nativeBox = new FrameLayout(this);
        nativeBox.setBackgroundColor(bg);
        nativeBox.setVisibility(View.GONE);
        root.addView(nativeBox, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        adBox = new FrameLayout(this);
        adBox.setBackgroundColor(bg);
        adBox.setVisibility(View.GONE);
        root.addView(adBox, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        // 안드로이드 15부터 화면이 상태바 밑까지 그려지므로 그만큼 띄운다
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int t, b, l, r;
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime());
                t = i.top; b = i.bottom; l = i.left; r = i.right;
            } else {
                t = insets.getSystemWindowInsetTop(); b = insets.getSystemWindowInsetBottom();
                l = insets.getSystemWindowInsetLeft(); r = insets.getSystemWindowInsetRight();
            }
            v.setPadding(l, t, r, b);
            return insets;
        });
        setContentView(root);

        analytics = new Analytics(this);
        analytics.applyConsent();   // 지난번에 고른 광고 동의가 있으면 그대로

        billing = new Billing(this, new Billing.Listener() {
            @Override public void onAdFreeChanged(boolean on) { runOnUiThread(() -> applyAdFree(on)); }
            @Override public void onMessage(String text) { runOnUiThread(() -> Toast.makeText(MainActivity.this, text, Toast.LENGTH_LONG).show()); }
        });

        ads = new Ads(this, new Ads.Host() {
            @Override public boolean adFree() { return MainActivity.this.adFree(); }
            @Override public boolean canRequest() { return adsReady.get() && consent != null && consent.canRequestAds(); }
            @Override public void js(String code) { runOnUiThread(() -> web.evaluateJavascript(code, null)); }
            @Override public void nativeChanged() { runOnUiThread(MainActivity.this::paintBanner); }
        });

        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/", path -> {
                    String p = resolve(path);
                    if (p == null) return null;
                    try {
                        InputStream in = getAssets().open("site/" + p);
                        if (p.endsWith(".html")) in = inject(in);
                        return new WebResourceResponse(mime(p), "utf-8", in);
                    } catch (IOException e) {
                        return null;
                    }
                })
                .build();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setTextZoom(100);
        web.setBackgroundColor(bg);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                String h = req.getUrl().getHost();
                // 페이지 안의 AdSense(사이트용 광고)는 앱에서 불러오지 않는다. 앱 광고는 아래 AdMob 배너
                if (h != null && (h.endsWith("googlesyndication.com") || h.endsWith("doubleclick.net") || h.endsWith("googletagservices.com")))
                    return new WebResourceResponse("text/javascript", "utf-8", new ByteArrayInputStream(new byte[0]));
                return loader.shouldInterceptRequest(req.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (HOST.equals(u.getHost()) && resolve(u.getPath() == null ? "/" : u.getPath().substring(1)) != null) return false;
                // 앱 안에 없는 사이트 주소(마이페이지 등)와 바깥 주소는 브라우저로
                Uri out = HOST.equals(u.getHost()) ? Uri.parse(SITE + u.getPath() + (u.getQuery() == null ? "" : "?" + u.getQuery())) : u;
                try { startActivity(new Intent(Intent.ACTION_VIEW, out)); } catch (Exception ignored) {}
                return true;
            }

            @Override
            public void doUpdateVisitedHistory(WebView v, String url, boolean reload) { syncBack(); analytics.screen(url); }

            @Override
            public void onPageFinished(WebView v, String url) { syncBack(); refreshPrivacy(); }
        });
        web.addJavascriptInterface(new Bridge(), "JDAndroid");
        if (saved != null) web.restoreState(saved);
        else web.loadUrl(pathUrl(getIntent()));
        syncBack();

        if (!billing.adFree()) startAds();   // 광고를 없앤 사람에게는 광고 동의 창도 띄우지 않는다
        startTts();
        Reminder.schedule(this);   // 켜져 있으면 예약이 살아 있게 (알림을 받을지는 첫 공부를 마친 뒤 묻는다: Bridge.studied)
    }

    /** 알림을 눌러 열었으면 그 화면(예: /japanese/?mode=wrong), 아니면 첫 화면 */
    private String pathUrl(Intent i) {
        String p = i == null ? null : i.getStringExtra(Reminder.EXTRA_PATH);
        if (p == null || !p.startsWith("/") || p.startsWith("//")) return HOME;
        return "https://" + HOST + p;
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        if (i.hasExtra(Reminder.EXTRA_PATH)) web.loadUrl(pathUrl(i));
    }

    /** HTML 끝(</body> 앞)에 앱 전용 스크립트를 넣는다 */
    private static InputStream inject(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        for (int n; (n = in.read(b)) > 0; ) buf.write(b, 0, n);
        in.close();
        String html = buf.toString("UTF-8");
        int at = html.lastIndexOf("</body>");
        html = at < 0 ? html + INJECT : html.substring(0, at) + INJECT + html.substring(at);
        return new ByteArrayInputStream(html.getBytes(StandardCharsets.UTF_8));
    }

    /** 경로("japanese/", "privacy") → assets/site 안 파일 이름. 없으면 null */
    private String resolve(String path) {
        String p = path == null ? "" : path;
        if (p.startsWith("/")) p = p.substring(1);
        String[] tries = p.isEmpty() || p.endsWith("/") ? new String[]{p + "index.html"} : new String[]{p, p + ".html", p + "/index.html"};
        for (String t : tries) {
            try { getAssets().open("site/" + t).close(); return t; } catch (IOException ignored) {}
        }
        return null;
    }

    private static String mime(String p) {
        String e = p.substring(p.lastIndexOf('.') + 1).toLowerCase();
        switch (e) {
            case "html": return "text/html";
            case "js": case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "webp": return "image/webp";
            case "svg": return "image/svg+xml";
            case "mp3": return "audio/mpeg";
            case "txt": return "text/plain";
            default: return "application/octet-stream";
        }
    }

    // ── 광고 ──────────────────────────────────────────────
    private void startAds() {
        consent = UserMessagingPlatform.getConsentInformation(this);
        consent.requestConsentInfoUpdate(this, new ConsentRequestParameters.Builder().build(),
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(this, err -> { analytics.applyConsent(); initAds(); refreshPrivacy(); }),
                err -> initAds());
        if (consent.canRequestAds()) initAds();
    }

    private boolean adFree() { return billing != null && billing.adFree(); }

    private void initAds() {
        if (adFree() || !consent.canRequestAds() || adsReady.getAndSet(true)) return;
        Executors.newSingleThreadExecutor().execute(() -> {
            MobileAds.initialize(this, st -> {});
            runOnUiThread(() -> { paintBanner(); ads.preload(); });
        });
    }

    private void paintBanner() {
        boolean free = adsReady.get() && !adFree();
        // 단어장 탭(wantNative)이면 배너 자리에 네이티브 카드. 아직 못 받았으면 배너를 그대로 둔다. 키보드가 떠 있으면(wantBanner=false) 둘 다 숨김
        View nv = free && wantBanner && wantNative && ads != null ? ads.nativeView() : null;
        if (nv != null && nv.getParent() != nativeBox) {
            if (nv.getParent() != null) ((ViewGroup) nv.getParent()).removeView(nv);
            nativeBox.removeAllViews();
            nativeBox.addView(nv);
        }
        if (nv == null) nativeBox.removeAllViews();
        nativeBox.setVisibility(nv != null ? View.VISIBLE : View.GONE);
        boolean show = wantBanner && free && nv == null;
        if (show && adView == null) {
            adView = new AdView(this);
            adView.setAdUnitId(BuildConfig.ADMOB_BANNER_ID);
            DisplayMetrics m = getResources().getDisplayMetrics();
            int wDp = (int) (m.widthPixels / m.density);
            adView.setAdSize(AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(this, wDp));
            adBox.addView(adView, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER_HORIZONTAL));
            adView.loadAd(new AdRequest.Builder().build());
        }
        adBox.setVisibility(show ? View.VISIBLE : View.GONE);
        if (adView != null) { if (show) adView.resume(); else adView.pause(); }
    }

    /** 광고 없애기를 샀거나(on) 환불·취소돼 기록이 사라졌을 때(off) */
    private void applyAdFree(boolean on) {
        if (on) {
            if (adView != null) { adBox.removeAllViews(); adView.destroy(); adView = null; }
            adBox.setVisibility(View.GONE);
            if (ads != null) ads.clear();
            nativeBox.removeAllViews();
            nativeBox.setVisibility(View.GONE);
        } else if (consent == null) startAds();
        else { initAds(); paintBanner(); if (ads != null) ads.preload(); }
        web.evaluateJavascript("window.__tgAdFree&&window.__tgAdFree()", null);
        refreshPrivacy();
    }

    // ── 일본어 읽어주기 ─────────────────────────────────────
    private void startTts() {
        tts = new TextToSpeech(this, st -> {
            ttsInit = true;
            if (st != TextToSpeech.SUCCESS) return;
            int r = tts.setLanguage(Locale.JAPANESE);
            ttsReady = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED;
            tts.setSpeechRate(0.9f);
            if (ttsReady && ttsPending != null) { speak(ttsPending); ttsPending = null; }
        });
    }

    private void speak(String text) {
        if (text == null || text.trim().isEmpty()) return;
        if (tts == null) { startTts(); ttsPending = text; return; }
        if (!ttsInit) { ttsPending = text; return; }   // 엔진 준비 중. 준비되면 읽는다
        if (!ttsReady) {
            // 일본어 음성이 없다. 한 번만 설치 안내
            if (tts.isLanguageAvailable(Locale.JAPANESE) < TextToSpeech.LANG_AVAILABLE && !ttsWarned) {
                ttsWarned = true;
                Toast.makeText(this, "휴대폰에 일본어 음성이 없어요. 설치 화면을 열게요.", Toast.LENGTH_LONG).show();
                try { startActivity(new Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA)); } catch (Exception ignored) {}
            }
            return;
        }
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "say");
    }

    // ── 매일 복습 알림 ─────────────────────────────────────
    private static final int REQ_NOTIFY = 7;
    private Runnable afterPermission;

    /** 첫 공부(외우기 카드 한 바퀴나 테스트 한 번)를 마쳤을 때 한 번만 물어본다 (12월 16일 전에는 앱을 두 번째로 열 때 물었다) */
    private void maybeAskReminder() {
        if (isFinishing()) return;
        SharedPreferences p = Reminder.prefs(this);
        if (p.getBoolean("asked", false) || Reminder.enabled(this)) return;
        p.edit().putBoolean("asked", true).apply();
        new AlertDialog.Builder(this)
                .setTitle("매일 복습 알림")
                .setMessage("첫 공부를 마쳤어요! 매일 저녁 8시에 그날 복습할 단어를 알려 드릴까요?\n그날 앱을 이미 열었으면 알리지 않아요. 시간은 ⚙ 설정의 '앱' 칸에서 바꿀 수 있어요.")
                .setPositiveButton("받을래요", (d, w) -> turnOn(20, 0))
                .setNegativeButton("괜찮아요", null)
                .show();
    }

    private void turnOn(int h, int m) {
        withNotifyPermission(() -> {
            Reminder.enable(this, h, m);
            refreshBell();
            Toast.makeText(this, String.format(Locale.KOREA, "매일 %s에 알려 드릴게요", clock(h, m)), Toast.LENGTH_SHORT).show();
        });
    }

    private static String clock(int h, int m) {
        return String.format(Locale.KOREA, "%s %d시%s", h < 12 ? "오전" : "오후", h % 12 == 0 ? 12 : h % 12, m == 0 ? "" : " " + m + "분");
    }

    private void withNotifyPermission(Runnable then) {
        if (android.os.Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            afterPermission = then;
            requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFY);
        } else {
            then.run();
            if (!Reminder.canNotify(this)) Toast.makeText(this, "휴대폰 설정에서 이 앱의 알림을 켜 주세요.", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code != REQ_NOTIFY) return;
        Runnable r = afterPermission;
        afterPermission = null;
        if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) { if (r != null) r.run(); }
        else Toast.makeText(this, "알림이 꺼져 있어요. 휴대폰 설정에서 이 앱의 알림을 허용하면 받을 수 있어요.", Toast.LENGTH_LONG).show();
    }

    /** 🔔 버튼: 켜기/끄기·시간 바꾸기 */
    private void reminderSettings() {
        int h = Reminder.hour(this), m = Reminder.minute(this);
        AlertDialog.Builder b = new AlertDialog.Builder(this).setTitle("매일 복습 알림");
        if (Reminder.enabled(this)) {
            b.setMessage("매일 " + clock(h, m) + "에 알려 드려요. 그날 앱을 이미 열었으면 알리지 않아요.")
                    .setPositiveButton("시간 바꾸기", (d, w) -> pickTime(h, m))
                    .setNegativeButton("끄기", (d, w) -> {
                        Reminder.disable(this);
                        refreshBell();
                        Toast.makeText(this, "복습 알림을 껐어요", Toast.LENGTH_SHORT).show();
                    })
                    .setNeutralButton("닫기", null);
        } else {
            b.setMessage("하루 한 번, 모르는 단어 복습을 알려 드려요. 그날 앱을 이미 열었으면 알리지 않아요.")
                    .setPositiveButton("켜기", (d, w) -> pickTime(h, m))
                    .setNegativeButton("닫기", null);
        }
        b.show();
    }

    /** 페이지의 🔔 버튼 켜짐/꺼짐 표시를 다시 그린다 (tango.js 의 window.__tgBell) */
    private void refreshBell() { web.evaluateJavascript("window.__tgBell&&window.__tgBell()", null); }

    private void pickTime(int h, int m) {
        new TimePickerDialog(this, (v, hh, mm) -> turnOn(hh, mm), h, m, false).show();
    }

    // ── Google 로그인 ─────────────────────────────────────
    private void googleSignIn() {
        GetSignInWithGoogleOption opt = new GetSignInWithGoogleOption.Builder(BuildConfig.GOOGLE_WEB_CLIENT_ID).build();
        GetCredentialRequest req = new GetCredentialRequest.Builder().addCredentialOption(opt).build();
        CredentialManager.create(this).getCredentialAsync(this, req, new CancellationSignal(), r -> runOnUiThread(r),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(GetCredentialResponse r) {
                        try {
                            if (r.getCredential() instanceof CustomCredential
                                    && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(r.getCredential().getType())) {
                                String token = GoogleIdTokenCredential.createFrom(r.getCredential().getData()).getIdToken();
                                answerGoogle(token, null);
                                return;
                            }
                        } catch (Exception e) { answerGoogle(null, e.toString()); return; }
                        answerGoogle(null, "unsupported");
                    }

                    @Override
                    public void onError(GetCredentialException e) { answerGoogle(null, e.getType() + ": " + e.getMessage()); }
                });
    }

    private void answerGoogle(String token, String err) {
        String js = "window.__jdGoogle&&window.__jdGoogle(" + JSONObject.quote(token == null ? "" : token) + "," + JSONObject.quote(err == null ? "" : err) + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
    }

    /** 페이지에서 부르는 앱 기능 (window.JDAndroid) */
    class Bridge {
        @JavascriptInterface public void showBanner(boolean on) { runOnUiThread(() -> { wantBanner = on; paintBanner(); }); }
        @JavascriptInterface public boolean hasGoogle() { return !BuildConfig.GOOGLE_WEB_CLIENT_ID.isEmpty(); }
        @JavascriptInterface public void googleSignIn() { if (hasGoogle()) runOnUiThread(MainActivity.this::googleSignIn); else answerGoogle(null, "no-client-id"); }
        @JavascriptInterface public String version() { return BuildConfig.VERSION_NAME; }
        @JavascriptInterface public void speak(String text) { runOnUiThread(() -> MainActivity.this.speak(text)); }
        @JavascriptInterface public void setReviewCount(int n) { Reminder.setReviewCount(MainActivity.this, n); }
        @JavascriptInterface public void setReviewDays(String json) { Reminder.setReviewDays(MainActivity.this, json); }
        @JavascriptInterface public void studied() { runOnUiThread(MainActivity.this::maybeAskReminder); }
        @JavascriptInterface public void reminderSettings() { runOnUiThread(MainActivity.this::reminderSettings); }
        @JavascriptInterface public boolean reminderOn() { return Reminder.enabled(MainActivity.this); }
        @JavascriptInterface public boolean privacyOptionsRequired() { return privacyRequired(); }
        // 사용 통계 (Analytics.java). analyticsAvailable 이 거짓이면(설정값 없는 빌드) 설정 줄을 숨긴다
        @JavascriptInterface public boolean analyticsAvailable() { return analytics != null && analytics.available(); }
        @JavascriptInterface public boolean analyticsOn() { return analytics != null && analytics.enabled(); }
        @JavascriptInterface public void setAnalytics(boolean on) { if (analytics != null) analytics.setEnabled(on); }
        @JavascriptInterface public void logEvent(String name, String json) { if (analytics != null) analytics.event(name, json); }
        @JavascriptInterface public void privacyOptions() { runOnUiThread(MainActivity.this::showPrivacyOptions); }
        @JavascriptInterface public boolean adFree() { return MainActivity.this.adFree(); }
        @JavascriptInterface public String adFreePrice() { return billing == null ? "" : billing.price(); }
        @JavascriptInterface public boolean adFreePending() { return billing != null && billing.pending(); }
        @JavascriptInterface public void buyAdFree(String uid) { runOnUiThread(() -> { if (billing != null) billing.buy(MainActivity.this, uid); }); }
        @JavascriptInterface public void restoreAdFree() { runOnUiThread(() -> { if (billing != null) billing.restore(); }); }
        @JavascriptInterface public boolean adFreeBought() { return billing != null && billing.boughtAdFree(); }
        @JavascriptInterface public boolean plus() { return billing != null && billing.plus(); }
        @JavascriptInterface public String plusToken() { return billing == null ? "" : billing.plusToken(); }
        /** 로그인한 계정의 플러스(웹 멤버십 등)가 끝나는 시각(ms, 글자). 0 이면 없음 */
        @JavascriptInterface public void setWebPlus(String until) {
            long t; try { t = Long.parseLong(until); } catch (Exception e) { t = 0; }
            final long u = t;
            runOnUiThread(() -> { if (billing != null) billing.setWebPlus(u); });
        }
        @JavascriptInterface public boolean interstitial() {
            if (adFree()) return false;
            runOnUiThread(() -> ads.interstitial());
            return true;
        }
        @JavascriptInterface public boolean rewardedReady() { return !adFree() && ads != null && ads.rewardedReady(); }
        @JavascriptInterface public void showRewarded(String kind) { runOnUiThread(() -> ads.rewarded(kind)); }
        @JavascriptInterface public void showNative(boolean on) { runOnUiThread(() -> { wantNative = on; paintBanner(); }); }
        @JavascriptInterface public boolean plusPending() { return billing != null && billing.plusPending(); }
        @JavascriptInterface public String plusPrices() { return billing == null ? "{}" : billing.plusPrices(); }
        @JavascriptInterface public void buyPlus(String uid, String plan) { runOnUiThread(() -> { if (billing != null) billing.buyPlus(MainActivity.this, uid, plan); }); }
        @JavascriptInterface public void manageSubscription() {
            runOnUiThread(() -> {
                Uri u = Uri.parse("https://play.google.com/store/account/subscriptions?sku=" + Billing.PLUS + "&package=" + getPackageName());
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) {}
            });
        }
        /** 글을 파일로 저장(플러스: 단어 내보내기). 안드로이드 파일 저장 창에서 사용자가 위치를 고른다 */
        @JavascriptInterface public void saveFile(String name, String mime, String text) { runOnUiThread(() -> MainActivity.this.saveFile(name, mime, text)); }
    }

    // ── 파일 저장 (단어 내보내기) ─────────────────────────
    private static final int SAVE_FILE = 41;
    private String pendingFile;

    private void saveFile(String name, String mime, String text) {
        pendingFile = text;
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(mime == null || mime.isEmpty() ? "text/plain" : mime).putExtra(Intent.EXTRA_TITLE, name);
        try { startActivityForResult(i, SAVE_FILE); }
        catch (Exception e) { pendingFile = null; Toast.makeText(this, "파일을 저장할 수 없어요.", Toast.LENGTH_LONG).show(); }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != SAVE_FILE) return;
        String text = pendingFile;
        pendingFile = null;
        if (res != RESULT_OK || data == null || data.getData() == null || text == null) return;
        try (java.io.OutputStream out = getContentResolver().openOutputStream(data.getData())) {
            out.write(text.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            Toast.makeText(this, "저장했어요.", Toast.LENGTH_SHORT).show();
        } catch (Exception e) {
            Toast.makeText(this, "저장하지 못했어요.", Toast.LENGTH_LONG).show();
        }
    }

    /** 광고 동의를 다시 고를 수 있어야 하는 곳(EU 등)이면 화면 아래 '광고 개인정보 설정' 버튼을 보이게 한다 */
    private boolean privacyRequired() {
        return !adFree() && consent != null && consent.getPrivacyOptionsRequirementStatus() == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
    }

    private void showPrivacyOptions() {
        UserMessagingPlatform.showPrivacyOptionsForm(this, err -> { analytics.applyConsent(); initAds(); refreshPrivacy(); });
    }

    private void refreshPrivacy() { runOnUiThread(() -> web.evaluateJavascript("window.__tgPrivacy&&window.__tgPrivacy()", null)); }

    // ── 뒤로 가기 ─────────────────────────────────────────
    // 안드로이드 16(targetSdk 36)부터 onBackPressed가 불리지 않는다.
    // 13(API 33)부터는 페이지 기록이 있을 때만 콜백을 걸어 두고, 없으면 풀어서 앱을 닫게 둔다
    private Object backCallback;
    private boolean backRegistered;

    private void syncBack() {
        if (android.os.Build.VERSION.SDK_INT < 33 || web == null) return;
        android.window.OnBackInvokedDispatcher d = getOnBackInvokedDispatcher();
        if (backCallback == null) backCallback = (android.window.OnBackInvokedCallback) () -> { if (web.canGoBack()) web.goBack(); syncBack(); };
        boolean want = web.canGoBack();
        if (want == backRegistered) return;
        if (want) d.registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, (android.window.OnBackInvokedCallback) backCallback);
        else d.unregisterOnBackInvokedCallback((android.window.OnBackInvokedCallback) backCallback);
        backRegistered = want;
    }

    @Override
    public void onBackPressed() {   // 안드로이드 12까지
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
    @Override protected void onPause() { if (adView != null) adView.pause(); web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); Reminder.markOpened(this); web.onResume(); syncBack(); if (billing != null) billing.refresh(); if (adView != null && adBox.getVisibility() == View.VISIBLE) adView.resume(); }
    @Override protected void onDestroy() { if (billing != null) billing.end(); if (tts != null) tts.shutdown(); if (adView != null) adView.destroy(); if (ads != null) ads.destroy(); web.destroy(); super.onDestroy(); }
}
