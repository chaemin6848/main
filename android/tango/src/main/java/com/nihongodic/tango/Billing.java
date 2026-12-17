package com.nihongodic.tango;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Collections;
import java.util.List;

/**
 * 광고 없애기 (Google Play 결제, 한 번 사면 평생) + 구독 "단어 한 장 플러스".
 * - 상품: Play Console → 수익 창출 → 일회성 상품 ID {@link #PRODUCT} (소모하지 않는 상품, 한 번만 산다)
 * - 이 기기에서만 확인한다(서버 없음). 같은 Google 계정으로 Play 스토어에 로그인한 다른 기기에서는 '구매 복원'으로 되찾는다
 * - 산 기록은 SharedPreferences "billing"의 adFree 에 적어 두고 앱을 열 때 바로 광고를 끈다.
 *   그 뒤 Play 에 다시 물어 환불·취소된 구매(기록이 사라짐)면 광고를 되살린다
 * - 결제 보류(편의점 결제 등)는 끝날 때까지 광고를 끄지 않는다. 결제가 끝나면 3일 안에 확인(acknowledge)해야 Play 가 자동 환불하지 않는다
 * - 구독: Play Console → 수익 창출 → 구독 ID {@link #PLUS}, 기본 요금제 {@link #MONTHLY}·{@link #YEARLY}
 *   (무료 체험은 각 기본 요금제의 혜택으로 만든다. 받을 자격이 있는 사람에게만 Play 가 혜택을 돌려준다)
 *   구독 중이면 SharedPreferences "billing"의 plus 에 적어 두고, 구독 중에도 광고는 꺼진다.
 *   해지해도 기간이 끝날 때까지는 Play 가 구매 기록을 돌려주므로 그동안은 플러스가 유지된다
 */
class Billing implements PurchasesUpdatedListener {
    static final String PRODUCT = "remove_ads";
    static final String PLUS = "tango_plus";
    static final String MONTHLY = "monthly";
    static final String YEARLY = "yearly";

    interface Listener {
        /** 광고 없음 상태가 바뀌었거나 가격을 새로 받았을 때 (UI 스레드가 아닐 수 있다) */
        void onAdFreeChanged(boolean adFree);
        /** 사용자에게 보여 줄 한 줄 (UI 스레드가 아닐 수 있다) */
        void onMessage(String text);
    }

    private final Listener listener;
    private final BillingClient client;
    private final SharedPreferences prefs;
    private volatile ProductDetails product;
    private volatile ProductDetails plusProduct;
    private volatile boolean plusPending;
    private volatile boolean ready;
    private volatile boolean pending;
    /** 구매 복원을 눌렀을 때만 결과를 말해 준다 */
    private volatile boolean restoring;

    Billing(Context c, Listener l) {
        Context ctx = c.getApplicationContext();
        listener = l;
        prefs = ctx.getSharedPreferences("billing", Context.MODE_PRIVATE);
        client = BillingClient.newBuilder(ctx)
                .setListener(this)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .enableAutoServiceReconnection()
                .build();
        client.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult r) {
                if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) return;
                ready = true;
                loadProduct();
                refresh();
            }

            @Override
            public void onBillingServiceDisconnected() { }   // 다시 잇는 건 라이브러리가 한다(enableAutoServiceReconnection)
        });
    }

    /** 광고를 띄우지 않을지: 광고 없애기를 샀거나 플러스 구독 중. Play 에 물어보기 전에도 바로 쓸 수 있다 */
    boolean adFree() { return boughtAdFree() || plus() || webPlus(); }

    /** 계정에 기록된 플러스(웹 멤버십)가 끝나는 시각. 페이지(/shared/plusweb.js)가 로그인한 계정에서 읽어 setWebPlus 로 알려 준다 */
    boolean webPlus() { return prefs.getLong("webPlusUntil", 0) > System.currentTimeMillis(); }

    void setWebPlus(long until) {
        boolean before = adFree();
        if (until != prefs.getLong("webPlusUntil", 0)) prefs.edit().putLong("webPlusUntil", Math.max(0, until)).apply();
        if (before != adFree()) listener.onAdFreeChanged(adFree());
    }

    /** 마지막으로 본 플러스 구독의 Play 구매 토큰. 로그인하면 페이지가 서버(/api/pay/play)로 보내 계정에 플러스를 기록한다(웹에서도 쓰게) */
    String plusToken() { return prefs.getString("plusToken", ""); }

    private void savePlusToken(Purchase p) {
        String t = p.getPurchaseToken();
        if (t != null && !t.equals(plusToken())) prefs.edit().putString("plusToken", t).apply();
    }

    /** 광고 없애기(평생)를 산 기록 */
    boolean boughtAdFree() { return prefs.getBoolean("adFree", false); }

    /** 플러스 구독 중(마지막으로 확인한 상태) */
    boolean plus() { return prefs.getBoolean("plus", false); }

    boolean plusPending() { return plusPending; }

    /** Play 스토어의 가격 글자("₩4,900"). 아직 모르면 빈 글자 */
    String price() {
        List<ProductDetails.OneTimePurchaseOfferDetails> offers = offers();
        return offers == null || offers.isEmpty() ? "" : offers.get(0).getFormattedPrice();
    }

    boolean pending() { return pending; }

    private List<ProductDetails.OneTimePurchaseOfferDetails> offers() {
        ProductDetails p = product;
        return p == null ? null : p.getOneTimePurchaseOfferDetailsList();
    }

    private void loadProduct() {
        QueryProductDetailsParams q = QueryProductDetailsParams.newBuilder()
                .setProductList(Collections.singletonList(QueryProductDetailsParams.Product.newBuilder()
                        .setProductId(PRODUCT).setProductType(BillingClient.ProductType.INAPP).build()))
                .build();
        client.queryProductDetailsAsync(q, (r, res) -> {
            if (r.getResponseCode() != BillingClient.BillingResponseCode.OK || res == null) return;
            for (ProductDetails d : res.getProductDetailsList()) if (PRODUCT.equals(d.getProductId())) product = d;
            listener.onAdFreeChanged(adFree());   // 가격 표시를 다시 그리게
        });
        QueryProductDetailsParams qs = QueryProductDetailsParams.newBuilder()
                .setProductList(Collections.singletonList(QueryProductDetailsParams.Product.newBuilder()
                        .setProductId(PLUS).setProductType(BillingClient.ProductType.SUBS).build()))
                .build();
        client.queryProductDetailsAsync(qs, (r, res) -> {
            if (r.getResponseCode() != BillingClient.BillingResponseCode.OK || res == null) return;
            for (ProductDetails d : res.getProductDetailsList()) if (PLUS.equals(d.getProductId())) plusProduct = d;
            listener.onAdFreeChanged(adFree());
        });
    }

    /** Play 에 산 기록을 다시 묻는다(앱을 열 때·앱으로 돌아올 때). 환불되면 기록이 사라지므로 광고가 다시 나온다 */
    void refresh() {
        if (!ready) return;
        // 구독(플러스)을 먼저 묻고, 이어서 광고 없애기를 묻는다. '구매 복원'이면 둘을 다 본 뒤 한 번만 알린다
        client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build(), (rs, subs) -> {
            boolean subsOk = rs.getResponseCode() == BillingClient.BillingResponseCode.OK && subs != null;
            if (subsOk) {
                boolean active = false, wait = false;
                for (Purchase p : subs) {
                    if (!p.getProducts().contains(PLUS)) continue;
                    if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) { active = true; acknowledge(p); savePlusToken(p); }
                    else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) wait = true;
                }
                plusPending = wait && !active;
                setPlus(active);
            }
            client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(), (r, list) -> {
                if (r.getResponseCode() != BillingClient.BillingResponseCode.OK || list == null) {
                    if (restoring) { restoring = false; listener.onMessage("Play 스토어에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요."); }
                    return;   // 인터넷이 없을 때 등은 적어 둔 상태를 그대로 쓴다
                }
                boolean owned = false, wait = false;
                for (Purchase p : list) {
                    if (!p.getProducts().contains(PRODUCT)) continue;
                    if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) { owned = true; acknowledge(p); }
                    else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) wait = true;
                }
                pending = wait && !owned;
                if (restoring) {
                    restoring = false;
                    boolean plusOn = subsOk && plus();
                    listener.onMessage(plusOn && owned ? "플러스 구독과 광고 없애기 구매를 찾았어요."
                            : plusOn ? "플러스 구독을 찾았어요."
                            : owned ? "구매를 찾았어요. 광고를 없앴어요."
                            : pending || plusPending ? "결제가 아직 끝나지 않았어요. 끝나면 적용돼요."
                            : "이 Google 계정으로 산 기록이 없어요. 산 계정으로 Play 스토어에 로그인했는지 확인해 주세요.");
                }
                set(owned);
            });
        });
    }

    /** '구매 복원': 다른 기기에서 샀거나 앱을 다시 깔았을 때 */
    void restore() {
        if (!ready) { listener.onMessage("Play 스토어에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요."); return; }
        restoring = true;
        refresh();
    }

    /** 구매 창을 연다(UI 스레드에서). uid 가 있으면 해시로 바꿔 Play 에 함께 넘긴다(부정 결제 확인·나중에 계정과 잇기용, 원래 값은 넘기지 않는다) */
    void buy(Activity a, String uid) {
        if (boughtAdFree()) { listener.onMessage("이미 광고를 없앴어요."); return; }
        if (pending) { listener.onMessage("결제가 아직 끝나지 않았어요. 끝나면 광고가 사라져요."); return; }
        List<ProductDetails.OneTimePurchaseOfferDetails> offers = offers();
        if (!ready || offers == null || offers.isEmpty()) {
            listener.onMessage("지금은 구매할 수 없어요. 인터넷 연결과 Play 스토어 로그인을 확인해 주세요.");
            if (ready) loadProduct();
            return;
        }
        BillingFlowParams.Builder b = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(BillingFlowParams.ProductDetailsParams.newBuilder()
                        .setProductDetails(product).setOfferToken(offers.get(0).getOfferToken()).build()));
        String h = hash(uid);
        if (h != null) b.setObfuscatedAccountId(h);
        BillingResult r = client.launchBillingFlow(a, b.build());
        if (r.getResponseCode() == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) restore();
        else if (r.getResponseCode() != BillingClient.BillingResponseCode.OK)
            listener.onMessage("구매 창을 열지 못했어요. 잠시 뒤에 다시 해 주세요.");
    }

    @Override
    public void onPurchasesUpdated(BillingResult r, List<Purchase> list) {
        int code = r.getResponseCode();
        if (code == BillingClient.BillingResponseCode.USER_CANCELED) return;
        if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) { restore(); return; }
        if (code != BillingClient.BillingResponseCode.OK || list == null) {
            listener.onMessage("결제를 마치지 못했어요. 결제되지 않았어요.");
            return;
        }
        for (Purchase p : list) {
            if (p.getProducts().contains(PLUS)) {
                if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                    acknowledge(p);
                    savePlusToken(p);
                    plusPending = false;
                    setPlus(true);
                    listener.onMessage("플러스를 시작했어요. 고마워요!");
                } else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                    plusPending = true;
                    listener.onMessage("결제가 끝나면 플러스가 시작돼요.");
                    listener.onAdFreeChanged(adFree());
                }
                continue;
            }
            if (!p.getProducts().contains(PRODUCT)) continue;
            if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                acknowledge(p);
                pending = false;
                set(true);
                listener.onMessage("광고를 없앴어요. 고마워요!");
            } else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                pending = true;
                listener.onMessage("결제가 끝나면 광고가 사라져요.");
                listener.onAdFreeChanged(adFree());
            }
        }
    }

    private void acknowledge(Purchase p) {
        if (p.isAcknowledged()) return;
        client.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(), r -> {});
    }

    private void set(boolean on) {
        if (on != boughtAdFree()) prefs.edit().putBoolean("adFree", on).apply();
        listener.onAdFreeChanged(adFree());
    }

    private void setPlus(boolean on) {
        if (on != plus()) prefs.edit().putBoolean("plus", on).apply();
        listener.onAdFreeChanged(adFree());
    }

    // ── 플러스 구독 ─────────────────────────────────────

    /** 기본 요금제(monthly·yearly)의 구매 혜택. 무료 체험 혜택이 있으면(받을 자격이 있을 때만 Play 가 준다) 그것을 고른다 */
    private ProductDetails.SubscriptionOfferDetails plusOffer(String plan) {
        ProductDetails d = plusProduct;
        if (d == null || d.getSubscriptionOfferDetails() == null) return null;
        ProductDetails.SubscriptionOfferDetails base = null, trial = null;
        for (ProductDetails.SubscriptionOfferDetails o : d.getSubscriptionOfferDetails()) {
            if (!plan.equals(o.getBasePlanId())) continue;
            if (o.getOfferId() == null) base = o;
            else if (trial == null && freeDays(o) > 0) trial = o;
        }
        return trial != null ? trial : base;
    }

    /** 혜택의 첫 단계가 0원이면 그 기간(일). 아니면 0 */
    private static int freeDays(ProductDetails.SubscriptionOfferDetails o) {
        List<ProductDetails.PricingPhase> ph = o.getPricingPhases().getPricingPhaseList();
        if (ph.isEmpty() || ph.get(0).getPriceAmountMicros() != 0) return 0;
        String p = ph.get(0).getBillingPeriod();   // P7D, P1W, P1M …
        try {
            int n = Integer.parseInt(p.replaceAll("[^0-9]", ""));
            return p.endsWith("D") ? n : p.endsWith("W") ? n * 7 : p.endsWith("M") ? n * 30 : n;
        } catch (Exception e) { return 0; }
    }

    /** 페이지에 넘길 가격 정보 JSON: {"monthly":{"price":"₩2,900","trialDays":7},"yearly":{…}}. 아직 모르면 빈 객체 */
    String plusPrices() {
        StringBuilder s = new StringBuilder("{");
        for (String plan : new String[]{MONTHLY, YEARLY}) {
            ProductDetails.SubscriptionOfferDetails o = plusOffer(plan);
            if (o == null) continue;
            List<ProductDetails.PricingPhase> ph = o.getPricingPhases().getPricingPhaseList();
            String price = ph.isEmpty() ? "" : ph.get(ph.size() - 1).getFormattedPrice();   // 마지막 단계 = 계속 내는 값
            if (s.length() > 1) s.append(',');
            s.append('"').append(plan).append("\":{\"price\":\"").append(price.replace("\"", ""))
                    .append("\",\"trialDays\":").append(freeDays(o)).append('}');
        }
        return s.append('}').toString();
    }

    /** 구독 창을 연다(UI 스레드에서). plan 은 monthly 또는 yearly */
    void buyPlus(Activity a, String uid, String plan) {
        if (plus()) { listener.onMessage("이미 플러스를 쓰고 있어요."); return; }
        if (plusPending) { listener.onMessage("결제가 아직 끝나지 않았어요. 끝나면 플러스가 시작돼요."); return; }
        ProductDetails.SubscriptionOfferDetails o = plusOffer(YEARLY.equals(plan) ? YEARLY : MONTHLY);
        if (!ready || o == null) {
            listener.onMessage("지금은 구독할 수 없어요. 인터넷 연결과 Play 스토어 로그인을 확인해 주세요.");
            if (ready) loadProduct();
            return;
        }
        BillingFlowParams.Builder b = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(BillingFlowParams.ProductDetailsParams.newBuilder()
                        .setProductDetails(plusProduct).setOfferToken(o.getOfferToken()).build()));
        String h = hash(uid);
        if (h != null) b.setObfuscatedAccountId(h);
        BillingResult r = client.launchBillingFlow(a, b.build());
        if (r.getResponseCode() == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) restore();
        else if (r.getResponseCode() != BillingClient.BillingResponseCode.OK)
            listener.onMessage("구독 창을 열지 못했어요. 잠시 뒤에 다시 해 주세요.");
    }

    private static String hash(String uid) {
        if (uid == null || uid.isEmpty()) return null;
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(("tango:" + uid).getBytes(StandardCharsets.UTF_8));
            StringBuilder s = new StringBuilder();
            for (byte x : d) s.append(String.format("%02x", x));
            return s.toString();   // 64자 (Play 한도 64자)
        } catch (Exception e) { return null; }
    }

    void end() { client.endConnection(); }
}
