package com.f7developer.orbitalfoundry;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;

import androidx.annotation.NonNull;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.play.core.review.ReviewInfo;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

import java.util.Collections;
import java.util.List;

/**
 * F7 Developer Native Android Plugin for Orbital Foundry: Starship Circuit
 * Provides Google Mobile Ads (Banner/Interstitial/Rewarded), Google Play Billing 7.x IAP,
 * Google Play In-App Review, Native Android Share Sheet, Haptics, and Safe Area WindowInsets.
 */
@CapacitorPlugin(name = "F7Native")
public class F7NativePlugin extends Plugin implements PurchasesUpdatedListener {

    private AdView bannerAdView;
    private FrameLayout bannerContainer;
    private InterstitialAd interstitialAd;
    private RewardedAd rewardedAd;
    private String lastInterstitialId = "";
    private String lastRewardedId = "";
    private boolean removeAdsOwned = false;

    private BillingClient billingClient;
    private PluginCall pendingPurchaseCall;
    private String pendingProductId = "remove_ads_499";

    @Override
    public void load() {
        super.load();
        initBilling();
    }

    private void initBilling() {
        Context ctx = getContext();
        if (ctx == null) return;
        billingClient = BillingClient.newBuilder(ctx)
            .setListener(this)
            .enablePendingPurchases(
                com.android.billingclient.api.PendingPurchasesParams.newBuilder()
                    .enableOneTimeProducts()
                    .build()
            )
            .build();
        billingClient.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(@NonNull BillingResult billingResult) {
                // Connected lazily; purchases queried on restore/purchase
            }

            @Override
            public void onBillingServiceDisconnected() {
                // Will reconnect when needed
            }
        });
    }

    @PluginMethod
    public void initializeAds(PluginCall call) {
        this.removeAdsOwned = call.getBoolean("removeAdsOwned", false);
        this.lastInterstitialId = call.getString("interstitialId", "");
        this.lastRewardedId = call.getString("rewardedId", "");

        Activity activity = getActivity();
        if (activity == null) {
            JSObject r = new JSObject();
            r.put("initialized", false);
            call.resolve(r);
            return;
        }
        activity.runOnUiThread(() -> {
            MobileAds.initialize(activity, initializationStatus -> {
                if (!removeAdsOwned && !lastInterstitialId.isEmpty()) {
                    preloadInterstitial(activity, lastInterstitialId);
                }
                if (!lastRewardedId.isEmpty()) {
                    preloadRewarded(activity, lastRewardedId);
                }
            });
            JSObject r = new JSObject();
            r.put("initialized", true);
            call.resolve(r);
        });
    }

    private void preloadInterstitial(Activity activity, String adUnitId) {
        if (adUnitId == null || adUnitId.isEmpty() || removeAdsOwned) return;
        AdRequest req = new AdRequest.Builder().build();
        InterstitialAd.load(activity, adUnitId, req, new InterstitialAdLoadCallback() {
            @Override
            public void onAdLoaded(@NonNull InterstitialAd ad) {
                interstitialAd = ad;
            }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError loadAdError) {
                interstitialAd = null;
            }
        });
    }

    private void preloadRewarded(Activity activity, String adUnitId) {
        if (adUnitId == null || adUnitId.isEmpty()) return;
        AdRequest req = new AdRequest.Builder().build();
        RewardedAd.load(activity, adUnitId, req, new RewardedAdLoadCallback() {
            @Override
            public void onAdLoaded(@NonNull RewardedAd ad) {
                rewardedAd = ad;
            }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError loadAdError) {
                rewardedAd = null;
            }
        });
    }

    @PluginMethod
    public void showBanner(PluginCall call) {
        if (removeAdsOwned) {
            JSObject r = new JSObject();
            r.put("visible", false);
            r.put("heightPx", 0);
            call.resolve(r);
            return;
        }
        String adUnitId = call.getString("bannerId", "");
        Activity activity = getActivity();
        if (activity == null || adUnitId == null || adUnitId.isEmpty()) {
            JSObject r = new JSObject();
            r.put("visible", false);
            r.put("heightPx", 0);
            call.resolve(r);
            return;
        }

        activity.runOnUiThread(() -> {
            try {
                ViewGroup rootView = activity.findViewById(android.R.id.content);
                int bottomInset = getBottomNavInsetPx(activity);
                if (bannerContainer == null) {
                    bannerContainer = new FrameLayout(activity);
                    FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.MATCH_PARENT,
                        FrameLayout.LayoutParams.WRAP_CONTENT,
                        Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL
                    );
                    lp.bottomMargin = bottomInset;
                    rootView.addView(bannerContainer, lp);
                } else {
                    FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) bannerContainer.getLayoutParams();
                    lp.bottomMargin = bottomInset;
                    bannerContainer.setLayoutParams(lp);
                    bannerContainer.setVisibility(View.VISIBLE);
                }

                if (bannerAdView == null) {
                    bannerAdView = new AdView(activity);
                    bannerAdView.setAdUnitId(adUnitId);
                    bannerAdView.setAdSize(AdSize.BANNER);
                    bannerContainer.addView(
                        bannerAdView,
                        new FrameLayout.LayoutParams(
                            FrameLayout.LayoutParams.WRAP_CONTENT,
                            FrameLayout.LayoutParams.WRAP_CONTENT,
                            Gravity.CENTER
                        )
                    );
                    bannerAdView.setAdListener(new AdListener() {});
                    bannerAdView.loadAd(new AdRequest.Builder().build());
                }

                float density = activity.getResources().getDisplayMetrics().density;
                int dpH = Math.max(50, AdSize.BANNER.getHeight());
                JSObject r = new JSObject();
                r.put("visible", true);
                r.put("heightPx", Math.round(dpH * density / Math.max(1f, density)));
                call.resolve(r);
            } catch (Exception e) {
                JSObject r = new JSObject();
                r.put("visible", false);
                r.put("heightPx", 0);
                call.resolve(r);
            }
        });
    }

    @PluginMethod
    public void hideBanner(PluginCall call) {
        Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> {
                if (bannerContainer != null) {
                    bannerContainer.setVisibility(View.GONE);
                }
            });
        }
        JSObject r = new JSObject();
        r.put("visible", false);
        call.resolve(r);
    }

    @PluginMethod
    public void showInterstitial(PluginCall call) {
        if (removeAdsOwned) {
            JSObject r = new JSObject();
            r.put("shown", false);
            call.resolve(r);
            return;
        }
        String adUnitId = call.getString("interstitialId", lastInterstitialId);
        Activity activity = getActivity();
        if (activity == null) {
            JSObject r = new JSObject();
            r.put("shown", false);
            call.resolve(r);
            return;
        }
        activity.runOnUiThread(() -> {
            if (interstitialAd != null) {
                InterstitialAd ad = interstitialAd;
                interstitialAd = null;
                ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                    @Override
                    public void onAdDismissedFullScreenContent() {
                        preloadInterstitial(activity, adUnitId);
                    }
                });
                ad.show(activity);
                JSObject r = new JSObject();
                r.put("shown", true);
                call.resolve(r);
            } else {
                preloadInterstitial(activity, adUnitId);
                JSObject r = new JSObject();
                r.put("shown", false);
                call.resolve(r);
            }
        });
    }

    @PluginMethod
    public void showRewarded(PluginCall call) {
        String adUnitId = call.getString("rewardedId", lastRewardedId);
        Activity activity = getActivity();
        if (activity == null) {
            JSObject r = new JSObject();
            r.put("rewarded", false);
            call.resolve(r);
            return;
        }
        activity.runOnUiThread(() -> {
            if (rewardedAd != null) {
                presentRewarded(activity, rewardedAd, adUnitId, call);
                rewardedAd = null;
            } else {
                AdRequest req = new AdRequest.Builder().build();
                RewardedAd.load(activity, adUnitId, req, new RewardedAdLoadCallback() {
                    @Override
                    public void onAdLoaded(@NonNull RewardedAd ad) {
                        presentRewarded(activity, ad, adUnitId, call);
                    }

                    @Override
                    public void onAdFailedToLoad(@NonNull LoadAdError loadAdError) {
                        JSObject r = new JSObject();
                        r.put("rewarded", false);
                        r.put("reason", "Rewarded telemetry currently unavailable.");
                        call.resolve(r);
                    }
                });
            }
        });
    }

    private void presentRewarded(Activity activity, RewardedAd ad, String adUnitId, PluginCall call) {
        final boolean[] earned = {false};
        ad.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override
            public void onAdDismissedFullScreenContent() {
                preloadRewarded(activity, adUnitId);
                JSObject r = new JSObject();
                r.put("rewarded", earned[0]);
                call.resolve(r);
            }
        });
        ad.show(activity, rewardItem -> earned[0] = true);
    }

    @PluginMethod
    public void purchaseRemoveAds(PluginCall call) {
        String productId = call.getString("productId", "remove_ads_499");
        this.pendingProductId = productId;
        Activity activity = getActivity();
        if (activity == null || billingClient == null || !billingClient.isReady()) {
            JSObject r = new JSObject();
            r.put("purchased", false);
            r.put("message", "Google Play Billing is connecting. Please retry in a moment.");
            call.resolve(r);
            initBilling();
            return;
        }

        QueryProductDetailsParams.Product product = QueryProductDetailsParams.Product.newBuilder()
            .setProductId(productId)
            .setProductType(BillingClient.ProductType.INAPP)
            .build();
        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
            .setProductList(Collections.singletonList(product))
            .build();

        pendingPurchaseCall = call;
        billingClient.queryProductDetailsAsync(params, (billingResult, list) -> {
            if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK || list.isEmpty()) {
                if (pendingPurchaseCall != null) {
                    JSObject r = new JSObject();
                    r.put("purchased", false);
                    r.put("message", "Remove Ads SKU (" + productId + ") unavailable outside Play Store testing track.");
                    pendingPurchaseCall.resolve(r);
                    pendingPurchaseCall = null;
                }
                return;
            }
            ProductDetails details = list.get(0);
            BillingFlowParams.ProductDetailsParams pdParams = BillingFlowParams.ProductDetailsParams.newBuilder()
                .setProductDetails(details)
                .build();
            BillingFlowParams flowParams = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(pdParams))
                .build();
            activity.runOnUiThread(() -> billingClient.launchBillingFlow(activity, flowParams));
        });
    }

    @Override
    public void onPurchasesUpdated(@NonNull BillingResult billingResult, List<Purchase> purchases) {
        if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null) {
            boolean owned = false;
            for (Purchase p : purchases) {
                if (p.getProducts().contains(pendingProductId) && p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                    owned = true;
                    if (!p.isAcknowledged()) {
                        AcknowledgePurchaseParams ack = AcknowledgePurchaseParams.newBuilder()
                            .setPurchaseToken(p.getPurchaseToken())
                            .build();
                        billingClient.acknowledgePurchase(ack, r -> {});
                    }
                }
            }
            if (owned) {
                removeAdsOwned = true;
                Activity a = getActivity();
                if (a != null && bannerContainer != null) {
                    a.runOnUiThread(() -> bannerContainer.setVisibility(View.GONE));
                }
            }
            if (pendingPurchaseCall != null) {
                JSObject r = new JSObject();
                r.put("purchased", owned);
                r.put("message", owned ? "Remove Ads activated!" : "Purchase pending confirmation.");
                pendingPurchaseCall.resolve(r);
                pendingPurchaseCall = null;
            }
        } else if (pendingPurchaseCall != null) {
            JSObject r = new JSObject();
            r.put("purchased", false);
            r.put("message", "Purchase cancelled.");
            pendingPurchaseCall.resolve(r);
            pendingPurchaseCall = null;
        }
    }

    @PluginMethod
    public void restorePurchases(PluginCall call) {
        String productId = call.getString("productId", "remove_ads_499");
        if (billingClient == null || !billingClient.isReady()) {
            JSObject r = new JSObject();
            r.put("purchased", removeAdsOwned);
            r.put("restored", removeAdsOwned);
            r.put("message", "Google Play Billing unavailable offline.");
            call.resolve(r);
            return;
        }
        QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
            .setProductType(BillingClient.ProductType.INAPP)
            .build();
        billingClient.queryPurchasesAsync(params, (billingResult, purchases) -> {
            boolean found = false;
            if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                for (Purchase p : purchases) {
                    if (p.getProducts().contains(productId) && p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                        found = true;
                    }
                }
            }
            if (found) {
                removeAdsOwned = true;
                Activity a = getActivity();
                if (a != null && bannerContainer != null) {
                    a.runOnUiThread(() -> bannerContainer.setVisibility(View.GONE));
                }
            }
            JSObject r = new JSObject();
            r.put("purchased", found);
            r.put("restored", found);
            r.put("message", found ? "Remove Ads purchase restored!" : "No previous Remove Ads purchase found.");
            call.resolve(r);
        });
    }

    @PluginMethod
    public void requestInAppReview(PluginCall call) {
        String fallbackUrl = call.getString("fallbackUrl", "https://play.google.com/store");
        Activity activity = getActivity();
        if (activity == null) {
            call.resolve(new JSObject().put("invoked", false));
            return;
        }
        ReviewManager manager = ReviewManagerFactory.create(activity);
        manager.requestReviewFlow().addOnCompleteListener(task -> {
            if (task.isSuccessful()) {
                ReviewInfo info = task.getResult();
                manager.launchReviewFlow(activity, info).addOnCompleteListener(flowTask -> {
                    JSObject r = new JSObject();
                    r.put("invoked", true);
                    call.resolve(r);
                });
            } else {
                try {
                    Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl));
                    activity.startActivity(i);
                } catch (Exception ignored) {}
                JSObject r = new JSObject();
                r.put("invoked", true);
                call.resolve(r);
            }
        });
    }

    @PluginMethod
    public void shareText(PluginCall call) {
        String title = call.getString("title", "Orbital Foundry");
        String text = call.getString("text", "");
        Activity activity = getActivity();
        if (activity == null) {
            call.resolve(new JSObject().put("shared", false));
            return;
        }
        Intent sendIntent = new Intent(Intent.ACTION_SEND);
        sendIntent.setType("text/plain");
        sendIntent.putExtra(Intent.EXTRA_SUBJECT, title);
        sendIntent.putExtra(Intent.EXTRA_TEXT, text);
        activity.startActivity(Intent.createChooser(sendIntent, title));
        JSObject r = new JSObject();
        r.put("shared", true);
        call.resolve(r);
    }

    @PluginMethod
    public void hapticTap(PluginCall call) {
        String style = call.getString("style", "light");
        Context ctx = getContext();
        if (ctx != null) {
            Vibrator v = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && v.hasVibrator()) {
                long ms = "heavy".equals(style) ? 26 : "medium".equals(style) ? 14 : 7;
                int amp = "heavy".equals(style) ? 210 : "medium".equals(style) ? 140 : 80;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(VibrationEffect.createOneShot(ms, amp));
                } else {
                    v.vibrate(ms);
                }
            }
        }
        call.resolve();
    }

    private int getBottomNavInsetPx(Activity activity) {
        WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(activity.getWindow().getDecorView());
        if (insets == null) return 0;
        Insets nav = insets.getInsets(WindowInsetsCompat.Type.systemBars());
        return nav.bottom;
    }

    @PluginMethod
    public void getSafeAreaInsets(PluginCall call) {
        Activity activity = getActivity();
        JSObject r = new JSObject();
        if (activity == null) {
            r.put("top", 0);
            r.put("bottom", 0);
            r.put("left", 0);
            r.put("right", 0);
            call.resolve(r);
            return;
        }
        float density = Math.max(1f, activity.getResources().getDisplayMetrics().density);
        WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(activity.getWindow().getDecorView());
        if (insets != null) {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            r.put("top", Math.round(bars.top / density));
            r.put("bottom", Math.round(bars.bottom / density));
            r.put("left", Math.round(bars.left / density));
            r.put("right", Math.round(bars.right / density));
        } else {
            r.put("top", 0);
            r.put("bottom", 0);
            r.put("left", 0);
            r.put("right", 0);
        }
        call.resolve(r);
    }
}
