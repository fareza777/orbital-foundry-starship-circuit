/**
 * Centralized F7 Developer Monetization, AdMob & IAP Configuration
 * Switch USE_TEST_ADS = false before final Google Play production upload after
 * replacing PROD_* IDs with live AdMob Console unit IDs.
 */

export const F7_CONFIG = {
  appName: 'Orbital Foundry: Starship Circuit',
  shortName: 'Orbital Foundry',
  packageId: 'com.f7developer.orbitalfoundry',
  versionName: '1.0.0',
  versionCode: 1,
  developerName: 'F7 Developer',
  supportEmail: 'support@f7developer.com',
  privacyPolicyUrl: 'https://f7developer.com/privacy/orbital-foundry',
  playStoreUrl: 'https://play.google.com/store/apps/details?id=com.f7developer.orbitalfoundry',
  shareText:
    'Engineering live internal spacecraft circuits in sunlit orbit! Try Orbital Foundry: Starship Circuit by F7 Developer:',
} as const;

export const IAP_CONFIG = {
  removeAdsProductId: 'remove_ads_499',
  removeAdsPriceUsd: '$4.99',
  removeAdsTitle: 'Remove Ads — Telemetry Pro Pass',
  removeAdsDesc:
    'Permanently removes all Banner and Interstitial advertisements across menus and mission debriefs while keeping optional Rewarded Telemetry boosts available.',
} as const;

export const ADS_CONFIG = {
  /** Keep true during development, QA, and closed testing (Google Play policy compliant) */
  USE_TEST_ADS: true,

  /** Minimum cooldown between natural-break interstitial ads (ms) */
  INTERSTITIAL_COOLDOWN_MS: 120_000,

  /** Official Google AdMob Test Ad Unit IDs (safe for all test devices & Play Review) */
  TEST_IDS: {
    APP_ID: 'ca-app-pub-3940256099942544~3347511713',
    BANNER: 'ca-app-pub-3940256099942544/6300978111',
    INTERSTITIAL: 'ca-app-pub-3940256099942544/1033173712',
    REWARDED: 'ca-app-pub-3940256099942544/5224354917',
  },

  /** Replace with live AdMob Console IDs for Google Play production release */
  PROD_IDS: {
    APP_ID: 'ca-app-pub-3940256099942544~3347511713',
    BANNER: 'ca-app-pub-3940256099942544/6300978111',
    INTERSTITIAL: 'ca-app-pub-3940256099942544/1033173712',
    REWARDED: 'ca-app-pub-3940256099942544/5224354917',
  },
} as const;

export function getActiveAdIds() {
  return ADS_CONFIG.USE_TEST_ADS ? ADS_CONFIG.TEST_IDS : ADS_CONFIG.PROD_IDS;
}
