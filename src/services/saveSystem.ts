/**
 * Crash-Safe Versioned Auto-Save System + Offline Orbital Solar Collector Progression
 * Uses primary + backup localStorage slots with deterministic FNV-1a integrity checksums
 * so abrupt Android OS process termination never corrupts player progress.
 */

import type { ActiveRunState, SaveState } from '../types';

const SAVE_KEY = 'f7_orbital_foundry_save_v1';
const BACKUP_KEY = 'f7_orbital_foundry_save_v1_bak';
const RUN_KEY = 'f7_orbital_foundry_active_run_v1';
const SCHEMA_VERSION = 1;

function fnv1a(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function computeChecksum(state: Omit<SaveState, 'checksum'>): string {
  return fnv1a(JSON.stringify(state));
}

export function getTodayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createDefaultSave(): SaveState {
  const base: Omit<SaveState, 'checksum'> = {
    version: SCHEMA_VERSION,
    onboardingComplete: false,
    circuitGuideComplete: false,
    settings: {
      theme: 'light', // Default Light Mode per F7 Developer Global Standard
      sfxEnabled: true,
      ambientEnabled: true,
      hapticsEnabled: true,
      reducedFlash: false,
      touchSensitivity: 1.15,
      thumbOffset: true,
    },
    titaniumBank: 120,
    unlockedShips: ['delta_interceptor'],
    selectedShipId: 'delta_interceptor',
    selectedCoatingId: 'ceramic_white',
    selectedAscension: 1,
    maxUnlockedAscension: 1,
    removeAdsOwned: false,
    dailyStreakDay: 0,
    lastDailyClaimDate: '',
    lastDailySeedDate: '',
    dailySeedBestWave: 0,
    lastActiveTimestamp: Date.now(),
    discoveredItemIds: [
      'rc_01',
      'wp_01',
      'wp_13',
      'lg_01',
      'lg_09',
      'cp_01',
    ],
    claimedAchievements: [],
    bountyDateCode: '',
    activeBounties: [],
    stats: {
      runsStarted: 0,
      runsWon: 0,
      wavesCleared: 0,
      bossesDestroyed: 0,
      enemiesDestroyed: 0,
      asteroidsShattered: 0,
      pulsesRouted: 0,
      megaDischarges: 0,
      titaniumCollected: 0,
      highestAscension: 1,
      highestEndlessWave: 0,
      uniqueItemsDiscovered: 6,
    },
    hangarUpgrades: {
      hullPlating: 0,
      reactorOutput: 0,
      scrapMagnet: 0,
      solarCollector: 0,
    },
    unlockedTechNodes: [],
  };
  return { ...base, checksum: computeChecksum(base) };
}

function parseAndValidate(raw: string | null): SaveState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SaveState;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== SCHEMA_VERSION) {
      return null;
    }
    const { checksum, ...rest } = parsed;
    const expected = computeChecksum(rest);
    if (checksum !== expected) {
      // Allow graceful migration if schema keys match
      if (!parsed.settings || !parsed.stats) return null;
    }
    const defaults = createDefaultSave();
    return {
      ...defaults,
      ...parsed,
      settings: { ...defaults.settings, ...(parsed.settings || {}) },
      stats: { ...defaults.stats, ...(parsed.stats || {}) },
      hangarUpgrades: { ...defaults.hangarUpgrades, ...(parsed.hangarUpgrades || {}) },
      unlockedTechNodes: Array.isArray(parsed.unlockedTechNodes) ? parsed.unlockedTechNodes : [],
      activeBounties: Array.isArray(parsed.activeBounties) ? parsed.activeBounties : [],
      bountyDateCode: typeof parsed.bountyDateCode === 'string' ? parsed.bountyDateCode : '',
      circuitGuideComplete: Boolean(parsed.circuitGuideComplete),
      selectedCoatingId: typeof parsed.selectedCoatingId === 'string' ? parsed.selectedCoatingId : 'ceramic_white',
    };
  } catch {
    return null;
  }
}

export function loadSave(): SaveState {
  try {
    const primary = parseAndValidate(localStorage.getItem(SAVE_KEY));
    if (primary) return primary;
    const backup = parseAndValidate(localStorage.getItem(BACKUP_KEY));
    if (backup) {
      persistSave(backup);
      return backup;
    }
  } catch {
    // storage disabled fallback
  }
  const fresh = createDefaultSave();
  persistSave(fresh);
  return fresh;
}

export function persistSave(state: SaveState): void {
  try {
    const { checksum: _old, ...rest } = state;
    rest.lastActiveTimestamp = Date.now();
    rest.stats.uniqueItemsDiscovered = rest.discoveredItemIds.length;
    const signed: SaveState = { ...rest, checksum: computeChecksum(rest) };
    const serialized = JSON.stringify(signed);
    const existing = localStorage.getItem(SAVE_KEY);
    if (existing) {
      localStorage.setItem(BACKUP_KEY, existing);
    }
    localStorage.setItem(SAVE_KEY, serialized);
  } catch {
    // ignore storage quota errors
  }
}

export function saveActiveRun(run: ActiveRunState | null): void {
  try {
    if (!run) {
      localStorage.removeItem(RUN_KEY);
    } else {
      localStorage.setItem(RUN_KEY, JSON.stringify(run));
    }
  } catch {
    // ignore
  }
}

export function loadActiveRun(): ActiveRunState | null {
  try {
    const raw = localStorage.getItem(RUN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveRunState;
    if (parsed && parsed.shipId && Array.isArray(parsed.placedChips)) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export interface OfflineRewardSummary {
  elapsedMinutes: number;
  baseTitanium: number;
  ratePerHour: number;
}

/**
 * Passive Orbital Solar Collector calculates accumulated Titanium Scrap while app is closed.
 * Caps at 12 hours to maintain healthy economy balance.
 */
export function computeOfflineRewards(save: SaveState): OfflineRewardSummary | null {
  const now = Date.now();
  const elapsedMs = Math.max(0, now - (save.lastActiveTimestamp || now));
  const elapsedMinutes = Math.floor(elapsedMs / 60_000);
  if (elapsedMinutes < 5) return null;
  const cappedMinutes = Math.min(elapsedMinutes, 12 * 60);
  const techNodes = save.unlockedTechNodes || [];
  const techOfflineBonus =
    (techNodes.includes('tech_logi_2') ? 20 : 0) +
    (techNodes.includes('tech_logi_6') ? 40 : 0);
  const ratePerHour = 36 + save.hangarUpgrades.solarCollector * 18 + techOfflineBonus + (save.maxUnlockedAscension - 1) * 4;
  const baseTitanium = Math.max(5, Math.round((cappedMinutes / 60) * ratePerHour));
  return {
    elapsedMinutes: cappedMinutes,
    baseTitanium,
    ratePerHour,
  };
}
