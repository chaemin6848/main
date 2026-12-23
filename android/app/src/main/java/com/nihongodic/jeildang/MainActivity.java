package com.nihongodic.jeildang;

import android.annotation.SuppressLint;
import android.annotation.TargetApi;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;

import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.webkit.WebViewAssetLoader;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;

import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.gms.ads.MobileAds;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;
import com.google.firebase.analytics.FirebaseAnalytics;

import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.EnumMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;

/**
 * 제1당 앱 화면 하나.
 * - 게임 파일은 앱 안 assets/site/ 에 있고, https://appassets.androidplatform.net/ 주소로 WebView 에 띄운다
 *   (사이트와 같은 경로: /jeildang/, /shared/nav.js …). 그 밖의 주소는 휴대폰 브라우저로 연다.
 * - 페이지에는 window.JDAndroid 를 연다: showBanner(보일지), hasGoogle(), googleSignIn(), version(),
 *   privacyOptionsRequired(), privacyOptions() (유럽 등에서 광고 동의를 다시 고르는 창),
 *   adFreeState(), buyAdFree(), restorePurchases() (광고 제거 결제),
 *   showInterstitial() (개표 화면을 닫은 뒤·끝난 판을 떠날 때 페이지가 부른다. 간격은 앱이 지킨다), logEvent(이름, JSON) (이용 통계),
 *   rewardReady(), showReward() (혼자 하기 '긴급 후원'. 결과는 __jdReward(받았는지)로 알린다)
 *   게임(index.html·nav.js·account.js)은 이걸 보고 앱 모드(메뉴 없음, 체험판 제한 없음)로 돈다.
 * - 광고: AdMob 하단 배너. 게임 화면에서만 보인다(키보드가 떠 있는 동안은 페이지가 숨긴다).
 *   유럽 등은 Google UMP 동의 창을 먼저 띄우고, 첫 화면 아래 '광고 개인정보 설정'으로 언제든 다시 고를 수 있다.
 * - 전면 광고: 페이지가 쉬는 지점(개표 화면을 닫은 뒤, 끝난 판을 떠날 때)에 부르면, 앱을 연 뒤·지난 전면/보상형 광고 뒤 INTERSTITIAL_GAP 이 지났을 때만 띄운다.
 * - 보상형 광고: 사용자가 직접 눌렀을 때만 띄우고, 끝까지 봐서 보상을 받았는지 페이지에 알린다(보상 내용은 페이지가 정한다).
 * - 광고 제거: Play 일회성 상품 no_ads(1회 결제, 소모 안 함). 산 사람은 배너·전면·보상형 광고를 띄우지 않는다
 *   (보상형은 광고 없이 바로 보상을 받은 것으로 알린다).
 *   페이지는 산 사람이 아니면 언제나 구매 버튼을 보인다. 가격을 아직 못 받았으면(Play 에 상품이 없거나 결제 연결 실패)
 *   price 가 비고 issue 에 까닭이 들어간다. 버튼을 누르면 결제 연결·상품 조회를 다시 하고, 되면 바로 결제 창을 연다.
 *   전면 광고가 닫히면 페이지의 __jdAdClosed() 를 불러 페이지가 가끔 광고 제거를 권하게 한다.
 *   산 기록은 Play 가 기준이다(앱을 열 때마다 다시 확인, 환불되면 광고가 돌아온다). 기기에는 빨리 열기 위한 표시만 둔다.
 * - 바탕색은 페이지 종이색(res/values·values-night 의 bg)에 맞춘다.
 * - 이용 통계: Firebase Analytics(앱 안 SDK). 이용자 수·세션 같은 자동 수집과, 판 시작·끝, 튜토리얼, 광고·광고 제거 버튼 이벤트(목록은 android/README.md)를 쓴다. 사용자 ID·광고 ID·입력한 글은 보내지 않는다.
 *   app/build.gradle 의 FIREBASE_APP_ID 가 비어 있으면 꺼진 채로 빌드된다.
 *   통계 저장(analytics_storage)은 UMP 판정으로 정한다: 동의가 필요 없는 지역은 허용, 유럽 등은 TCF 동의(목적 1 + 8 또는 9)가 있을 때만.
 *   광고 제거를 산 사람은 동의 창을 띄우지 않지만, 지역 판정은 받아 와서 같은 규칙을 쓴다.
 */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String HOME = "https://" + HOST + "/jeildang/";
    static final String SITE = "https://nihongodic.com";

    private LinearLayout root;
    private WebView web;   // 화면 프로세스가 종료되면 새로 만든다(recoverWebView)
    private boolean resumed = false;
    private long goneSince = 0;
    private int goneCount = 0;
    private FrameLayout adBox;
    private AdView adView;
    private ConsentInformation consent;
    private FirebaseAnalytics analytics;   // FIREBASE_APP_ID 가 없으면 null
    private final AtomicBoolean adsReady = new AtomicBoolean(false);
    private boolean wantBanner = false;
    private boolean adsStarted = false;

    // 전면·보상형 광고
    static final long INTERSTITIAL_GAP = 3 * 60 * 1000L;   // 앱을 연 뒤, 그리고 전면/보상형 광고끼리 최소 3분
    private final Handler ui = new Handler(Looper.getMainLooper());
    private InterstitialAd interstitial;
    private RewardedAd rewarded;
    private boolean interstitialLoading = false, rewardedLoading = false, fullScreenShowing = false;
    private int interstitialFails = 0, rewardedFails = 0;
    private long lastFullScreen = SystemClock.elapsedRealtime();   // 앱을 열자마자 전면 광고가 나오지 않게

    // 광고 제거 결제
    static final String AD_FREE_ID = "no_ads";   // Play Console 에 만든 상품 ID(바꿀 수 없다)
    private SharedPreferences prefs;
    private BillingClient billing;
    private ProductDetails adFreeProduct;
    private boolean adFree = false;      // Play 가 산 것으로 확인했거나, 지난번 확인 결과(기기 표시)
    private boolean adFreePending = false;
    private boolean billingReady = false;
    private boolean billingConnecting = false;
    private boolean buyWhenReady = false;   // 상품 정보가 없을 때 구매를 누르면, 받아 온 뒤 바로 결제 창을 연다
    private String adFreeIssue = "loading"; // 가격을 못 받은 까닭: loading, billing-<코드>, not-found, no-offer, query-<코드>
    private BillingClientStateListener billingListener;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);

        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int bg = getColor(R.color.bg);   // 밝은/어두운 화면에 따라 values·values-night
        root.setBackgroundColor(bg);
        adBox = new FrameLayout(this);
        adBox.setBackgroundColor(bg);
        // 광고가 페이지 아래 탭 바(결재·국회·규칙) 바로 밑에 붙어 잘못 눌리지 않게 위에 간격을 둔다
        adBox.setPadding(0, Math.round(10 * getResources().getDisplayMetrics().density), 0, 0);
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

        addWebView();
        if (saved != null) web.restoreState(saved);
        else web.loadUrl(HOME);
        syncBack();

        prefs = getSharedPreferences("jeildang", MODE_PRIVATE);
        adFree = prefs.getBoolean("adFree", false);
        if (!BuildConfig.FIREBASE_APP_ID.isEmpty()) analytics = FirebaseAnalytics.getInstance(this);
        startBilling();
        if (!adFree) startAds();
        else startConsentOnly();
    }

    /** 게임 WebView 를 만들어 화면 맨 위에 넣는다. 처음 켤 때와, 화면 프로세스가 종료돼 다시 만들 때 쓴다 */
    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    private void addWebView() {
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/", path -> {
                    String p = resolve(path);
                    if (p == null) return null;
                    try {
                        InputStream in = getAssets().open("site/" + p);
                        return new WebResourceResponse(mime(p), "utf-8", in);
                    } catch (IOException e) {
                        return null;
                    }
                })
                .build();

        web = new WebView(this);
        root.addView(web, 0, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setTextZoom(100);
        web.setBackgroundColor(getColor(R.color.bg));
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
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
            public void doUpdateVisitedHistory(WebView v, String url, boolean reload) { syncBack(); }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { return recoverWebView(v, d); }

            @Override
            public void onPageFinished(WebView v, String url) { syncBack(); refreshPrivacy(); }
        });
        web.addJavascriptInterface(new Bridge(), "JDAndroid");
    }

    /**
     * 메모리 부족 등으로 WebView 의 화면 프로세스가 종료됐을 때. 처리하지 않으면 앱도 함께 꺼진다.
     * 죽은 WebView 는 다시 쓸 수 없어 버리고 새로 만든다. 페이지는 열릴 때 마지막 판(party1:last)을 스스로 이어 연다.
     * 1분 안에 세 번째면 같은 까닭으로 되풀이되는 것이므로 화면을 닫는다(다시 열면 처음부터).
     */
    @TargetApi(26)
    private boolean recoverWebView(WebView dead, RenderProcessGoneDetail d) {
        logApp("webview_gone", "crash", d.didCrash() ? "1" : "0");
        root.removeView(dead);
        dead.destroy();
        if (dead != web) return true;
        web = null;
        // 광고도 같은 프로세스를 쓰므로 새로 받는다
        if (adView != null) { adBox.removeView(adView); adView.destroy(); adView = null; }
        adBox.setVisibility(View.GONE);
        wantBanner = false;
        interstitial = null;
        rewarded = null;
        if (isFinishing() || isDestroyed()) return true;
        long now = SystemClock.elapsedRealtime();
        if (now - goneSince > 60_000L) { goneSince = now; goneCount = 0; }
        if (++goneCount >= 3) { finish(); return true; }
        addWebView();
        if (!resumed) web.onPause();
        web.loadUrl(HOME);
        syncBack();
        loadInterstitial();
        loadRewarded();
        return true;
    }

    /** 경로("jeildang/", "privacy") → assets/site 안 파일 이름. 없으면 null */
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
        if (adsStarted) return;
        adsStarted = true;
        consent = UserMessagingPlatform.getConsentInformation(this);
        consent.requestConsentInfoUpdate(this, new ConsentRequestParameters.Builder().build(),
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(this, err -> { initAds(); refreshPrivacy(); applyAnalyticsConsent(); }),
                err -> { initAds(); applyAnalyticsConsent(); });
        if (consent.canRequestAds()) initAds();
        applyAnalyticsConsent();
    }

    // ── 이용 통계 ──────────────────────────────────────────
    /** 광고 제거를 산 사람: 동의 창은 띄우지 않고, 통계 규칙에 쓸 지역 판정만 받아 온다 */
    private void startConsentOnly() {
        if (analytics == null) return;
        if (consent == null) consent = UserMessagingPlatform.getConsentInformation(this);
        consent.requestConsentInfoUpdate(this, new ConsentRequestParameters.Builder().build(),
                this::applyAnalyticsConsent, err -> applyAnalyticsConsent());
        applyAnalyticsConsent();
    }

    /** UMP 판정 → Firebase Analytics 의 analytics_storage. 판정 전(UNKNOWN)·동의 필요(REQUIRED)는 거부 */
    private void applyAnalyticsConsent() {
        if (analytics == null || consent == null) return;
        int st = consent.getConsentStatus();
        boolean ok = st == ConsentInformation.ConsentStatus.NOT_REQUIRED
                || (st == ConsentInformation.ConsentStatus.OBTAINED && tcfAllowsAnalytics());
        Map<FirebaseAnalytics.ConsentType, FirebaseAnalytics.ConsentStatus> m = new EnumMap<>(FirebaseAnalytics.ConsentType.class);
        m.put(FirebaseAnalytics.ConsentType.ANALYTICS_STORAGE, ok ? FirebaseAnalytics.ConsentStatus.GRANTED : FirebaseAnalytics.ConsentStatus.DENIED);
        analytics.setConsent(m);
    }

    /** UMP 가 기기에 남긴 TCF 동의: GDPR 대상이 아니면 허용, 대상이면 목적 1(기기 저장) + 목적 8 또는 9(측정·통계) */
    private boolean tcfAllowsAnalytics() {
        SharedPreferences p = getSharedPreferences(getPackageName() + "_preferences", MODE_PRIVATE);
        int gdpr;
        try { gdpr = p.getInt("IABTCF_gdprApplies", -1); } catch (ClassCastException e) { gdpr = -1; }
        if (gdpr == 0) return true;
        String c = p.getString("IABTCF_PurposeConsents", "");
        return c.length() >= 9 && c.charAt(0) == '1' && (c.charAt(7) == '1' || c.charAt(8) == '1');
    }

    private static final Pattern EVENT_NAME = Pattern.compile("[a-z][a-z0-9_]{0,39}");

    /** 앱 쪽 이벤트 하나. 값은 없거나 짧은 글자 하나 */
    private void logApp(String name, String key, String value) {
        if (analytics == null) return;
        Bundle b = new Bundle();
        if (key != null) b.putString(key, value);
        analytics.logEvent(name, b);
    }

    /** 페이지가 보내는 이벤트. 이름·키는 소문자·숫자·밑줄, 값은 글자(100자까지)·숫자·참거짓만, 10개까지 */
    private void logPage(String name, String json) {
        if (analytics == null || name == null || !EVENT_NAME.matcher(name).matches()) return;
        Bundle b = new Bundle();
        try {
            JSONObject o = new JSONObject(json == null || json.isEmpty() ? "{}" : json);
            int n = 0;
            for (Iterator<String> it = o.keys(); it.hasNext() && n < 10; ) {
                String k = it.next();
                Object v = o.get(k);
                if (!EVENT_NAME.matcher(k).matches()) continue;
                if (v instanceof Boolean) b.putLong(k, (Boolean) v ? 1 : 0);
                else if (v instanceof Number) b.putLong(k, ((Number) v).longValue());
                else if (v instanceof String) { String t = (String) v; b.putString(k, t.length() > 100 ? t.substring(0, 100) : t); }
                else continue;
                n++;
            }
        } catch (Exception ignored) {}
        analytics.logEvent(name, b);
    }

    private void initAds() {
        if (!consent.canRequestAds() || adsReady.getAndSet(true)) return;
        Executors.newSingleThreadExecutor().execute(() -> {
            MobileAds.initialize(this, st -> {});
            runOnUiThread(() -> { paintBanner(); loadInterstitial(); loadRewarded(); });
        });
    }

    private boolean adsUsable() { return adsReady.get() && !adFree && !isFinishing(); }

    private void loadInterstitial() {
        if (!adsUsable() || interstitial != null || interstitialLoading) return;
        interstitialLoading = true;
        InterstitialAd.load(this, BuildConfig.ADMOB_INTERSTITIAL_ID, new AdRequest.Builder().build(), new InterstitialAdLoadCallback() {
            @Override public void onAdLoaded(InterstitialAd ad) { interstitialLoading = false; interstitialFails = 0; interstitial = adFree ? null : ad; }
            @Override public void onAdFailedToLoad(LoadAdError e) {
                interstitialLoading = false;
                if (interstitialFails == 0) logApp("fullad_load_fail", "code", String.valueOf(e.getCode()));
                // 실패하면 1·2·4·8분 … 최대 16분 뒤 다시
                ui.postDelayed(MainActivity.this::loadInterstitial, 60_000L << Math.min(4, interstitialFails++));
            }
        });
    }

    private void loadRewarded() {
        if (!adsUsable() || rewarded != null || rewardedLoading) return;
        rewardedLoading = true;
        RewardedAd.load(this, BuildConfig.ADMOB_REWARDED_ID, new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
            @Override public void onAdLoaded(RewardedAd ad) { rewardedLoading = false; rewardedFails = 0; rewarded = adFree ? null : ad; notifyReward(null); }
            @Override public void onAdFailedToLoad(LoadAdError e) {
                rewardedLoading = false;
                if (rewardedFails == 0) logApp("gift_load_fail", "code", String.valueOf(e.getCode()));
                ui.postDelayed(MainActivity.this::loadRewarded, 30_000L << Math.min(4, rewardedFails++));
            }
        });
    }

    /** 쉬는 지점에서 페이지가 부른다. 간격이 안 됐거나 준비된 광고가 없으면 아무것도 안 한다 */
    private void showInterstitial() {
        if (adFree) return;
        if (!adsUsable() || fullScreenShowing || interstitial == null) { logApp("fullad_skip", "reason", adsReady.get() ? "not_loaded" : "not_ready"); loadInterstitial(); return; }
        if (SystemClock.elapsedRealtime() - lastFullScreen < INTERSTITIAL_GAP) { logApp("fullad_skip", "reason", "gap"); return; }
        InterstitialAd ad = interstitial;
        interstitial = null;
        ad.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override public void onAdShowedFullScreenContent() { fullScreenShowing = true; lastFullScreen = SystemClock.elapsedRealtime(); logApp("fullad_shown", null, null); pageAudio(false); }
            @Override public void onAdDismissedFullScreenContent() {
                fullScreenShowing = false; lastFullScreen = SystemClock.elapsedRealtime(); pageAudio(true); loadInterstitial();
                runOnUiThread(() -> { if (web != null) web.evaluateJavascript("window.__jdAdClosed&&window.__jdAdClosed()", null); });
            }
            @Override public void onAdFailedToShowFullScreenContent(AdError e) { fullScreenShowing = false; pageAudio(true); loadInterstitial(); }
        });
        ad.show(this);
    }

    /** 보상형 광고가 준비됐는지. 광고 제거를 산 사람은 광고 없이 바로 받으므로 항상 true */
    private boolean rewardReady() { return adFree || (adsUsable() && rewarded != null && !fullScreenShowing); }

    private void showReward() {
        if (adFree) { notifyReward(true); return; }
        if (!adsUsable() || rewarded == null || fullScreenShowing) { notifyReward(false); loadRewarded(); return; }
        RewardedAd ad = rewarded;
        rewarded = null;
        final boolean[] earned = {false};
        ad.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override public void onAdShowedFullScreenContent() { fullScreenShowing = true; pageAudio(false); }
            @Override public void onAdDismissedFullScreenContent() {
                fullScreenShowing = false; lastFullScreen = SystemClock.elapsedRealtime(); pageAudio(true);
                notifyReward(earned[0]); loadRewarded();
            }
            @Override public void onAdFailedToShowFullScreenContent(AdError e) { fullScreenShowing = false; pageAudio(true); notifyReward(false); loadRewarded(); }
        });
        ad.show(this, item -> earned[0] = true);
    }

    /** 페이지에 알린다. got: true(끝까지 봐서 보상), false(못 받음), null(준비 상태만 바뀜) */
    private void notifyReward(Boolean got) {
        String js = "window.__jdReward&&window.__jdReward(" + (got == null ? "null" : got.toString()) + ")";
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
    }

    /** 광고 화면 동안 게임 음악·효과음을 멈춘다(페이지의 __jdAudio) */
    private void pageAudio(boolean on) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript("window.__jdAudio&&window.__jdAudio(" + on + ")", null); });
    }

    private void paintBanner() {
        boolean show = wantBanner && adsReady.get() && !adFree;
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

    // ── 광고 제거 결제 (Play Billing) ─────────────────────
    private void startBilling() {
        billing = BillingClient.newBuilder(this)
                .setListener((result, purchases) -> runOnUiThread(() -> {
                    int code = result.getResponseCode();
                    if (code == BillingClient.BillingResponseCode.OK && purchases != null) handlePurchases(purchases, "bought");
                    else if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) refreshPurchases("restore");
                    else if (code == BillingClient.BillingResponseCode.USER_CANCELED) notifyAdFree("cancel");
                    else notifyAdFree("error");
                }))
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .enableAutoServiceReconnection()
                .build();
        billingListener = new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult r) {
                runOnUiThread(() -> {
                    billingConnecting = false;
                    if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                        adFreeIssue = "billing-" + r.getResponseCode();
                        notifyAdFree(buyWhenReady ? "unavailable" : "");
                        buyWhenReady = false;
                        return;
                    }
                    billingReady = true;
                    queryAdFreeProduct();
                    refreshPurchases("");
                });
            }

            @Override
            public void onBillingServiceDisconnected() { /* enableAutoServiceReconnection 이 다음 호출 때 다시 잇는다 */ }
        };
        connectBilling();
    }

    private void connectBilling() {
        if (billing == null || billingReady || billingConnecting) return;
        billingConnecting = true;
        billing.startConnection(billingListener);
    }

    private void queryAdFreeProduct() {
        QueryProductDetailsParams p = QueryProductDetailsParams.newBuilder()
                .setProductList(Collections.singletonList(QueryProductDetailsParams.Product.newBuilder()
                        .setProductId(AD_FREE_ID).setProductType(BillingClient.ProductType.INAPP).build()))
                .build();
        billing.queryProductDetailsAsync(p, (r, res) -> runOnUiThread(() -> {
            if (r.getResponseCode() == BillingClient.BillingResponseCode.OK && res != null
                    && res.getProductDetailsList() != null && !res.getProductDetailsList().isEmpty())
                adFreeProduct = res.getProductDetailsList().get(0);
            if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) adFreeIssue = "query-" + r.getResponseCode();
            else if (adFreeProduct == null) {
                int st = -1;
                if (res != null && res.getUnfetchedProductList() != null && !res.getUnfetchedProductList().isEmpty())
                    st = res.getUnfetchedProductList().get(0).getStatusCode();
                adFreeIssue = st == 3 ? "no-offer" : "not-found" + (st >= 0 ? "-" + st : "");
            } else adFreeIssue = adFreeOffer() == null ? "no-offer" : "";
            if (buyWhenReady) {
                buyWhenReady = false;
                if (adFreeOffer() != null) { notifyAdFree(""); buyAdFree(); return; }
                notifyAdFree("unavailable");
                return;
            }
            notifyAdFree("");
        }));
    }

    /** 결제 화면에 띄울 일회성 상품 할인·구매 옵션(첫 번째). 없으면 null */
    private ProductDetails.OneTimePurchaseOfferDetails adFreeOffer() {
        if (adFreeProduct == null) return null;
        List<ProductDetails.OneTimePurchaseOfferDetails> list = adFreeProduct.getOneTimePurchaseOfferDetailsList();
        if (list != null && !list.isEmpty()) return list.get(0);
        return adFreeProduct.getOneTimePurchaseOfferDetails();
    }

    private void buyAdFree() {
        if (adFree) { notifyAdFree(""); return; }
        ProductDetails.OneTimePurchaseOfferDetails offer = adFreeOffer();
        if (!billingReady) { buyWhenReady = true; connectBilling(); return; }
        if (offer == null) { buyWhenReady = true; queryAdFreeProduct(); return; }
        BillingFlowParams.ProductDetailsParams.Builder pp = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(adFreeProduct);
        if (offer.getOfferToken() != null && !offer.getOfferToken().isEmpty()) pp.setOfferToken(offer.getOfferToken());
        BillingFlowParams f = BillingFlowParams.newBuilder().setProductDetailsParamsList(Collections.singletonList(pp.build())).build();
        BillingResult r = billing.launchBillingFlow(this, f);
        if (r.getResponseCode() == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) refreshPurchases("restore");
        else if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) notifyAdFree("error");
    }

    /** Play 에 산 기록을 다시 묻는다. 산 것이 없으면(환불 포함) 광고를 다시 켠다 */
    private void refreshPurchases(String event) {
        if (!billingReady) { notifyAdFree(event.isEmpty() ? "" : "error"); return; }
        billing.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                (r, purchases) -> runOnUiThread(() -> {
                    if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) { notifyAdFree(event.isEmpty() ? "" : "error"); return; }
                    handlePurchases(purchases, event);
                }));
    }

    /** 받은 구매 목록 전체로 상태를 정한다 (queryPurchases 결과는 전체, 결제 직후 목록은 방금 산 것) */
    private void handlePurchases(List<Purchase> purchases, String event) {
        boolean owned = false, pending = false;
        if (purchases != null) for (Purchase p : purchases) {
            if (!p.getProducts().contains(AD_FREE_ID)) continue;
            if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                owned = true;
                // 3일 안에 확인(acknowledge)하지 않으면 Play 가 자동 환불한다
                if (!p.isAcknowledged())
                    billing.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(), ar -> {});
            } else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) pending = true;
        }
        // 결제 직후 목록에는 방금 산 것만 오므로 '없음'으로 광고를 되살리지 않는다
        if (owned || !"bought".equals(event)) setAdFree(owned);
        adFreePending = pending && !owned;
        notifyAdFree(event.equals("bought") && !owned ? (pending ? "pending" : "") : event);
    }

    private void setAdFree(boolean v) {
        if (v != adFree) {
            adFree = v;
            prefs.edit().putBoolean("adFree", v).apply();
        }
        if (v) {
            if (adView != null) { adBox.removeView(adView); adView.destroy(); adView = null; }
            interstitial = null;
            rewarded = null;
            paintBanner();
        } else {
            startAds();
            paintBanner();
            loadInterstitial();
            loadRewarded();
        }
        notifyReward(null);
        refreshPrivacy();
    }

    private String adFreeJson() {
        try {
            ProductDetails.OneTimePurchaseOfferDetails o = adFreeOffer();
            JSONObject j = new JSONObject();
            j.put("owned", adFree);
            j.put("pending", adFreePending);
            j.put("ready", billingReady);
            j.put("price", o == null ? "" : o.getFormattedPrice());
            j.put("issue", o == null ? adFreeIssue : "");
            return j.toString();
        } catch (Exception e) { return "{}"; }
    }

    /** 페이지에 알린다. event: ""(상태만 바뀜), bought, restore, pending, cancel, error, unavailable(상품·결제를 쓸 수 없음) */
    private void notifyAdFree(String event) {
        String js = "window.__jdAdFree&&window.__jdAdFree(" + JSONObject.quote(event) + ")";
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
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
                    public void onError(GetCredentialException e) { answerGoogle(null, e.getType()); }
                });
    }

    private void answerGoogle(String token, String err) {
        String js = "window.__jdGoogle&&window.__jdGoogle(" + JSONObject.quote(token == null ? "" : token) + "," + JSONObject.quote(err == null ? "" : err) + ")";
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
    }

    /** 페이지에서 부르는 앱 기능 (window.JDAndroid) */
    class Bridge {
        @JavascriptInterface public void showBanner(boolean on) { runOnUiThread(() -> { wantBanner = on; paintBanner(); }); }
        @JavascriptInterface public boolean hasGoogle() { return !BuildConfig.GOOGLE_WEB_CLIENT_ID.isEmpty(); }
        @JavascriptInterface public void googleSignIn() { if (hasGoogle()) runOnUiThread(MainActivity.this::googleSignIn); else answerGoogle(null, "no-client-id"); }
        @JavascriptInterface public String version() { return BuildConfig.VERSION_NAME; }
        @JavascriptInterface public boolean privacyOptionsRequired() { return privacyRequired(); }
        @JavascriptInterface public void privacyOptions() { runOnUiThread(MainActivity.this::showPrivacyOptions); }
        /** {"owned":산 것,"pending":결제 대기,"ready":Play 결제 연결됨,"price":"₩3,300" 또는 ""(아직 못 받음),"issue":못 받은 까닭} */
        @JavascriptInterface public String adFreeState() { return adFreeJson(); }
        @JavascriptInterface public void buyAdFree() { runOnUiThread(MainActivity.this::buyAdFree); }
        @JavascriptInterface public void restorePurchases() { runOnUiThread(() -> refreshPurchases("restore")); }
        @JavascriptInterface public void showInterstitial() { runOnUiThread(MainActivity.this::showInterstitial); }
        @JavascriptInterface public void logEvent(String name, String json) { logPage(name, json); }
        @JavascriptInterface public boolean rewardReady() { return MainActivity.this.rewardReady(); }
        @JavascriptInterface public boolean rewardFree() { return adFree; }
        @JavascriptInterface public void showReward() { runOnUiThread(MainActivity.this::showReward); }
    }

    /** 광고 동의를 다시 고를 수 있어야 하는 곳(EU 등)이면 첫 화면 아래 '광고 개인정보 설정'을 보이게 한다 */
    private boolean privacyRequired() {
        return !adFree && consent != null && consent.getPrivacyOptionsRequirementStatus() == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
    }

    private void showPrivacyOptions() {
        UserMessagingPlatform.showPrivacyOptionsForm(this, err -> { initAds(); refreshPrivacy(); applyAnalyticsConsent(); });
    }

    private void refreshPrivacy() { runOnUiThread(() -> { if (web != null) web.evaluateJavascript("window.__jdPrivacy&&window.__jdPrivacy()", null); }); }

    // ── 뒤로 가기 ─────────────────────────────────────────
    // 안드로이드 16(targetSdk 36)부터 onBackPressed가 불리지 않는다.
    // 13(API 33)부터는 페이지 기록이 있을 때만 콜백을 걸어 두고, 없으면 풀어서 앱을 닫게 둔다
    private Object backCallback;
    private boolean backRegistered;

    private void syncBack() {
        if (android.os.Build.VERSION.SDK_INT < 33 || web == null) return;
        android.window.OnBackInvokedDispatcher d = getOnBackInvokedDispatcher();
        if (backCallback == null) backCallback = (android.window.OnBackInvokedCallback) () -> { if (web != null && web.canGoBack()) web.goBack(); syncBack(); };
        boolean want = web.canGoBack();
        if (want == backRegistered) return;
        if (want) d.registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, (android.window.OnBackInvokedCallback) backCallback);
        else d.unregisterOnBackInvokedCallback((android.window.OnBackInvokedCallback) backCallback);
        backRegistered = want;
    }

    @Override
    public void onBackPressed() {   // 안드로이드 12까지
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); if (web != null) web.saveState(out); }
    @Override protected void onPause() { resumed = false; if (adView != null) adView.pause(); if (web != null) web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); resumed = true; if (web != null) web.onResume(); syncBack(); if (billingReady) { refreshPurchases(""); if (adFreeProduct == null) queryAdFreeProduct(); } else connectBilling(); if (adView != null && adBox.getVisibility() == View.VISIBLE) adView.resume(); }
    @Override protected void onDestroy() { ui.removeCallbacksAndMessages(null); if (billing != null) billing.endConnection(); if (adView != null) adView.destroy(); if (web != null) web.destroy(); super.onDestroy(); }
}
