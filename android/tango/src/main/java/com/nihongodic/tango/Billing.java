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
 * 광고 없애기 (Google Play 결제, 한 번 사면 평생).
 * - 상품: Play Console → 수익 창출 → 일회성 상품 ID {@link #PRODUCT} (소모하지 않는 상품, 한 번만 산다)
 * - 이 기기에서만 확인한다(서버 없음). 같은 Google 계정으로 Play 스토어에 로그인한 다른 기기에서는 '구매 복원'으로 되찾는다
 * - 산 기록은 SharedPreferences "billing"의 adFree 에 적어 두고 앱을 열 때 바로 광고를 끈다.
 *   그 뒤 Play 에 다시 물어 환불·취소된 구매(기록이 사라짐)면 광고를 되살린다
 * - 결제 보류(편의점 결제 등)는 끝날 때까지 광고를 끄지 않는다. 결제가 끝나면 3일 안에 확인(acknowledge)해야 Play 가 자동 환불하지 않는다
 */
class Billing implements PurchasesUpdatedListener {
    static final String PRODUCT = "remove_ads";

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

    /** 마지막으로 확인한 상태. Play 에 물어보기 전에도 바로 쓸 수 있다 */
    boolean adFree() { return prefs.getBoolean("adFree", false); }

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
    }

    /** Play 에 산 기록을 다시 묻는다(앱을 열 때·앱으로 돌아올 때). 환불되면 기록이 사라지므로 광고가 다시 나온다 */
    void refresh() {
        if (!ready) return;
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
                listener.onMessage(owned ? "구매를 찾았어요. 광고를 없앴어요."
                        : pending ? "결제가 아직 끝나지 않았어요. 끝나면 광고가 사라져요."
                        : "이 Google 계정으로 산 기록이 없어요. 산 계정으로 Play 스토어에 로그인했는지 확인해 주세요.");
            }
            set(owned);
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
        if (adFree()) { listener.onMessage("이미 광고를 없앴어요."); return; }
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
        if (on != adFree()) prefs.edit().putBoolean("adFree", on).apply();
        listener.onAdFreeChanged(on);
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
