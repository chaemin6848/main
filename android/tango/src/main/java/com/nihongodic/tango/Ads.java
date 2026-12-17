package com.nihongodic.tango;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.AdLoader;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.nativead.MediaView;
import com.google.android.gms.ads.nativead.NativeAd;
import com.google.android.gms.ads.nativead.NativeAdOptions;
import com.google.android.gms.ads.nativead.NativeAdView;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;

/**
 * 하단 배너 말고 다른 AdMob 광고 세 가지 (12월 18일, 무료 단계에서만. 광고 없애기·플러스·웹 멤버십이면 아무것도 부르지 않는다).
 * - 전면(interstitial): 단원·테스트 결과가 나올 때 페이지가 interstitial() 을 부른다. 몇 번에 한 번 띄울지는 tango.js 가 세고,
 *   여기서는 마지막 전면 광고 뒤 MIN_GAP_MS 안이면 다시 띄우지 않는다.
 * - 보상형(rewarded): 무료 한도(하루 새 단원·오늘 복습)에 닿았을 때 "광고 보고 더 하기". 끝까지 보면 window.__tgReward(종류, true),
 *   보상 없이 닫히면 window.__tgReward(종류, false). 덤을 주는 일은 페이지(NDPlus.reward)가 한다.
 * - 네이티브(native): 단어장 탭에서 하단 배너 자리에 광고 카드(미디어 + 제목 + 버튼 + "광고" 표시)를 대신 보인다.
 * 광고 단위 ID 는 build.gradle(BuildConfig.ADMOB_*_ID). 비어 있으면 그 광고는 쓰지 않는다(디버그 빌드는 Google 시험 광고 ID).
 */
class Ads {
    interface Host {
        boolean adFree();
        boolean canRequest();
        void js(String code);
        void nativeChanged();
    }

    private static final long MIN_GAP_MS = 120_000;
    private final Activity act;
    private final Host host;
    private InterstitialAd inter;
    private RewardedAd rewarded;
    private NativeAd nativeAd;
    private NativeAdView nativeView;
    private boolean loadingInter, loadingReward, loadingNative, showing;
    private long lastInter;

    Ads(Activity a, Host h) { act = a; host = h; }

    private boolean ok(String id) { return id != null && !id.isEmpty() && !host.adFree() && host.canRequest(); }

    /** 광고 SDK 준비가 끝난 뒤(또는 무료로 돌아왔을 때) 미리 받아 둔다 */
    void preload() {
        loadInter();
        loadRewarded();
    }

    /** 광고 없애기·플러스가 되면 받아 둔 광고를 버린다 */
    void clear() {
        inter = null;
        rewarded = null;
        if (nativeAd != null) { nativeAd.destroy(); nativeAd = null; }
        nativeView = null;
        host.nativeChanged();
    }

    // ── 전면 ──
    private void loadInter() {
        if (inter != null || loadingInter || !ok(BuildConfig.ADMOB_INTERSTITIAL_ID)) return;
        loadingInter = true;
        InterstitialAd.load(act, BuildConfig.ADMOB_INTERSTITIAL_ID, new AdRequest.Builder().build(), new InterstitialAdLoadCallback() {
            @Override public void onAdLoaded(InterstitialAd ad) { loadingInter = false; inter = ad; }
            @Override public void onAdFailedToLoad(LoadAdError e) { loadingInter = false; }
        });
    }

    /** 띄웠으면 참 */
    boolean interstitial() {
        long now = System.currentTimeMillis();
        if (inter == null || showing || host.adFree() || now - lastInter < MIN_GAP_MS) { loadInter(); return false; }
        InterstitialAd ad = inter;
        inter = null;
        showing = true;
        lastInter = now;
        ad.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override public void onAdDismissedFullScreenContent() { showing = false; loadInter(); }
            @Override public void onAdFailedToShowFullScreenContent(AdError e) { showing = false; loadInter(); }
        });
        ad.show(act);
        return true;
    }

    // ── 보상형 ──
    private void loadRewarded() {
        if (rewarded != null || loadingReward || !ok(BuildConfig.ADMOB_REWARDED_ID)) return;
        loadingReward = true;
        RewardedAd.load(act, BuildConfig.ADMOB_REWARDED_ID, new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
            @Override public void onAdLoaded(RewardedAd ad) { loadingReward = false; rewarded = ad; host.js("window.__tgRewardReady&&window.__tgRewardReady()"); }
            @Override public void onAdFailedToLoad(LoadAdError e) { loadingReward = false; }
        });
    }

    boolean rewardedReady() { if (rewarded == null) loadRewarded(); return rewarded != null && !host.adFree(); }

    void rewarded(String kind) {
        String k = "units".equals(kind) ? "units" : "review";
        if (rewarded == null || showing || host.adFree()) { host.js("window.__tgReward&&window.__tgReward('" + k + "',false)"); loadRewarded(); return; }
        RewardedAd ad = rewarded;
        rewarded = null;
        showing = true;
        final boolean[] earned = {false};
        ad.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override public void onAdDismissedFullScreenContent() {
                showing = false;
                host.js("window.__tgReward&&window.__tgReward('" + k + "'," + earned[0] + ")");
                loadRewarded();
            }
            @Override public void onAdFailedToShowFullScreenContent(AdError e) {
                showing = false;
                host.js("window.__tgReward&&window.__tgReward('" + k + "',false)");
                loadRewarded();
            }
        });
        ad.show(act, item -> earned[0] = true);
    }

    // ── 네이티브 (단어장 탭) ──
    /** 보일 광고 카드. 아직 없으면 받기 시작하고 null (받으면 host.nativeChanged()) */
    View nativeView() {
        if (host.adFree()) return null;
        if (nativeView != null) return nativeView;
        if (loadingNative || !ok(BuildConfig.ADMOB_NATIVE_ID)) return null;
        loadingNative = true;
        AdLoader loader = new AdLoader.Builder(act, BuildConfig.ADMOB_NATIVE_ID)
                .forNativeAd(ad -> {
                    loadingNative = false;
                    if (act.isDestroyed() || host.adFree()) { ad.destroy(); return; }
                    if (nativeAd != null) nativeAd.destroy();
                    nativeAd = ad;
                    nativeView = build(ad);
                    host.nativeChanged();
                })
                .withAdListener(new AdListener() {
                    @Override public void onAdFailedToLoad(LoadAdError e) { loadingNative = false; }
                })
                .withNativeAdOptions(new NativeAdOptions.Builder().setAdChoicesPlacement(NativeAdOptions.ADCHOICES_TOP_RIGHT).build())
                .build();
        loader.loadAd(new AdRequest.Builder().build());
        return null;
    }

    private int dp(float v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, act.getResources().getDisplayMetrics()); }

    /** 가로 카드: 왼쪽 미디어(120dp, 정책상 최소 크기) + 오른쪽 "광고" 표시·제목·본문·버튼 */
    private NativeAdView build(NativeAd ad) {
        boolean night = (act.getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES;
        int ink = night ? Color.rgb(235, 235, 235) : Color.rgb(34, 34, 34);
        int muted = night ? Color.rgb(170, 170, 170) : Color.rgb(102, 102, 102);
        NativeAdView v = new NativeAdView(act);
        LinearLayout row = new LinearLayout(act);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(dp(10), dp(8), dp(10), dp(8));
        row.setGravity(Gravity.CENTER_VERTICAL);
        MediaView media = new MediaView(act);
        row.addView(media, new LinearLayout.LayoutParams(dp(120), dp(120)));
        LinearLayout col = new LinearLayout(act);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(10), 0, dp(4), 0);
        TextView badge = new TextView(act);
        badge.setText("광고");
        badge.setTextSize(11);
        badge.setTextColor(Color.WHITE);
        badge.setPadding(dp(6), dp(1), dp(6), dp(1));
        GradientDrawable bg = new GradientDrawable(); bg.setColor(Color.rgb(230, 160, 0)); bg.setCornerRadius(dp(4));
        badge.setBackground(bg);
        col.addView(badge, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        TextView head = new TextView(act);
        head.setTextSize(15); head.setTypeface(Typeface.DEFAULT_BOLD); head.setTextColor(ink); head.setMaxLines(2);
        head.setText(ad.getHeadline());
        col.addView(head);
        TextView body = new TextView(act);
        body.setTextSize(12); body.setTextColor(muted); body.setMaxLines(2);
        if (ad.getBody() != null) body.setText(ad.getBody()); else body.setVisibility(View.GONE);
        col.addView(body);
        Button cta = new Button(act);
        cta.setAllCaps(false); cta.setTextSize(13);
        if (ad.getCallToAction() != null) cta.setText(ad.getCallToAction()); else cta.setVisibility(View.GONE);
        col.addView(cta, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        row.addView(col, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        v.addView(row, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        v.setMediaView(media);
        v.setHeadlineView(head);
        v.setBodyView(body);
        v.setCallToActionView(cta);
        if (ad.getMediaContent() != null) media.setMediaContent(ad.getMediaContent());
        v.setNativeAd(ad);
        return v;
    }

    void destroy() { if (nativeAd != null) { nativeAd.destroy(); nativeAd = null; } nativeView = null; }
}
