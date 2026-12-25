/**
 * Unified F7 Developer Native Android + Web Bridge
 * Talks directly to F7NativePlugin.kt via Capacitor on Android (Google Mobile Ads SDK,
 * Google Play Billing 7.x, Play In-App Review, Native Share Intent, Haptics, Safe Area Insets),
 * with clean, zero-error simulation fallbacks for desktop/mobile web preview.
 */

import { Capacitor, registerPlugin } from '@capacitor/core';
import { ADS_CONFIG, F7_CONFIG, IAP_CONFIG, getActiveAdIds } from '../config/adsConfig';

export interface RewardedResult {
  rewarded: boolean;
  reason?: string;
}

export interface PurchaseResult {
  purchased: boolean;
  restored?: boolean;
  message?: string;
}

interface F7NativePluginInterface {
  initializeAds(opts: {
    bannerId: string;
    interstitialId: string;
    rewardedId: string;
    removeAdsOwned: boolean;
  }): Promise<{ initialized: boolean }>;
  showBanner(opts: { bannerId: string }): Promise<{ visible: boolean; heightPx: number }>;
  hideBanner(): Promise<{ visible: boolean }>;
  showInterstitial(opts: { interstitialId: string }): Promise<{ shown: boolean }>;
  showRewarded(opts: { rewardedId: string; placement: string }): Promise<RewardedResult>;
  purchaseRemoveAds(opts: { productId: string }): Promise<PurchaseResult>;
  restorePurchases(opts: { productId: string }): Promise<PurchaseResult>;
  requestInAppReview(opts: { fallbackUrl: string }): Promise<{ invoked: boolean }>;
  shareText(opts: { title: string; text: string; url: string }): Promise<{ shared: boolean }>;
  hapticTap(opts: { style: 'light' | 'medium' | 'heavy' }): Promise<void>;
  getSafeAreaInsets(): Promise<{ top: number; bottom: number; left: number; right: number }>;
}

const F7Native = registerPlugin<F7NativePluginInterface>('F7Native');

class F7NativeBridge {
  readonly isAndroidNative = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  private removeAdsOwned = false;
  private bannerVisible = false;
  private lastInterstitialAt = 0;
  private hapticsEnabled = true;

  setHapticsEnabled(enabled: boolean) {
    this.hapticsEnabled = enabled;
  }

  setRemoveAdsOwned(owned: boolean) {
    this.removeAdsOwned = owned;
    if (owned) {
      void this.hideBanner();
    }
  }

  async init(removeAdsOwned: boolean): Promise<void> {
    this.removeAdsOwned = removeAdsOwned;
    const ids = getActiveAdIds();
    if (this.isAndroidNative) {
      try {
        await F7Native.initializeAds({
          bannerId: ids.BANNER,
          interstitialId: ids.INTERSTITIAL,
          rewardedId: ids.REWARDED,
          removeAdsOwned,
        });
        const insets = await F7Native.getSafeAreaInsets();
        document.documentElement.style.setProperty('--sat', `${insets.top}px`);
        document.documentElement.style.setProperty('--sab', `${insets.bottom}px`);
        document.documentElement.style.setProperty('--sal', `${insets.left}px`);
        document.documentElement.style.setProperty('--sar', `${insets.right}px`);
      } catch (err) {
        console.warn('[F7Native] init fallback:', err);
      }
    }
  }

  async showBanner(): Promise<number> {
    if (this.removeAdsOwned) {
      document.documentElement.style.setProperty('--banner-h', '0px');
      this.bannerVisible = false;
      return 0;
    }
    this.bannerVisible = true;
    const ids = getActiveAdIds();
    if (this.isAndroidNative) {
      try {
        const res = await F7Native.showBanner({ bannerId: ids.BANNER });
        const px = res.visible ? Math.max(52, res.heightPx || 54) : 0;
        document.documentElement.style.setProperty('--banner-h', `${px}px`);
        return px;
      } catch {
        document.documentElement.style.setProperty('--banner-h', '0px');
        return 0;
      }
    }
    // Web preview reserves safe-area slot for policy-compliant test banner strip
    document.documentElement.style.setProperty('--banner-h', '52px');
    return 52;
  }

  async hideBanner(): Promise<void> {
    this.bannerVisible = false;
    document.documentElement.style.setProperty('--banner-h', '0px');
    if (this.isAndroidNative) {
      try {
        await F7Native.hideBanner();
      } catch {
        // ignore
      }
    }
  }

  isBannerVisible(): boolean {
    return this.bannerVisible && !this.removeAdsOwned;
  }

  async showInterstitialNaturalBreak(): Promise<boolean> {
    if (this.removeAdsOwned) return false;
    const now = Date.now();
    if (now - this.lastInterstitialAt < ADS_CONFIG.INTERSTITIAL_COOLDOWN_MS) {
      return false;
    }
    this.lastInterstitialAt = now;
    const ids = getActiveAdIds();
    if (this.isAndroidNative) {
      try {
        const res = await F7Native.showInterstitial({ interstitialId: ids.INTERSTITIAL });
        return res.shown;
      } catch {
        return false;
      }
    }
    return false;
  }

  /**
   * 100% opt-in Rewarded Ad (preserved even when Remove Ads is purchased, per F7 standard).
   * In Web preview, presents an authentic 2.2-second telemetry sponsorship countdown modal.
   */
  async showRewarded(placement: string): Promise<RewardedResult> {
    const ids = getActiveAdIds();
    if (this.isAndroidNative) {
      try {
        return await F7Native.showRewarded({ rewardedId: ids.REWARDED, placement });
      } catch {
        return { rewarded: false, reason: 'Ad unavailable right now. Please try again shortly.' };
      }
    }
    // Web preview opt-in simulation modal
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'f7-modal-backdrop';
      overlay.innerHTML = `
        <div class="f7-modal-card hw-panel" style="max-width:340px;text-align:center;">
          <div class="hw-kicker">OPTIONAL REWARDED TELEMETRY</div>
          <h3 class="hw-title" style="margin:6px 0 8px;">Receiving Orbital Boost</h3>
          <p class="justified-copy" style="font-size:13px;opacity:.88;margin-bottom:14px;">
            Previewing Google AdMob Test Rewarded placement (<strong>${placement}</strong>). On Android devices this runs live Google Mobile Ads SDK.
          </p>
          <div class="meter-track" style="height:14px;margin:0 0 12px;">
            <div class="meter-fill cyan" id="f7-rew-bar" style="width:0%;transition:width 0.1s linear;"></div>
          </div>
          <div id="f7-rew-sec" style="font-family:var(--font-mono);font-size:12px;margin-bottom:12px;">Transmitting... 2s</div>
          <button class="hw-btn light" id="f7-rew-cancel" style="width:100%;">Cancel</button>
        </div>
      `;
      document.body.appendChild(overlay);
      let elapsed = 0;
      const total = 1800;
      const bar = overlay.querySelector('#f7-rew-bar') as HTMLElement;
      const sec = overlay.querySelector('#f7-rew-sec') as HTMLElement;
      const cancelBtn = overlay.querySelector('#f7-rew-cancel') as HTMLButtonElement;
      const timer = window.setInterval(() => {
        elapsed += 100;
        const pct = Math.min(100, (elapsed / total) * 100);
        if (bar) bar.style.width = `${pct}%`;
        if (sec) sec.textContent = pct >= 100 ? 'Reward Verified!' : `Transmitting... ${Math.ceil((total - elapsed) / 1000)}s`;
        if (elapsed >= total) {
          window.clearInterval(timer);
          overlay.remove();
          resolve({ rewarded: true });
        }
      }, 100);
      cancelBtn.onclick = () => {
        window.clearInterval(timer);
        overlay.remove();
        resolve({ rewarded: false, reason: 'Cancelled before completion.' });
      };
    });
  }

  async purchaseRemoveAds(): Promise<PurchaseResult> {
    if (this.isAndroidNative) {
      try {
        const res = await F7Native.purchaseRemoveAds({ productId: IAP_CONFIG.removeAdsProductId });
        if (res.purchased) this.setRemoveAdsOwned(true);
        return res;
      } catch (err) {
        return { purchased: false, message: `Google Play Billing error: ${String(err)}` };
      }
    }
    this.setRemoveAdsOwned(true);
    return {
      purchased: true,
      message: 'Remove Ads ($4.99) activated in preview mode. Banner & Interstitial ads disabled.',
    };
  }

  async restorePurchases(): Promise<PurchaseResult> {
    if (this.isAndroidNative) {
      try {
        const res = await F7Native.restorePurchases({ productId: IAP_CONFIG.removeAdsProductId });
        if (res.purchased) this.setRemoveAdsOwned(true);
        return res;
      } catch (err) {
        return { purchased: false, restored: false, message: `Restore failed: ${String(err)}` };
      }
    }
    return {
      purchased: this.removeAdsOwned,
      restored: this.removeAdsOwned,
      message: this.removeAdsOwned
        ? 'Remove Ads license verified and restored.'
        : 'No prior Google Play purchases found on this account.',
    };
  }

  async rateApp(): Promise<void> {
    if (this.isAndroidNative) {
      try {
        await F7Native.requestInAppReview({ fallbackUrl: F7_CONFIG.playStoreUrl });
        return;
      } catch {
        // fallback below
      }
    }
    window.open(F7_CONFIG.playStoreUrl, '_blank', 'noopener,noreferrer');
  }

  async shareApp(customNote?: string): Promise<boolean> {
    const text = customNote ? `${customNote}\n${F7_CONFIG.playStoreUrl}` : `${F7_CONFIG.shareText} ${F7_CONFIG.playStoreUrl}`;
    if (this.isAndroidNative) {
      try {
        const res = await F7Native.shareText({
          title: F7_CONFIG.appName,
          text,
          url: F7_CONFIG.playStoreUrl,
        });
        return res.shared;
      } catch {
        return false;
      }
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: F7_CONFIG.appName, text, url: F7_CONFIG.playStoreUrl });
        return true;
      } catch {
        return false;
      }
    }
    if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  haptic(style: 'light' | 'medium' | 'heavy' = 'light') {
    if (!this.hapticsEnabled) return;
    if (this.isAndroidNative) {
      void F7Native.hapticTap({ style }).catch(() => {});
      return;
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      const ms = style === 'heavy' ? 28 : style === 'medium' ? 14 : 7;
      try {
        navigator.vibrate(ms);
      } catch {
        // ignore
      }
    }
  }
}

export const nativeBridge = new F7NativeBridge();
