/**
 * Orbital Foundry: Starship Circuit — AAA v3 Complete Portrait Cockpit UI Controller
 * Includes ALL P1 + P2 + P3 Flagship Upgrades:
 *  - Interactive WebGL2 PBR Tilt Ship Showcase + 5x5 Mini Schematic Blueprint in Hangar
 *  - Mechanical Aerospace Bulkhead Hatch Transition (Combat <-> Circuit Bay)
 *  - Active Tactical Switch (`SURGE / VENT`) + Redline Overdrive + Boss Pylons HUD in Combat
 *  - Boss Telemetry Relic Draft Modal (pick 1 of 3 free rule-changing golden relics after Boss!)
 *  - Chip Fusion Upgrade right inside Foundry Bench (`Lv.1 -> Lv.2 -> Lv.3`)
 *  - Shareable "Starship Blueprint Card" PNG Export on Victory/Debrief screen
 *  - Full F7 Developer Global Standards (Dual Splash, Light/Dark, 252 Manual, 16 Patches, Daily/Offline, AdMob, $4.99 IAP)
 */

import { F7_CONFIG, IAP_CONFIG } from '../config/adsConfig';
import {
  CATEGORY_LABELS,
  ITEMS_BY_ID,
  ITEMS_CATALOG,
  SYNERGY_INFO,
  getCatalogCounts,
} from '../data/itemsCatalog';
import {
  ACHIEVEMENTS,
  BOSS_RELICS,
  DAILY_REWARDS,
  ORBIT_ROUTES,
  SHIP_FRAMES,
  SHIPS_BY_ID,
  getAscensionModifier,
  getDailyTelemetrySeed,
  mulberry32,
} from '../data/shipsAndModes';
import { OrbitalCombatEngine, type CombatHudSnapshot, type CombatWaveResult } from '../engine/combatEngine';
import { HangarShipPreviewGL, pbrRenderer } from '../engine/webglRenderer';
import { foleyAudio } from '../services/audioEngine';
import { nativeBridge } from '../services/nativeBridge';
import {
  computeOfflineRewards,
  getTodayIsoDate,
  loadActiveRun,
  loadSave,
  persistSave,
  saveActiveRun,
  type OfflineRewardSummary,
} from '../services/saveSystem';
import type { ActiveRunState, GameMode, ItemCategory, OrbitRouteId, PlacedChip, SaveState } from '../types';
import { generateBlueprintCardBlob, type BlueprintSnapshot } from './blueprintCard';
import { CircuitBayController, chipAtlasBgPos, patchAtlasBgPos } from './circuitBayUI';
import { runDualSplashSequence } from './splashController';

type ViewName =
  | 'hangar'
  | 'combat'
  | 'circuit'
  | 'debrief'
  | 'manual'
  | 'achievements'
  | 'settings'
  | 'about';

export class OrbitalFoundryApp {
  private root: HTMLElement;
  private screenEl!: HTMLElement;
  private bannerEl!: HTMLElement;
  private hatchEl!: HTMLElement;

  private save: SaveState;
  private activeRun: ActiveRunState | null = null;
  private currentView: ViewName = 'hangar';
  private combatEngine: OrbitalCombatEngine | null = null;
  private circuitBay: CircuitBayController | null = null;
  private hangarPreviewGL: HangarShipPreviewGL | null = null;

  private lastDebrief: {
    outcome: 'victory' | 'defeat';
    waveReached: number;
    metaTitaniumEarned: number;
    enemiesDefeated: number;
    bossesDefeated: number;
    pulsesRouted: number;
    megaDischarges: number;
    mode: GameMode;
    ascensionUnlocked: boolean;
    blueprint: BlueprintSnapshot;
  } | null = null;

  private manualFilter: ItemCategory | 'all' = 'all';
  private manualSearch = '';
  private onboardingStep = 0;

  constructor(root: HTMLElement) {
    this.root = root;
    this.save = loadSave();
    this.activeRun = loadActiveRun();
    if (this.activeRun) {
      this.activeRun.bossRelicIds = this.activeRun.bossRelicIds || [];
      this.activeRun.selectedRoute = this.activeRun.selectedRoute || 'standard';
      this.activeRun.routeChoices = this.activeRun.routeChoices || ['asteroid_belt', 'drone_convoy'];
    }
    this.applyTheme(this.save.settings.theme);
    foleyAudio.configure(this.save.settings.sfxEnabled, this.save.settings.ambientEnabled);
    nativeBridge.setHapticsEnabled(this.save.settings.hapticsEnabled);
  }

  async boot(): Promise<void> {
    this.root.innerHTML = `
      <div class="app-shell">
        <div class="screen-frame" id="screen-frame"></div>
        <div class="ad-banner-slot hidden" id="ad-banner-slot">
          <span>ADMOB BANNER SAFE-AREA (TEST UNIT)</span>
        </div>
        <div class="hatch-overlay" id="hatch-overlay">
          <div class="hatch-door top"><span class="hatch-stencil">ORBITAL FOUNDRY // AVIONICS BULKHEAD</span></div>
          <div class="hatch-door bottom"><span class="hatch-stencil">DEPRESSURIZING DECK LOCK</span></div>
        </div>
      </div>
    `;
    this.screenEl = this.root.querySelector('#screen-frame')!;
    this.bannerEl = this.root.querySelector('#ad-banner-slot')!;
    this.hatchEl = this.root.querySelector('#hatch-overlay')!;

    window.addEventListener('pointerdown', () => foleyAudio.unlock(), { once: true });

    const preload = Promise.all([
      pbrRenderer.preloadAll(),
      nativeBridge.init(this.save.removeAdsOwned),
    ]).then(() => {});

    await runDualSplashSequence(this.root, preload);

    this.navigate('hangar');

    if (!this.save.onboardingComplete) {
      this.openOnboardingModal();
    } else {
      const offline = computeOfflineRewards(this.save);
      if (offline) {
        this.openOfflineCollectorModal(offline);
      } else if (this.isDailyRewardReady()) {
        this.openDailyRewardsModal();
      }
    }
    persistSave(this.save);
  }

  private applyTheme(theme: 'light' | 'dark') {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#070D18' : '#CFE2F5');
    }
    this.combatEngine?.setTheme(theme);
  }

  private showToast(msg: string) {
    const existing = document.querySelector('.toast-banner');
    if (existing) existing.remove();
    const el = document.createElement('div');
    el.className = 'toast-banner';
    el.textContent = msg;
    document.body.appendChild(el);
    window.setTimeout(() => el.remove(), 2600);
  }

  /** Crisp 280ms mechanical ceramic bulkhead hatch wipe between Combat & Avionics Bay */
  private navigateWithHatch(target: ViewName) {
    if (this.save.settings.reducedFlash) {
      this.navigate(target);
      return;
    }
    foleyAudio.playHatchTransition();
    this.hatchEl.classList.add('closed');
    window.setTimeout(() => {
      this.navigate(target);
      window.setTimeout(() => {
        this.hatchEl.classList.remove('closed');
      }, 60);
    }, 175);
  }

  private syncBannerForView(view: ViewName) {
    const allowBanner =
      !this.save.removeAdsOwned &&
      (view === 'hangar' || view === 'manual' || view === 'achievements' || view === 'settings' || view === 'about');
    if (allowBanner) {
      void nativeBridge.showBanner().then((h) => {
        if (nativeBridge.isAndroidNative) {
          this.bannerEl.classList.add('hidden');
        } else if (h > 0) {
          this.bannerEl.classList.remove('hidden');
        }
      });
    } else {
      void nativeBridge.hideBanner();
      this.bannerEl.classList.add('hidden');
    }
  }

  private teardownActiveControllers() {
    if (this.combatEngine) {
      this.combatEngine.destroy();
      this.combatEngine = null;
    }
    if (this.circuitBay) {
      this.circuitBay.destroy();
      this.circuitBay = null;
    }
    if (this.hangarPreviewGL) {
      this.hangarPreviewGL.destroy();
      this.hangarPreviewGL = null;
    }
  }

  private navigate(view: ViewName) {
    this.teardownActiveControllers();
    this.currentView = view;
    this.syncBannerForView(view);
    this.screenEl.style.padding =
      view === 'combat'
        ? '0'
        : 'calc(var(--sat) + 8px) calc(var(--sar) + 10px) calc(var(--sab) + var(--banner-h) + 8px) calc(var(--sal) + 10px)';

    switch (view) {
      case 'hangar':
        this.renderHangar();
        break;
      case 'combat':
        this.renderCombat();
        break;
      case 'circuit':
        this.renderCircuitBay();
        break;
      case 'debrief':
        this.renderDebrief();
        break;
      case 'manual':
        this.renderManual();
        break;
      case 'achievements':
        this.renderAchievements();
        break;
      case 'settings':
        this.renderSettings();
        break;
      case 'about':
        this.renderAbout();
        break;
    }
  }

  private isDailyRewardReady(): boolean {
    return this.save.lastDailyClaimDate !== getTodayIsoDate();
  }

  private getClaimableAchievementCount(): number {
    return ACHIEVEMENTS.filter(
      (a) => !this.save.claimedAchievements.includes(a.id) && this.save.stats[a.statKey] >= a.target
    ).length;
  }

  // ===========================================================================
  // HANGAR FOUNDRY — INTERACTIVE WEBGL2 TILT SHOWCASE + 5x5 MINI SCHEMATIC!
  // ===========================================================================

  private renderHangar() {
    const ship = SHIPS_BY_ID[this.save.selectedShipId] || SHIP_FRAMES[0];
    const unlocked = this.save.unlockedShips.includes(ship.id);
    const asc = getAscensionModifier(this.save.selectedAscension);
    const dailySeed = getDailyTelemetrySeed();
    const dailyReady = this.isDailyRewardReady();
    const achReady = this.getClaimableAchievementCount();
    const upg = this.save.hangarUpgrades;
    const upgCost = (lv: number) => 55 + lv * 65;

    const miniGridHtml = ship.layout
      .map((s) => {
        const cls =
          s.kind === 'blocked'
            ? 'mg-cell blk'
            : s.kind === 'reactor_bay'
              ? 'mg-cell core'
              : s.kind === 'weapon_hardpoint'
                ? 'mg-cell pod'
                : 'mg-cell';
        return `<span class="${cls}"></span>`;
      })
      .join('');

    this.screenEl.innerHTML = `
      <div class="hangar-bg"></div>
      <div style="position:relative;z-index:2;display:flex;flex-direction:column;height:100%;min-height:0;gap:6px;">
        <!-- TOP TELEMETRY BAR -->
        <div class="topbar">
          <div style="display:flex;align-items:center;gap:8px;">
            <img src="./assets/brand/app_icon_192.png" alt="Icon" style="width:34px;height:34px;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,0.38);" />
            <div>
              <div class="hw-kicker" style="line-height:1;">ORBITAL FOUNDRY</div>
              <div style="font-family:var(--font-display);font-size:13.5px;font-weight:700;letter-spacing:0.06em;">STARSHIP CIRCUIT</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <div class="currency-pill" title="Orbital Titanium Bank">
              <img src="./assets/sprites/pickup_titanium.png" alt="Ti" />
              <span>${this.save.titaniumBank}</span>
            </div>
            <button class="hw-btn sm ${dailyReady ? 'primary' : ''}" id="btn-daily-modal">
              ${dailyReady ? 'DAILY ★' : 'DAILY'}
            </button>
          </div>
        </div>

        <div class="screen-scroll" style="display:flex;flex-direction:column;gap:6px;">
          <!-- SPACECRAFT SHOWCASE WITH LIVE WEBGL2 TILT + 5x5 CHASSIS BLUEPRINT -->
          <div class="hw-panel compact">
            <div class="ship-showcase">
              <div class="ship-preview-box" title="Drag to tilt sunlit Normal-Map glints">
                <canvas id="hangar-gl-ship" width="224" height="224" style="width:104px;height:104px;cursor:grab;position:relative;z-index:2;"></canvas>
                <span style="position:absolute;bottom:3px;right:5px;font-family:var(--font-mono);font-size:7.5px;color:#7dd3fc;opacity:0.8;z-index:3;">TILT 3D</span>
              </div>
              <div style="flex:1;min-width:0;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                  <div>
                    <div class="hw-kicker">${ship.designation}</div>
                    <h2 class="hw-title" style="font-size:15.5px;margin:1px 0 3px;">${ship.name}</h2>
                  </div>
                  <div class="hangar-mini-grid" title="Internal 5x5 Circuit Layout (Amber=CORE +25%, Orange=POD +35%)">${miniGridHtml}</div>
                </div>
                <p class="justified-copy" style="font-size:11px;margin-bottom:4px;">${ship.description}</p>
                <div style="display:flex;gap:8px;font-family:var(--font-mono);font-size:9.5px;font-weight:700;">
                  <span>HULL ${ship.baseHull + upg.hullPlating * 18}</span>
                  <span>SHD ${ship.baseShield}</span>
                  <span>SPD ${Math.round(ship.baseSpeed * 100)}%</span>
                </div>
              </div>
            </div>
            <div style="font-size:10px;padding:4px 6px;border-radius:5px;background:var(--bg-recess);color:var(--ink-secondary);margin-bottom:5px;">
              <strong>${ship.passiveTitle}:</strong> ${ship.passiveDesc}
            </div>
            <div class="ship-selector-strip">
              ${SHIP_FRAMES.map((s) => {
                const isOwn = this.save.unlockedShips.includes(s.id);
                return `
                  <button class="ship-tab ${s.id === ship.id ? 'active' : ''} ${!isOwn ? 'locked' : ''}" data-ship="${s.id}" title="${s.name}">
                    <img src="./assets/sprites/${s.spriteKey}.png" alt="${s.name}" />
                    <span style="font-family:var(--font-mono);font-size:8px;font-weight:700;">${isOwn ? s.designation.slice(0, 5) : `${s.unlockCost}T`}</span>
                  </button>
                `;
              }).join('')}
            </div>
            ${
              !unlocked
                ? `
              <button class="hw-btn primary" id="btn-unlock-ship" style="width:100%;margin-top:6px;" ${this.save.titaniumBank < ship.unlockCost ? 'disabled' : ''}>
                FABRICATE ${ship.name.toUpperCase()} (${ship.unlockCost} TITANIUM)
              </button>
            `
                : ''
            }
          </div>

          <!-- ORBIT THREAT LEVEL (ASCENSION 1-20) & LAUNCH MODES -->
          <div class="hw-panel compact">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
              <div>
                <div class="hw-kicker">ORBIT THREAT ASCENSION (1–20)</div>
                <div style="font-size:12px;font-weight:800;">${asc.title} <span style="font-family:var(--font-mono);color:var(--accent-cobalt);">(+${asc.titaniumBonusPct}% Ti)</span></div>
              </div>
              <div style="display:flex;align-items:center;gap:4px;">
                <button class="hw-btn sm" id="btn-asc-dec" ${this.save.selectedAscension <= 1 ? 'disabled' : ''}>−</button>
                <span style="font-family:var(--font-mono);font-weight:800;min-width:26px;text-align:center;">A${this.save.selectedAscension}</span>
                <button class="hw-btn sm" id="btn-asc-inc" ${this.save.selectedAscension >= this.save.maxUnlockedAscension ? 'disabled' : ''}>+</button>
              </div>
            </div>
            <div style="font-size:10.5px;color:var(--ink-secondary);margin-bottom:6px;">${asc.note}</div>

            ${
              this.activeRun
                ? `
              <button class="hw-btn primary" id="btn-resume-run" style="width:100%;margin-bottom:6px;min-height:44px;">
                RESUME ACTIVE SORTIE (WAVE ${this.activeRun.wave}) ▶
              </button>
            `
                : ''
            }

            <button class="hw-btn primary" id="btn-launch-campaign" style="width:100%;min-height:46px;font-size:14px;" ${!unlocked ? 'disabled' : ''}>
              LAUNCH ORBITAL SORTIE ▶
            </button>

            <div class="mode-row">
              <button class="hw-btn sm" id="btn-launch-daily" title="Seed ${dailySeed.dateCode}">DAILY SEED</button>
              <button class="hw-btn sm" id="btn-launch-endless" ${!unlocked ? 'disabled' : ''}>ENDLESS</button>
              <button class="hw-btn sm" id="btn-remove-ads-shortcut">${this.save.removeAdsOwned ? 'PRO ✓' : 'NO ADS $4.99'}</button>
            </div>
          </div>

          <!-- FOUNDRY HANGAR UPGRADES -->
          <div class="hw-panel compact">
            <div class="hw-kicker" style="margin-bottom:4px;">FOUNDRY HANGAR UPGRADES</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;">
              ${(
                [
                  ['hullPlating', 'Hull Ceramic', `+${upg.hullPlating * 18} HP`],
                  ['reactorOutput', 'Reactor Bus', `+${upg.reactorOutput * 6}% Hz`],
                  ['scrapMagnet', 'Magnet Scoop', `+${upg.scrapMagnet * 16}px`],
                  ['solarCollector', 'Offline Solar', `${36 + upg.solarCollector * 18} Ti/h`],
                ] as const
              )
                .map(([key, label, val]) => {
                  const lv = upg[key];
                  const cost = upgCost(lv);
                  const maxed = lv >= 5;
                  return `
                  <button class="hw-btn sm" data-upg="${key}" ${maxed || this.save.titaniumBank < cost ? 'disabled' : ''} style="flex-direction:column;min-height:44px;gap:1px;">
                    <span style="font-size:10px;">${label} Lv.${lv}/5</span>
                    <span style="font-family:var(--font-mono);font-size:9px;opacity:0.85;">${maxed ? val + ' MAX' : `${val} • ${cost}T`}</span>
                  </button>
                `;
                })
                .join('')}
            </div>
          </div>
        </div>

        <!-- BOTTOM COCKPIT NAVIGATION DOCK -->
        <div class="nav-dock">
          <button class="hw-btn sm" id="nav-manual">MANUAL<span style="font-size:8px;opacity:.75;">252</span></button>
          <button class="hw-btn sm ${achReady > 0 ? 'primary' : ''}" id="nav-ach">PATCHES${achReady > 0 ? `<span style="font-size:8px;">+${achReady}</span>` : ''}</button>
          <button class="hw-btn sm" id="nav-settings">SETTINGS</button>
          <button class="hw-btn sm" id="nav-about">ABOUT</button>
          <button class="hw-btn sm" id="nav-share">SHARE</button>
        </div>
      </div>
    `;

    // Boot live interactive WebGL2 PBR ship showcase!
    const glPrevCv = this.screenEl.querySelector('#hangar-gl-ship') as HTMLCanvasElement | null;
    if (glPrevCv) {
      this.hangarPreviewGL = new HangarShipPreviewGL(glPrevCv, ship.spriteKey, this.save.settings.theme === 'dark');
    }

    this.screenEl.querySelectorAll<HTMLElement>('[data-ship]').forEach((b) => {
      b.onclick = () => {
        foleyAudio.playSwitchClick(false);
        this.save.selectedShipId = b.dataset.ship!;
        persistSave(this.save);
        this.renderHangar();
      };
    });

    const unlockBtn = this.screenEl.querySelector('#btn-unlock-ship') as HTMLButtonElement | null;
    if (unlockBtn) {
      unlockBtn.onclick = () => {
        if (this.save.titaniumBank >= ship.unlockCost && !this.save.unlockedShips.includes(ship.id)) {
          this.save.titaniumBank -= ship.unlockCost;
          this.save.unlockedShips.push(ship.id);
          foleyAudio.playChipSnap();
          nativeBridge.haptic('heavy');
          persistSave(this.save);
          this.showToast(`${ship.name} fabricated and ready for orbital flight!`);
          this.renderHangar();
        }
      };
    }

    (this.screenEl.querySelector('#btn-asc-dec') as HTMLButtonElement).onclick = () => {
      if (this.save.selectedAscension > 1) {
        this.save.selectedAscension--;
        foleyAudio.playSwitchClick(false);
        persistSave(this.save);
        this.renderHangar();
      }
    };
    (this.screenEl.querySelector('#btn-asc-inc') as HTMLButtonElement).onclick = () => {
      if (this.save.selectedAscension < this.save.maxUnlockedAscension) {
        this.save.selectedAscension++;
        foleyAudio.playSwitchClick(false);
        persistSave(this.save);
        this.renderHangar();
      }
    };

    const resumeBtn = this.screenEl.querySelector('#btn-resume-run') as HTMLButtonElement | null;
    if (resumeBtn) {
      resumeBtn.onclick = () => {
        foleyAudio.playSwitchClick(true);
        this.navigateWithHatch('circuit');
      };
    }

    (this.screenEl.querySelector('#btn-launch-campaign') as HTMLButtonElement).onclick = () => {
      this.startNewRun('orbit_campaign', this.save.selectedShipId, this.save.selectedAscension, (Date.now() & 0xffffffff) >>> 0);
    };
    (this.screenEl.querySelector('#btn-launch-daily') as HTMLButtonElement).onclick = () => {
      const ds = getDailyTelemetrySeed();
      this.showToast(`Daily Telemetry Seed ${ds.dateCode} loaded!`);
      this.startNewRun('daily_seed', ds.shipId, Math.min(5, this.save.maxUnlockedAscension), ds.seed);
    };
    (this.screenEl.querySelector('#btn-launch-endless') as HTMLButtonElement).onclick = () => {
      this.startNewRun('endless_orbit', this.save.selectedShipId, this.save.selectedAscension, (Date.now() & 0xffffffff) >>> 0);
    };
    (this.screenEl.querySelector('#btn-remove-ads-shortcut') as HTMLButtonElement).onclick = () => {
      foleyAudio.playSwitchClick(false);
      this.openRemoveAdsModal();
    };
    (this.screenEl.querySelector('#btn-daily-modal') as HTMLButtonElement).onclick = () => {
      foleyAudio.playSwitchClick(false);
      this.openDailyRewardsModal();
    };

    this.screenEl.querySelectorAll<HTMLButtonElement>('[data-upg]').forEach((btn) => {
      btn.onclick = () => {
        const key = btn.dataset.upg as keyof SaveState['hangarUpgrades'];
        const lv = this.save.hangarUpgrades[key];
        const cost = upgCost(lv);
        if (lv < 5 && this.save.titaniumBank >= cost) {
          this.save.titaniumBank -= cost;
          this.save.hangarUpgrades[key] = lv + 1;
          foleyAudio.playChipSnap();
          nativeBridge.haptic('medium');
          persistSave(this.save);
          this.renderHangar();
        }
      };
    });

    (this.screenEl.querySelector('#nav-manual') as HTMLButtonElement).onclick = () => {
      foleyAudio.playSwitchClick(false);
      this.navigate('manual');
    };
    (this.screenEl.querySelector('#nav-ach') as HTMLButtonElement).onclick = () => {
      foleyAudio.playSwitchClick(false);
      this.navigate('achievements');
    };
    (this.screenEl.querySelector('#nav-settings') as HTMLButtonElement).onclick = () => {
      foleyAudio.playSwitchClick(false);
      this.navigate('settings');
    };
    (this.screenEl.querySelector('#nav-about') as HTMLButtonElement).onclick = () => {
      foleyAudio.playSwitchClick(false);
      this.navigate('about');
    };
    (this.screenEl.querySelector('#nav-share') as HTMLButtonElement).onclick = async () => {
      foleyAudio.playSwitchClick(false);
      const ok = await nativeBridge.shareApp();
      if (ok && !nativeBridge.isAndroidNative) {
        this.showToast('Telemetry invite link copied to clipboard!');
      }
    };
  }

  // ===========================================================================
  // RUN LIFECYCLE + CHIP FUSION + BOSS RELICS + HATCH TRANSITIONS
  // ===========================================================================

  private generateDraftOffers(seed: number, wave: number, rareBoost = false): string[] {
    const rng = mulberry32((seed ^ (wave * 982451653)) >>> 0);
    const offers: string[] = [];
    let guard = 0;
    while (offers.length < 3 && guard < 120) {
      guard++;
      const roll = rng();
      const targetRarity =
        (wave >= 7 || rareBoost) && roll < (rareBoost ? 0.28 : 0.22)
          ? 'legendary'
          : (wave >= 4 || rareBoost) && roll < (rareBoost ? 0.68 : 0.52)
            ? 'epic'
            : roll < 0.80
              ? 'rare'
              : 'common';
      const pool = ITEMS_CATALOG.filter((i) => i.rarity === targetRarity);
      const pick = pool[Math.floor(rng() * pool.length)] || ITEMS_CATALOG[Math.floor(rng() * ITEMS_CATALOG.length)];
      if (pick && !offers.includes(pick.id)) {
        offers.push(pick.id);
      }
    }
    return offers;
  }

  private rollRouteChoices(seed: number, wave: number): OrbitRouteId[] {
    const rng = mulberry32((seed ^ (wave * 1140071481)) >>> 0);
    const pool: OrbitRouteId[] = ['asteroid_belt', 'drone_convoy', 'solar_flare'];
    const first = pool[Math.floor(rng() * pool.length)];
    const rest = pool.filter((r) => r !== first);
    const second = rest[Math.floor(rng() * rest.length)];
    return [first, second];
  }

  private recordDiscovered(ids: string[]) {
    let added = false;
    for (const id of ids) {
      if (id && !this.save.discoveredItemIds.includes(id)) {
        this.save.discoveredItemIds.push(id);
        added = true;
      }
    }
    if (added) {
      this.save.stats.uniqueItemsDiscovered = this.save.discoveredItemIds.length;
    }
  }

  private startNewRun(mode: GameMode, shipId: string, ascension: number, seed: number) {
    const ship = SHIPS_BY_ID[shipId] || SHIP_FRAMES[0];
    const placedChips: PlacedChip[] = ship.starterLoadout.map((s, idx) => ({
      uid: `start_${idx}_${s.itemId}`,
      itemId: s.itemId,
      x: s.x,
      y: s.y,
      rot: s.rot,
      level: 1,
      storedCharge: 0,
      heatLoad: 0,
      lastPulseAt: 0,
      pulseCount: 0,
    }));
    this.recordDiscovered(placedChips.map((c) => c.itemId));

    const maxHull = ship.baseHull + this.save.hangarUpgrades.hullPlating * 18;
    const offers = this.generateDraftOffers(seed, 1, false);
    this.recordDiscovered(offers);
    const routeChoices = this.rollRouteChoices(seed, 2);

    this.activeRun = {
      mode,
      shipId: ship.id,
      ascension,
      seed,
      wave: 1,
      maxWaves: mode === 'endless_orbit' ? 999 : 10,
      scrap: 38,
      solarCells: 0,
      hull: maxHull,
      maxHull,
      shield: ship.baseShield,
      maxShield: ship.baseShield,
      placedChips,
      cargoChips: ['lg_17'],
      relicIds: [],
      bossRelicIds: [],
      pendingBossRelicDraft: false,
      selectedRoute: 'standard',
      routeChoices,
      shieldRebootUsed: false,
      extraDraftUsedWave: -1,
      enemiesDefeated: 0,
      bossesDefeated: 0,
      totalDamageDealt: 0,
      pulsesFired: 0,
      megaDischarges: 0,
      rerollCost: 12,
      draftOffers: offers,
    };

    this.save.stats.runsStarted++;
    persistSave(this.save);
    saveActiveRun(this.activeRun);
    foleyAudio.playSwitchClick(true);
    nativeBridge.haptic('medium');
    this.navigateWithHatch('combat');
  }

  private renderCombat() {
    if (!this.activeRun) {
      this.navigate('hangar');
      return;
    }
    const run = this.activeRun;

    this.screenEl.innerHTML = `
      <div class="combat-root">
        <canvas class="combat-canvas-layer" id="cv-bg"></canvas>
        <canvas class="combat-canvas-layer" id="cv-gl"></canvas>
        <canvas class="combat-canvas-layer" id="cv-fx"></canvas>

        <!-- TOP FLIGHT-DECK SAPPHIRE METER HUD -->
        <div class="combat-hud-top">
          <div class="hw-panel compact" style="padding:4px 6px;">
            <div class="combat-hud-grid">
              <div class="meter-wrap">
                <div class="meter-label-row"><span>HULL</span><span id="hud-hull-txt">${run.hull}/${run.maxHull}</span></div>
                <div class="meter-track"><div class="meter-fill hull" id="hud-hull-bar" style="width:100%;"></div></div>
              </div>
              <div class="meter-wrap">
                <div class="meter-label-row"><span>SHIELD</span><span id="hud-shd-txt">${run.shield}/${run.maxShield}</span></div>
                <div class="meter-track"><div class="meter-fill shield" id="hud-shd-bar" style="width:100%;"></div></div>
              </div>
              <button class="hw-btn sm" id="btn-combat-pause" style="min-height:32px;">II</button>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-top:4px;font-family:var(--font-mono);font-size:9.5px;font-weight:700;">
              <span>W${run.wave}${run.mode === 'endless_orbit' ? ' ∞' : `/${run.maxWaves}`} • <strong id="hud-timer" style="color:var(--accent-orange);">45s</strong></span>
              <span id="hud-heat-wrap">THERM <strong id="hud-heat">0%</strong></span>
              <span id="hud-flare-badge" style="display:none;color:#f59e0b;">☀ 2x SOLAR</span>
              <span>Ti <strong id="hud-scrap">${run.scrap}</strong></span>
            </div>
          </div>

          <div class="hw-panel compact" id="hud-boss-panel" style="display:none;padding:4px 6px;">
            <div class="meter-wrap">
              <div class="meter-label-row">
                <span id="hud-boss-name" style="color:var(--accent-danger);">BOSS</span>
                <span id="hud-boss-pct">100%</span>
              </div>
              <div class="meter-track"><div class="meter-fill boss" id="hud-boss-bar" style="width:100%;"></div></div>
            </div>
          </div>
        </div>

        <!-- BOTTOM MINI CIRCUIT LIVE PULSE STRIP + ACTIVE SURGE / CRYO VENT SWITCH -->
        <div class="combat-hud-bottom">
          <div class="mini-circuit-pod">
            <canvas id="cv-mini-circuit" width="66" height="66" style="width:48px;height:48px;"></canvas>
            <div style="font-family:var(--font-mono);font-size:9px;line-height:1.3;">
              <div style="color:#fde047;font-weight:700;">LIVE BUS</div>
              <div id="hud-hz">2.2 Hz</div>
              <div style="opacity:0.75;">DRAG STEER</div>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px;">
            <button class="hw-btn sm primary" id="btn-shield-reboot" style="display:none;">
              SHIELD REBOOT (AD)
            </button>
            <button class="surge-btn" id="btn-surge-vent" disabled>
              <span class="surge-bar-bg"><span class="surge-bar-fill" id="surge-fill" style="width:0%;"></span></span>
              <span class="surge-label" id="surge-label">SURGE 0%</span>
            </button>
          </div>
        </div>
      </div>
    `;

    const bgCanvas = this.screenEl.querySelector('#cv-bg') as HTMLCanvasElement;
    const glCanvas = this.screenEl.querySelector('#cv-gl') as HTMLCanvasElement;
    const fxCanvas = this.screenEl.querySelector('#cv-fx') as HTMLCanvasElement;
    const miniCv = this.screenEl.querySelector('#cv-mini-circuit') as HTMLCanvasElement;

    const hullTxt = this.screenEl.querySelector('#hud-hull-txt') as HTMLElement;
    const hullBar = this.screenEl.querySelector('#hud-hull-bar') as HTMLElement;
    const shdTxt = this.screenEl.querySelector('#hud-shd-txt') as HTMLElement;
    const shdBar = this.screenEl.querySelector('#hud-shd-bar') as HTMLElement;
    const timerEl = this.screenEl.querySelector('#hud-timer') as HTMLElement;
    const heatEl = this.screenEl.querySelector('#hud-heat') as HTMLElement;
    const flareBadge = this.screenEl.querySelector('#hud-flare-badge') as HTMLElement;
    const scrapEl = this.screenEl.querySelector('#hud-scrap') as HTMLElement;
    const hzEl = this.screenEl.querySelector('#hud-hz') as HTMLElement;
    const bossPanel = this.screenEl.querySelector('#hud-boss-panel') as HTMLElement;
    const bossName = this.screenEl.querySelector('#hud-boss-name') as HTMLElement;
    const bossPct = this.screenEl.querySelector('#hud-boss-pct') as HTMLElement;
    const bossBar = this.screenEl.querySelector('#hud-boss-bar') as HTMLElement;
    const rebootBtn = this.screenEl.querySelector('#btn-shield-reboot') as HTMLButtonElement;
    const surgeBtn = this.screenEl.querySelector('#btn-surge-vent') as HTMLButtonElement;
    const surgeFill = this.screenEl.querySelector('#surge-fill') as HTMLElement;
    const surgeLabel = this.screenEl.querySelector('#surge-label') as HTMLElement;

    const onHudUpdate = (snap: CombatHudSnapshot) => {
      hullTxt.textContent = `${snap.hull}/${snap.maxHull}`;
      const hpPct = Math.max(0, Math.min(100, (snap.hull / Math.max(1, snap.maxHull)) * 100));
      hullBar.style.width = `${hpPct}%`;
      hullBar.classList.toggle('low', hpPct < 32);

      shdTxt.textContent = `${snap.shield}/${snap.maxShield}`;
      shdBar.style.width = `${Math.max(0, Math.min(100, (snap.shield / Math.max(1, snap.maxShield)) * 100))}%`;

      timerEl.textContent = snap.bossName ? 'BOSS' : `${snap.waveTimeLeft}s`;
      if (snap.overheated) {
        heatEl.textContent = 'THROTTLE!';
        heatEl.style.color = '#dc2626';
      } else if (snap.inRedline) {
        heatEl.textContent = `${snap.heat}% +45%`;
        heatEl.style.color = '#ea580c';
      } else {
        heatEl.textContent = `${snap.heat}%`;
        heatEl.style.color = 'var(--accent-cyan)';
      }

      flareBadge.style.display = snap.solarFlareActive ? 'inline' : 'none';
      scrapEl.textContent = String(snap.scrap);
      hzEl.textContent = `${snap.pulsesPerSec} Hz`;

      if (snap.bossName) {
        bossPanel.style.display = 'block';
        bossName.textContent = `${snap.bossName}${snap.bossPylonsLeft > 0 ? ` • ${snap.bossPylonsLeft} PYLONS` : ' • CORE EXPOSED!'}`;
        const bp = Math.round(snap.bossHpRatio * 100);
        bossPct.textContent = `${bp}%`;
        bossBar.style.width = `${bp}%`;
      } else {
        bossPanel.style.display = 'none';
      }

      // Active Tactical Switch (SURGE / CRYO VENT)
      surgeFill.style.width = `${snap.surgeChargePct}%`;
      const surgeReady = snap.surgeChargePct >= 100;
      surgeBtn.disabled = !surgeReady;
      surgeBtn.classList.toggle('ready', surgeReady);
      surgeLabel.textContent = surgeReady ? '⚡ SURGE VENT' : `SURGE ${snap.surgeChargePct}%`;

      rebootBtn.style.display = snap.shieldRebootReady && snap.shield <= 4 && hpPct < 65 ? 'inline-flex' : 'none';
    };

    const onWaveFinish = (res: CombatWaveResult) => this.handleWaveFinish(res);

    this.combatEngine = new OrbitalCombatEngine({
      bgCanvas,
      glCanvas,
      fxCanvas,
      miniCircuitCanvas: miniCv,
      run,
      theme: this.save.settings.theme,
      reducedFlash: this.save.settings.reducedFlash,
      hangarUpgrades: this.save.hangarUpgrades,
      onHudUpdate,
      onWaveFinish,
    });
    this.combatEngine.start();

    surgeBtn.onclick = () => {
      if (this.combatEngine?.triggerTacticalSurgeVent()) {
        this.showToast('CAPACITOR SURGE + CRYO EMP VENT DEPLOYED!');
      }
    };

    (this.screenEl.querySelector('#btn-combat-pause') as HTMLButtonElement).onclick = () => {
      foleyAudio.playSwitchClick(false);
      this.combatEngine?.setPaused(true);
      this.openPauseModal();
    };

    rebootBtn.onclick = async () => {
      this.combatEngine?.setPaused(true);
      const res = await nativeBridge.showRewarded('Emergency Shield Reboot');
      this.combatEngine?.setPaused(false);
      if (res.rewarded) {
        this.combatEngine?.triggerEmergencyShieldReboot();
        this.showToast('Emergency Thermal Shields restored to 100%!');
      }
    };
  }

  private handleWaveFinish(res: CombatWaveResult) {
    if (!this.activeRun) return;
    const run = this.activeRun;

    run.scrap += res.scrapEarned;
    run.solarCells += res.solarCellsEarned;
    run.enemiesDefeated += res.enemiesDefeated;
    run.bossesDefeated += res.bossesDefeated;
    run.pulsesFired += res.pulsesRouted;
    run.megaDischarges += res.megaDischarges;
    run.hull = res.remainingHull;
    run.shield = res.remainingShield;

    this.save.stats.enemiesDestroyed += res.enemiesDefeated;
    this.save.stats.asteroidsShattered += res.asteroidsShattered;
    this.save.stats.bossesDestroyed += res.bossesDefeated;
    this.save.stats.pulsesRouted += res.pulsesRouted;
    this.save.stats.megaDischarges += res.megaDischarges;
    this.save.stats.titaniumCollected += res.scrapEarned;

    if (res.outcome === 'wave_cleared') {
      const defeatedBossThisWave = res.bossesDefeated > 0;
      const prevRouteBoost = ORBIT_ROUTES[run.selectedRoute || 'standard']?.rareDraftBoost || false;

      this.save.stats.wavesCleared++;
      if (run.mode === 'endless_orbit' && run.wave > this.save.stats.highestEndlessWave) {
        this.save.stats.highestEndlessWave = run.wave;
      }
      if (run.mode === 'daily_seed') {
        const today = getTodayIsoDate();
        if (this.save.lastDailySeedDate !== today || run.wave > this.save.dailySeedBestWave) {
          this.save.lastDailySeedDate = today;
          this.save.dailySeedBestWave = Math.max(this.save.dailySeedBestWave, run.wave);
        }
      }

      run.wave++;
      run.hull = Math.min(run.maxHull, run.hull + Math.round(run.maxHull * 0.16));
      run.rerollCost = 10 + run.wave * 2;
      run.draftOffers = this.generateDraftOffers(run.seed, run.wave, prevRouteBoost || defeatedBossThisWave);
      run.routeChoices = this.rollRouteChoices(run.seed, run.wave);
      run.selectedRoute = run.routeChoices[0];
      if (defeatedBossThisWave) {
        run.pendingBossRelicDraft = true;
      }
      this.recordDiscovered(run.draftOffers);

      persistSave(this.save);
      saveActiveRun(run);
      this.showToast(`Wave ${run.wave - 1} Cleared! +${res.scrapEarned} Titanium Scrap`);
      this.navigateWithHatch('circuit');
      return;
    }

    // End of Run (Victory or Defeat)
    const won = res.outcome === 'victory';
    if (won) {
      this.save.stats.runsWon++;
      this.save.stats.wavesCleared++;
    }
    const ascMod = getAscensionModifier(run.ascension);
    const metaTitanium = Math.round(
      (run.wave * 14 + run.bossesDefeated * 38 + (won ? 85 : 10)) * (1 + ascMod.titaniumBonusPct / 100)
    );
    this.save.titaniumBank += metaTitanium;

    let ascensionUnlocked = false;
    if (won && run.mode === 'orbit_campaign' && run.ascension >= this.save.maxUnlockedAscension && this.save.maxUnlockedAscension < 20) {
      this.save.maxUnlockedAscension++;
      this.save.stats.highestAscension = this.save.maxUnlockedAscension;
      ascensionUnlocked = true;
    }

    this.lastDebrief = {
      outcome: won ? 'victory' : 'defeat',
      waveReached: run.wave,
      metaTitaniumEarned: metaTitanium,
      enemiesDefeated: run.enemiesDefeated,
      bossesDefeated: run.bossesDefeated,
      pulsesRouted: run.pulsesFired,
      megaDischarges: run.megaDischarges,
      mode: run.mode,
      ascensionUnlocked,
      blueprint: {
        shipId: run.shipId,
        outcome: won ? 'victory' : 'defeat',
        waveReached: run.wave,
        ascension: run.ascension,
        pulsesRouted: run.pulsesFired,
        megaDischarges: run.megaDischarges,
        placedChips: run.placedChips.map((c) => ({ ...c })),
        relicIds: [...run.relicIds],
        bossRelicIds: [...(run.bossRelicIds || [])],
      },
    };

    this.activeRun = null;
    saveActiveRun(null);
    persistSave(this.save);

    void nativeBridge.showInterstitialNaturalBreak();
    this.navigate('debrief');
  }

  private renderCircuitBay() {
    if (!this.activeRun) {
      this.navigate('hangar');
      return;
    }
    const run = this.activeRun;
    this.circuitBay = new CircuitBayController({
      host: this.screenEl,
      run,
      hangarReactorLevel: this.save.hangarUpgrades.reactorOutput,
      onRunChanged: () => saveActiveRun(run),
      onLaunchWave: () => {
        saveActiveRun(run);
        this.navigateWithHatch('combat');
      },
      onRerollDraft: () => {
        if (run.scrap < run.rerollCost) return;
        run.scrap -= run.rerollCost;
        run.rerollCost += 6;
        run.draftOffers = this.generateDraftOffers((run.seed + Date.now()) >>> 0, run.wave, false);
        this.recordDiscovered(run.draftOffers);
        foleyAudio.playSwitchClick(true);
        saveActiveRun(run);
        persistSave(this.save);
        this.circuitBay?.refresh();
      },
      onBuyOffer: (idx) => {
        const itemId = run.draftOffers[idx];
        const def = itemId ? ITEMS_BY_ID[itemId] : null;
        if (!def) return;
        if (run.scrap < def.cost) {
          this.showToast(`Need ${def.cost} Titanium Scrap (have ${run.scrap})`);
          return;
        }
        run.scrap -= def.cost;
        run.draftOffers[idx] = '';

        // Auto-Fusion if an identical installed chip (< Lv.3) already exists on the grid!
        const match = run.placedChips.find((c) => c.itemId === def.id && (c.level || 1) < 3);
        if (match) {
          match.level = (match.level || 1) + 1;
          this.showToast(`FUSED ${def.name} → LV.${match.level} (+45% Power)!`);
          foleyAudio.playChipSnap();
          nativeBridge.haptic('heavy');
        } else if (def.category === 'relic') {
          run.relicIds.push(def.id);
          this.showToast(`Telemetry Relic ${def.name} activated!`);
          foleyAudio.playChipSnap();
        } else {
          run.cargoChips.push(def.id);
          this.showToast(`${def.name} loaded into Cargo Bay — drag or tap to wire!`);
          foleyAudio.playChipSnap();
        }
        this.recordDiscovered([def.id]);
        nativeBridge.haptic('medium');
        saveActiveRun(run);
        persistSave(this.save);
        this.circuitBay?.refresh();
      },
      onRequestExtraDraftAd: async () => {
        const res = await nativeBridge.showRewarded('Extra Avionics Chip Draft');
        if (!res.rewarded) return null;
        run.extraDraftUsedWave = run.wave;
        const epics = ITEMS_CATALOG.filter((i) => i.rarity === 'rare' || i.rarity === 'epic');
        const gift = epics[Math.floor(Math.random() * epics.length)];
        if (gift) {
          if (gift.category === 'relic') run.relicIds.push(gift.id);
          else run.cargoChips.push(gift.id);
          this.recordDiscovered([gift.id]);
          saveActiveRun(run);
          persistSave(this.save);
          this.showToast(`Bonus Avionics Draft received: ${gift.name}!`);
          return gift.id;
        }
        return null;
      },
      onToast: (m) => this.showToast(m),
    });

    // If a Station-Core Boss was just shattered, present the Free Boss Telemetry Relic Draft Modal!
    if (run.pendingBossRelicDraft) {
      this.openBossRelicModal(run);
    }
  }

  private openBossRelicModal(run: ActiveRunState) {
    const owned = new Set(run.bossRelicIds || []);
    const pool = BOSS_RELICS.filter((r) => !owned.has(r.id));
    const choices = pool.slice(0, 3);
    if (choices.length === 0) {
      run.pendingBossRelicDraft = false;
      saveActiveRun(run);
      return;
    }

    const backdrop = document.createElement('div');
    backdrop.className = 'f7-modal-backdrop';
    backdrop.innerHTML = `
      <div class="f7-modal-card hw-panel">
        <div class="hw-kicker">STATION-CORE BOSS DISMANTLED</div>
        <h3 class="hw-title" style="margin:4px 0 6px;color:var(--accent-gold);">SELECT BOSS TELEMETRY RELIC</h3>
        <p class="justified-copy" style="font-size:11.5px;margin-bottom:10px;">
          Choose one rule-changing golden Boss Relic extracted from the shattered station core. Its circuit modification remains active for the rest of this sortie.
        </p>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${choices
            .map(
              (r) => `
            <button class="hw-btn" data-pick-boss="${r.id}" style="min-height:66px;justify-content:flex-start;text-align:left;gap:10px;padding:6px 10px;">
              <div class="pcb-card-icon" style="width:44px;height:44px;margin:0;flex-shrink:0;background-position:${chipAtlasBgPos(r.iconIndex)};"></div>
              <div style="flex:1;min-width:0;text-transform:none;letter-spacing:0;">
                <div style="font-family:var(--font-display);font-size:12.5px;font-weight:700;color:var(--accent-orange);">[${r.code}] ${r.name}</div>
                <div style="font-size:10.5px;font-weight:400;line-height:1.25;color:var(--ink-secondary);">${r.description}</div>
              </div>
            </button>
          `
            )
            .join('')}
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    backdrop.querySelectorAll<HTMLButtonElement>('[data-pick-boss]').forEach((b) => {
      b.onclick = () => {
        const rid = b.dataset.pickBoss!;
        run.bossRelicIds = [...(run.bossRelicIds || []), rid];
        run.pendingBossRelicDraft = false;
        foleyAudio.playChipSnap();
        nativeBridge.haptic('heavy');
        saveActiveRun(run);
        backdrop.remove();
        this.showToast(`Boss Relic installed: ${choices.find((c) => c.id === rid)?.name}!`);
        this.circuitBay?.refresh();
      };
    });
  }

  private renderDebrief() {
    const d = this.lastDebrief;
    if (!d) {
      this.navigate('hangar');
      return;
    }
    this.screenEl.innerHTML = `
      <div class="hangar-bg"></div>
      <div style="position:relative;z-index:2;display:flex;flex-direction:column;justify-content:center;gap:10px;height:100%;">
        <div class="hw-panel" style="text-align:center;">
          <div class="hw-kicker">${d.outcome === 'victory' ? 'ORBIT SECURED // MISSION COMPLETE' : 'HULL INTEGRITY BREACHED // TELEMETRY SAVED'}</div>
          <h2 class="hw-title" style="font-size:22px;margin:6px 0 8px;color:${d.outcome === 'victory' ? 'var(--accent-cobalt)' : 'var(--accent-orange)'};">
            ${d.outcome === 'victory' ? 'SORTIE VICTORY' : 'ORBITAL RECOVERY'}
          </h2>
          <p class="justified-copy" style="margin-bottom:12px;">
            ${
              d.outcome === 'victory'
                ? 'Your engineered spacecraft avionics bus neutralized all orbital hazards and dismantled the Station-Core Bosses. Harvested Titanium has been transferred to your Hangar Foundry vault.'
                : 'Autonomous recovery drones retrieved your spacecraft flight recorder and remaining salvage from orbit. Upgrade your Hangar Foundry frames and refine your circuit wiring before the next launch.'
            }
          </p>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:12px;font-family:var(--font-mono);font-size:11px;">
            <div style="padding:8px;background:var(--bg-recess);border-radius:6px;">
              <div style="opacity:.7;">WAVE REACHED</div>
              <div style="font-size:16px;font-weight:900;">${d.waveReached}</div>
            </div>
            <div style="padding:8px;background:var(--bg-recess);border-radius:6px;">
              <div style="opacity:.7;">FOUNDRY TITANIUM</div>
              <div style="font-size:16px;font-weight:900;color:var(--accent-orange);">+${d.metaTitaniumEarned}</div>
            </div>
            <div style="padding:8px;background:var(--bg-recess);border-radius:6px;">
              <div style="opacity:.7;">PULSES ROUTED</div>
              <div style="font-size:15px;font-weight:900;">${d.pulsesRouted}</div>
            </div>
            <div style="padding:8px;background:var(--bg-recess);border-radius:6px;">
              <div style="opacity:.7;">MEGA DISCHARGES</div>
              <div style="font-size:15px;font-weight:900;color:var(--accent-gold);">${d.megaDischarges}</div>
            </div>
          </div>

          ${
            d.ascensionUnlocked
              ? `<div style="padding:8px;margin-bottom:10px;border-radius:6px;background:rgba(24,88,184,0.14);font-family:var(--font-mono);font-size:11px;font-weight:800;color:var(--accent-cobalt);">★ ORBIT THREAT ASCENSION A-${this.save.maxUnlockedAscension} UNLOCKED!</div>`
              : ''
          }

          <div style="display:flex;flex-direction:column;gap:6px;">
            <button class="hw-btn primary" id="btn-debrief-hangar" style="width:100%;">RETURN TO HANGAR</button>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
              <button class="hw-btn sm" id="btn-blueprint-card">BLUEPRINT CARD</button>
              <button class="hw-btn sm" id="btn-debrief-share">SHARE SCORE</button>
            </div>
          </div>
        </div>
      </div>
    `;
    (this.screenEl.querySelector('#btn-debrief-hangar') as HTMLButtonElement).onclick = () => {
      foleyAudio.playSwitchClick(true);
      this.navigate('hangar');
    };
    (this.screenEl.querySelector('#btn-blueprint-card') as HTMLButtonElement).onclick = async () => {
      foleyAudio.playSwitchClick(false);
      const blob = await generateBlueprintCardBlob(d.blueprint);
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const file = new File([blob], `OrbitalFoundry-Wave${d.waveReached}-Blueprint.png`, { type: 'image/png' });
      const backdrop = document.createElement('div');
      backdrop.className = 'f7-modal-backdrop';
      backdrop.innerHTML = `
        <div class="f7-modal-card hw-panel" style="text-align:center;">
          <div class="hw-kicker">STARSHIP CIRCUIT BLUEPRINT CARD</div>
          <img src="${url}" alt="Blueprint Card" style="width:100%;max-height:58vh;object-fit:contain;border-radius:6px;margin:8px 0;border:1px solid var(--border-subtle);" />
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <button class="hw-btn primary sm" id="bp-export">SHARE / SAVE PNG</button>
            <button class="hw-btn sm" id="bp-close">CLOSE</button>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);
      (backdrop.querySelector('#bp-export') as HTMLButtonElement).onclick = async () => {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ title: F7_CONFIG.appName, files: [file] });
            return;
          } catch {
            // fallback download
          }
        }
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        a.click();
        this.showToast('Starship Blueprint PNG saved!');
      };
      (backdrop.querySelector('#bp-close') as HTMLButtonElement).onclick = () => {
        URL.revokeObjectURL(url);
        backdrop.remove();
      };
    };
    (this.screenEl.querySelector('#btn-debrief-share') as HTMLButtonElement).onclick = async () => {
      await nativeBridge.shareApp(
        `Reached Wave ${d.waveReached} routing ${d.pulsesRouted} live circuit pulses (${d.megaDischarges} Mega-Discharges) in Orbital Foundry: Starship Circuit!`
      );
    };
  }

  // ===========================================================================
  // AVIONICS ENGINEERING MANUAL (252 ITEMS — SEARCHABLE + JUSTIFIED)
  // ===========================================================================

  private renderManual() {
    const counts = getCatalogCounts();
    const q = this.manualSearch.trim().toLowerCase();
    const filtered = ITEMS_CATALOG.filter((item) => {
      if (this.manualFilter !== 'all' && item.category !== this.manualFilter) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.code.toLowerCase().includes(q) && !item.tags.some((t) => t.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });

    this.screenEl.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:6px;height:100%;min-height:0;">
        <div class="hw-panel compact" style="display:flex;align-items:center;justify-content:space-between;">
          <div>
            <div class="hw-kicker">AVIONICS ENGINEERING MANUAL</div>
            <h2 class="hw-title" style="font-size:15px;">${counts.total} HARDWARE MODULES (${this.save.discoveredItemIds.length} LOGGED)</h2>
          </div>
          <button class="hw-btn sm" id="btn-back-hangar">BACK</button>
        </div>

        <div class="hw-panel compact">
          <p class="justified-copy" style="font-size:11px;margin-bottom:6px;">
            Every spacecraft operates on live deterministic pulse routing. Mount Reactors on CORE bays (+25% pulse rate) and Weapons on POD hardpoints (+35% damage, +1 pierce). Pushing heat into the 70%–95% Redline Sweet Spot activates +45% Thermal Overdrive, while identical chips fuse up to Level 3.
          </p>
          <input id="manual-search" type="search" value="${this.manualSearch}" placeholder="Search 252 chips, weapons, tags..."
            style="width:100%;padding:7px 10px;border-radius:6px;border:1.5px solid var(--border-subtle);background:var(--bg-surface);color:var(--ink-primary);font-family:var(--font-mono);font-size:12px;margin-bottom:6px;" />
          <div style="display:flex;gap:4px;overflow-x:auto;padding-bottom:2px;">
            <button class="hw-btn sm ${this.manualFilter === 'all' ? 'primary' : ''}" data-cat="all">ALL (${counts.total})</button>
            ${(Object.keys(CATEGORY_LABELS) as ItemCategory[])
              .map(
                (cat) =>
                  `<button class="hw-btn sm ${this.manualFilter === cat ? 'primary' : ''}" data-cat="${cat}">${CATEGORY_LABELS[cat].split(' ')[0]} (${counts[cat]})</button>`
              )
              .join('')}
          </div>
        </div>

        <div class="screen-scroll">
          <div class="manual-grid">
            ${filtered
              .slice(0, 120)
              .map((item) => {
                const known = this.save.discoveredItemIds.includes(item.id);
                return `
                <div class="manual-item-card">
                  <div style="display:flex;align-items:center;gap:6px;">
                    <div class="pcb-card-icon" style="width:38px;height:38px;margin:0;flex-shrink:0;background-position:${chipAtlasBgPos(item.iconIndex)};"></div>
                    <div style="min-width:0;">
                      <div style="font-family:var(--font-mono);font-size:9px;color:var(--accent-cobalt);font-weight:800;">${item.code} • ${item.rarity.toUpperCase()}${known ? ' ✓' : ''}</div>
                      <div style="font-size:11px;font-weight:800;line-height:1.15;">${item.name}</div>
                    </div>
                  </div>
                  <div style="display:flex;gap:3px;flex-wrap:wrap;">
                    ${item.tags.map((t) => `<span class="tag-pill" style="background:${SYNERGY_INFO[t].color};font-size:8px;">${t}</span>`).join('')}
                  </div>
                  <p class="justified-copy" style="font-size:10.5px;">${item.description}</p>
                </div>
              `;
              })
              .join('')}
          </div>
          ${filtered.length > 120 ? `<div style="text-align:center;font-family:var(--font-mono);font-size:10px;padding:10px;opacity:0.75;">Showing first 120 of ${filtered.length} modules — filter by category or search to narrow down.</div>` : ''}
        </div>
      </div>
    `;

    (this.screenEl.querySelector('#btn-back-hangar') as HTMLButtonElement).onclick = () => {
      foleyAudio.playSwitchClick(false);
      this.navigate('hangar');
    };
    this.screenEl.querySelectorAll<HTMLButtonElement>('[data-cat]').forEach((b) => {
      b.onclick = () => {
        this.manualFilter = b.dataset.cat as ItemCategory | 'all';
        foleyAudio.playSwitchClick(false);
        this.renderManual();
      };
    });
    const searchEl = this.screenEl.querySelector('#manual-search') as HTMLInputElement;
    searchEl.oninput = () => {
      this.manualSearch = searchEl.value;
      this.renderManual();
      const refocus = this.screenEl.querySelector('#manual-search') as HTMLInputElement | null;
      if (refocus) {
        refocus.focus();
        refocus.setSelectionRange(refocus.value.length, refocus.value.length);
      }
    };
  }

  private renderAchievements() {
    this.screenEl.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:6px;height:100%;min-height:0;">
        <div class="hw-panel compact" style="display:flex;align-items:center;justify-content:space-between;">
          <div>
            <div class="hw-kicker">ORBITAL COMMENDATIONS</div>
            <h2 class="hw-title" style="font-size:15px;">MISSION PATCHES (${this.save.claimedAchievements.length}/${ACHIEVEMENTS.length})</h2>
          </div>
          <button class="hw-btn sm" id="btn-back-hangar">BACK</button>
        </div>

        <div class="screen-scroll" style="display:flex;flex-direction:column;gap:6px;">
          ${ACHIEVEMENTS.map((ach) => {
            const cur = this.save.stats[ach.statKey];
            const claimed = this.save.claimedAchievements.includes(ach.id);
            const ready = !claimed && cur >= ach.target;
            const pct = Math.min(100, Math.round((cur / ach.target) * 100));
            return `
              <div class="hw-panel compact" style="display:flex;align-items:center;gap:10px;">
                <div class="patch-medallion ${cur < ach.target ? 'locked' : ''}" style="background-position:${patchAtlasBgPos(ach.patchIndex)};"></div>
                <div style="flex:1;min-width:0;">
                  <div style="font-size:12px;font-weight:800;">${ach.title}</div>
                  <div style="font-size:10.5px;color:var(--ink-secondary);margin-bottom:4px;">${ach.description}</div>
                  <div style="font-family:var(--font-mono);font-size:10px;color:var(--accent-cobalt);">${Math.min(cur, ach.target)} / ${ach.target} (${pct}%)</div>
                </div>
                <div>
                  ${
                    claimed
                      ? `<span style="font-family:var(--font-mono);font-size:10px;font-weight:800;color:#16a34a;">CLAIMED</span>`
                      : ready
                        ? `<button class="hw-btn sm primary" data-claim-ach="${ach.id}">+${ach.rewardTitanium}T</button>`
                        : `<span style="font-family:var(--font-mono);font-size:10px;opacity:0.65;">+${ach.rewardTitanium}T</span>`
                  }
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    (this.screenEl.querySelector('#btn-back-hangar') as HTMLButtonElement).onclick = () => {
      foleyAudio.playSwitchClick(false);
      this.navigate('hangar');
    };
    this.screenEl.querySelectorAll<HTMLButtonElement>('[data-claim-ach]').forEach((b) => {
      b.onclick = () => {
        const ach = ACHIEVEMENTS.find((a) => a.id === b.dataset.claimAch);
        if (!ach || this.save.claimedAchievements.includes(ach.id)) return;
        this.save.claimedAchievements.push(ach.id);
        this.save.titaniumBank += ach.rewardTitanium;
        foleyAudio.playChipSnap();
        nativeBridge.haptic('heavy');
        persistSave(this.save);
        this.showToast(`Patch unlocked! +${ach.rewardTitanium} Titanium added to Hangar Bank.`);
        this.renderAchievements();
      };
    });
  }

  private renderSettings() {
    const s = this.save.settings;
    this.screenEl.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:6px;height:100%;min-height:0;">
        <div class="hw-panel compact" style="display:flex;align-items:center;justify-content:space-between;">
          <div>
            <div class="hw-kicker">FLIGHT-DECK CONFIGURATION</div>
            <h2 class="hw-title" style="font-size:15px;">SETTINGS & TELEMETRY</h2>
          </div>
          <button class="hw-btn sm" id="btn-back-hangar">BACK</button>
        </div>

        <div class="screen-scroll" style="display:flex;flex-direction:column;gap:8px;">
          <div class="hw-panel compact">
            <div class="hw-kicker" style="margin-bottom:4px;">VISUAL THEME & ACCESSIBILITY</div>
            <div class="setting-row">
              <div>
                <div style="font-size:13px;font-weight:800;">Dark Mode (Eclipse Telemetry)</div>
                <div style="font-size:11px;color:var(--ink-muted);">Default is Light Mode sunlit orbital bay</div>
              </div>
              <button class="hw-rocker ${s.theme === 'dark' ? 'is-on' : ''}" id="tog-theme" aria-label="Toggle Dark Mode"></button>
            </div>
            <div class="setting-row">
              <div>
                <div style="font-size:13px;font-weight:800;">Reduced Flash & Hatch Motion</div>
                <div style="font-size:11px;color:var(--ink-muted);">Dampens screen shake & bulkhead wipe</div>
              </div>
              <button class="hw-rocker ${s.reducedFlash ? 'is-on' : ''}" id="tog-flash" aria-label="Toggle Reduced Flash"></button>
            </div>
          </div>

          <div class="hw-panel compact">
            <div class="hw-kicker" style="margin-bottom:4px;">AEROSPACE FOLEY AUDIO (ZERO MUSIC)</div>
            <div class="setting-row">
              <div>
                <div style="font-size:13px;font-weight:800;">Mechanical Foley SFX</div>
                <div style="font-size:11px;color:var(--ink-muted);">Switches, hatches, RCS, railguns & capacitors</div>
              </div>
              <button class="hw-rocker ${s.sfxEnabled ? 'is-on' : ''}" id="tog-sfx" aria-label="Toggle SFX"></button>
            </div>
            <div class="setting-row">
              <div>
                <div style="font-size:13px;font-weight:800;">Cabin Cooling-Fan Ambient</div>
                <div style="font-size:11px;color:var(--ink-muted);">Quiet non-musical avionics rack airflow</div>
              </div>
              <button class="hw-rocker ${s.ambientEnabled ? 'is-on' : ''}" id="tog-amb" aria-label="Toggle Cabin Ambient"></button>
            </div>
            <div class="setting-row">
              <div>
                <div style="font-size:13px;font-weight:800;">Tactile Haptics</div>
                <div style="font-size:11px;color:var(--ink-muted);">Switch snaps & Mega-Discharge pulses</div>
              </div>
              <button class="hw-rocker ${s.hapticsEnabled ? 'is-on' : ''}" id="tog-hap" aria-label="Toggle Haptics"></button>
            </div>
          </div>

          <div class="hw-panel compact">
            <div class="hw-kicker" style="margin-bottom:6px;">GOOGLE PLAY LICENSING & SUPPORT</div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              <button class="hw-btn primary" id="btn-buy-remove-ads" ${this.save.removeAdsOwned ? 'disabled' : ''}>
                ${this.save.removeAdsOwned ? 'REMOVE ADS ACTIVE ✓' : `REMOVE ADS — ${IAP_CONFIG.removeAdsPriceUsd}`}
              </button>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
                <button class="hw-btn sm" id="btn-restore">RESTORE PURCHASES</button>
                <button class="hw-btn sm" id="btn-privacy">PRIVACY POLICY</button>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
                <button class="hw-btn sm" id="btn-rate">RATE ON PLAY</button>
                <button class="hw-btn sm" id="btn-replay-onboard">TUTORIAL BRIEF</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    (this.screenEl.querySelector('#btn-back-hangar') as HTMLButtonElement).onclick = () => {
      foleyAudio.playSwitchClick(false);
      this.navigate('hangar');
    };
    (this.screenEl.querySelector('#tog-theme') as HTMLButtonElement).onclick = () => {
      this.save.settings.theme = this.save.settings.theme === 'light' ? 'dark' : 'light';
      this.applyTheme(this.save.settings.theme);
      foleyAudio.playSwitchClick(true);
      nativeBridge.haptic('light');
      persistSave(this.save);
      this.renderSettings();
    };
    (this.screenEl.querySelector('#tog-flash') as HTMLButtonElement).onclick = () => {
      this.save.settings.reducedFlash = !this.save.settings.reducedFlash;
      foleyAudio.playSwitchClick(false);
      persistSave(this.save);
      this.renderSettings();
    };
    (this.screenEl.querySelector('#tog-sfx') as HTMLButtonElement).onclick = () => {
      this.save.settings.sfxEnabled = !this.save.settings.sfxEnabled;
      foleyAudio.configure(this.save.settings.sfxEnabled, this.save.settings.ambientEnabled);
      foleyAudio.playSwitchClick(false);
      persistSave(this.save);
      this.renderSettings();
    };
    (this.screenEl.querySelector('#tog-amb') as HTMLButtonElement).onclick = () => {
      this.save.settings.ambientEnabled = !this.save.settings.ambientEnabled;
      foleyAudio.configure(this.save.settings.sfxEnabled, this.save.settings.ambientEnabled);
      foleyAudio.playSwitchClick(false);
      persistSave(this.save);
      this.renderSettings();
    };
    (this.screenEl.querySelector('#tog-hap') as HTMLButtonElement).onclick = () => {
      this.save.settings.hapticsEnabled = !this.save.settings.hapticsEnabled;
      nativeBridge.setHapticsEnabled(this.save.settings.hapticsEnabled);
      foleyAudio.playSwitchClick(false);
      persistSave(this.save);
      this.renderSettings();
    };
    (this.screenEl.querySelector('#btn-buy-remove-ads') as HTMLButtonElement).onclick = () => this.openRemoveAdsModal();
    (this.screenEl.querySelector('#btn-restore') as HTMLButtonElement).onclick = async () => {
      foleyAudio.playSwitchClick(false);
      const res = await nativeBridge.restorePurchases();
      if (res.purchased) {
        this.save.removeAdsOwned = true;
        persistSave(this.save);
        this.syncBannerForView(this.currentView);
        this.renderSettings();
      }
      this.showToast(res.message || 'Purchase check completed.');
    };
    (this.screenEl.querySelector('#btn-privacy') as HTMLButtonElement).onclick = () => {
      foleyAudio.playSwitchClick(false);
      this.openPrivacyPolicyModal();
    };
    (this.screenEl.querySelector('#btn-rate') as HTMLButtonElement).onclick = () => {
      foleyAudio.playSwitchClick(false);
      void nativeBridge.rateApp();
    };
    (this.screenEl.querySelector('#btn-replay-onboard') as HTMLButtonElement).onclick = () => {
      this.onboardingStep = 0;
      this.openOnboardingModal();
    };
  }

  private renderAbout() {
    this.screenEl.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:6px;height:100%;min-height:0;">
        <div class="hw-panel compact" style="display:flex;align-items:center;justify-content:space-between;">
          <div>
            <div class="hw-kicker">ENGINEERING CREDITS</div>
            <h2 class="hw-title" style="font-size:15px;">ABOUT F7 DEVELOPER</h2>
          </div>
          <button class="hw-btn sm" id="btn-back-hangar">BACK</button>
        </div>

        <div class="screen-scroll" style="display:flex;flex-direction:column;gap:8px;">
          <div class="hw-panel" style="text-align:center;">
            <div style="display:inline-flex;align-items:center;justify-content:center;width:82px;height:82px;border-radius:16px;background:#07060C;padding:14px;margin-bottom:8px;box-shadow:0 6px 18px rgba(0,0,0,0.35);">
              <img src="./assets/brand/f7_mark.svg" alt="F7 Developer Mark" style="width:100%;height:100%;object-fit:contain;" />
            </div>
            <div class="hw-kicker">${F7_CONFIG.developerName}</div>
            <h3 class="hw-title" style="font-size:17px;margin:2px 0 8px;">${F7_CONFIG.appName}</h3>
            <div style="font-family:var(--font-mono);font-size:11px;color:var(--ink-muted);margin-bottom:10px;">
              Version ${F7_CONFIG.versionName} (Build ${F7_CONFIG.versionCode}) • ${F7_CONFIG.packageId}
            </div>
            <p class="justified-copy" style="margin-bottom:10px;">
              Orbital Foundry: Starship Circuit is engineered by F7 Developer as a tactile portrait aerospace action and internal circuit-routing roguelite. Every spacecraft frame, modular weapon pod, iron-nickel asteroid, and machined aluminum cockpit instrument is rendered in clean unmanned NASA-punk hardware design with strictly non-musical mechanical aerospace foley.
            </p>
            <p class="justified-copy" style="margin-bottom:12px;">
              Built for smooth sixty-frames-per-second orbital responsiveness with crash-safe local auto-saving, offline Orbital Solar Collector progression, two hundred fifty-two unique avionics modules, multi-part Station-Core bosses, and respectful Google Play policy-compliant monetization.
            </p>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <button class="hw-btn primary" id="about-rate">RATE APP</button>
              <button class="hw-btn" id="about-share">SHARE GAME</button>
            </div>
          </div>
        </div>
      </div>
    `;
    (this.screenEl.querySelector('#btn-back-hangar') as HTMLButtonElement).onclick = () => {
      foleyAudio.playSwitchClick(false);
      this.navigate('hangar');
    };
    (this.screenEl.querySelector('#about-rate') as HTMLButtonElement).onclick = () => {
      foleyAudio.playSwitchClick(false);
      void nativeBridge.rateApp();
    };
    (this.screenEl.querySelector('#about-share') as HTMLButtonElement).onclick = async () => {
      foleyAudio.playSwitchClick(false);
      const ok = await nativeBridge.shareApp();
      if (ok && !nativeBridge.isAndroidNative) this.showToast('Share link copied!');
    };
  }

  private openOnboardingModal() {
    const slides = [
      {
        kicker: 'BRIEFING 1 / 3 — ORBITAL STEERING & SURGE',
        title: 'Sunlit Precision Flight',
        body: 'Glide one thumb anywhere across the orbital arena to steer your unmanned ceramic spacecraft through escalating waves of rogue probes, iron asteroids, and multi-part Station-Core Bosses. When your SURGE VENT switch hits 100%, tap it to unleash a full Mega-Volley and Cryo EMP bullet wipe.',
      },
      {
        kicker: 'BRIEFING 2 / 3 — LIVE DRAG-AND-WIRE BUS',
        title: 'Engineer Your Avionics Grid',
        body: 'Between waves, drag or tap modules across your machined aluminum backplane. Place Reactors on CORE bays (+25% pulse rate) and Weapons on POD hardpoints (+35% damage), balance heat near the 70%–95% Redline Sweet Spot (+45% power), and fuse identical chips up to Level 3.',
      },
      {
        kicker: 'BRIEFING 3 / 3 — BOSS RELICS & FOUNDRY',
        title: 'Six Frames & 252 Modules',
        body: 'Shatter Station-Core Bosses on Waves 5 and 10 to claim rule-changing golden Boss Telemetry Relics, choose strategic orbital sector routes between waves, unlock six distinct Spacecraft Frames, and claim daily orbital supplies and passive Solar Collector Titanium.',
      },
    ];

    const renderSlide = () => {
      const sl = slides[this.onboardingStep];
      const existing = document.querySelector('#modal-onboarding');
      if (existing) existing.remove();
      const backdrop = document.createElement('div');
      backdrop.id = 'modal-onboarding';
      backdrop.className = 'f7-modal-backdrop';
      backdrop.innerHTML = `
        <div class="f7-modal-card hw-panel">
          <div style="text-align:center;margin-bottom:8px;">
            <img src="./assets/brand/app_icon_192.png" alt="Orbital Foundry" style="width:62px;height:62px;border-radius:14px;box-shadow:0 4px 12px rgba(0,0,0,0.3);" />
          </div>
          <div class="hw-kicker" style="justify-content:center;width:100%;">${sl.kicker}</div>
          <h3 class="hw-title" style="text-align:center;margin:4px 0 10px;">${sl.title}</h3>
          <p class="justified-copy" style="margin-bottom:14px;">${sl.body}</p>
          <div style="display:flex;gap:8px;">
            ${this.onboardingStep > 0 ? `<button class="hw-btn" id="ob-prev" style="flex:1;">BACK</button>` : ''}
            <button class="hw-btn primary" id="ob-next" style="flex:2;">
              ${this.onboardingStep < slides.length - 1 ? 'NEXT BRIEFING ▶' : 'ENTER HANGAR ▶'}
            </button>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);

      const prevBtn = backdrop.querySelector('#ob-prev') as HTMLButtonElement | null;
      if (prevBtn) {
        prevBtn.onclick = () => {
          this.onboardingStep--;
          foleyAudio.playSwitchClick(false);
          renderSlide();
        };
      }
      (backdrop.querySelector('#ob-next') as HTMLButtonElement).onclick = () => {
        foleyAudio.playSwitchClick(true);
        if (this.onboardingStep < slides.length - 1) {
          this.onboardingStep++;
          renderSlide();
        } else {
          this.save.onboardingComplete = true;
          persistSave(this.save);
          backdrop.remove();
          if (this.isDailyRewardReady()) this.openDailyRewardsModal();
        }
      };
    };
    renderSlide();
  }

  private openDailyRewardsModal() {
    const canClaim = this.isDailyRewardReady();
    const curIdx = this.save.dailyStreakDay % 7;
    const reward = DAILY_REWARDS[curIdx];

    const backdrop = document.createElement('div');
    backdrop.className = 'f7-modal-backdrop';
    backdrop.innerHTML = `
      <div class="f7-modal-card hw-panel">
        <div class="hw-kicker">7-DAY ORBITAL SUPPLY MANIFEST</div>
        <h3 class="hw-title" style="margin:4px 0 8px;">DAILY REWARDS</h3>
        <p class="justified-copy" style="font-size:11.5px;margin-bottom:10px;">
          Check in daily to receive Foundry Titanium crates for unlocking new Spacecraft Frames and permanent Hangar upgrades.
        </p>
        <div class="daily-grid" style="margin-bottom:12px;">
          ${DAILY_REWARDS.map((d, idx) => {
            const cls = [
              'daily-cell',
              idx === 6 ? 'span-2' : '',
              idx === curIdx && canClaim ? 'current' : '',
              idx < curIdx ? 'claimed' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return `
              <div class="${cls}">
                <div style="font-size:9px;opacity:.75;">DAY ${d.day}</div>
                <div style="font-size:14px;font-weight:900;color:var(--accent-orange);">+${d.titanium}T</div>
              </div>
            `;
          }).join('')}
        </div>
        ${
          canClaim
            ? `
          <div style="display:flex;flex-direction:column;gap:6px;">
            <button class="hw-btn primary" id="dr-claim-2x">CLAIM 2X (+${reward.titanium * 2} Ti) — WATCH AD</button>
            <button class="hw-btn" id="dr-claim-1x">CLAIM +${reward.titanium} TITANIUM</button>
          </div>
        `
            : `<button class="hw-btn" id="dr-close" style="width:100%;">TODAY'S SUPPLY CLAIMED — CLOSE</button>`
        }
      </div>
    `;
    document.body.appendChild(backdrop);

    const applyClaim = (mult: number) => {
      const amt = reward.titanium * mult;
      this.save.titaniumBank += amt;
      this.save.lastDailyClaimDate = getTodayIsoDate();
      this.save.dailyStreakDay = (curIdx + 1) % 7;
      persistSave(this.save);
      foleyAudio.playChipSnap();
      nativeBridge.haptic('heavy');
      backdrop.remove();
      this.showToast(`Claimed +${amt} Foundry Titanium!`);
      if (this.currentView === 'hangar') this.renderHangar();
    };

    const c1 = backdrop.querySelector('#dr-claim-1x') as HTMLButtonElement | null;
    const c2 = backdrop.querySelector('#dr-claim-2x') as HTMLButtonElement | null;
    const cl = backdrop.querySelector('#dr-close') as HTMLButtonElement | null;
    if (c1) c1.onclick = () => applyClaim(1);
    if (c2) {
      c2.onclick = async () => {
        const res = await nativeBridge.showRewarded('2x Daily Orbital Supply');
        if (res.rewarded) applyClaim(2);
      };
    }
    if (cl) cl.onclick = () => backdrop.remove();
  }

  private openOfflineCollectorModal(summary: OfflineRewardSummary) {
    const hrs = Math.floor(summary.elapsedMinutes / 60);
    const mins = summary.elapsedMinutes % 60;
    const durTxt = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;

    const backdrop = document.createElement('div');
    backdrop.className = 'f7-modal-backdrop';
    backdrop.innerHTML = `
      <div class="f7-modal-card hw-panel" style="text-align:center;">
        <div class="hw-kicker">ORBITAL SOLAR COLLECTOR REPORT</div>
        <h3 class="hw-title" style="margin:4px 0 8px;">OFFLINE SALVAGE READY</h3>
        <p class="justified-copy" style="margin-bottom:10px;">
          While your flight deck stood on standby for <strong>${durTxt}</strong>, your autonomous Orbital Solar Collector harvested Titanium at ${summary.ratePerHour} Ti/hour.
        </p>
        <div style="font-family:var(--font-mono);font-size:26px;font-weight:900;color:var(--accent-orange);margin:8px 0 12px;">
          +${summary.baseTitanium} TITANIUM
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          <button class="hw-btn primary" id="off-2x">COLLECT 2X (+${summary.baseTitanium * 2} Ti) — WATCH AD</button>
          <button class="hw-btn" id="off-1x">COLLECT +${summary.baseTitanium} TITANIUM</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const collect = (mult: number) => {
      const amt = summary.baseTitanium * mult;
      this.save.titaniumBank += amt;
      persistSave(this.save);
      foleyAudio.playScrapClink();
      nativeBridge.haptic('medium');
      backdrop.remove();
      this.showToast(`Solar Collector deposited +${amt} Titanium!`);
      if (this.currentView === 'hangar') this.renderHangar();
    };

    (backdrop.querySelector('#off-1x') as HTMLButtonElement).onclick = () => collect(1);
    (backdrop.querySelector('#off-2x') as HTMLButtonElement).onclick = async () => {
      const res = await nativeBridge.showRewarded('2x Offline Solar Titanium');
      if (res.rewarded) collect(2);
    };
  }

  private openRemoveAdsModal() {
    const backdrop = document.createElement('div');
    backdrop.className = 'f7-modal-backdrop';
    backdrop.innerHTML = `
      <div class="f7-modal-card hw-panel">
        <div class="hw-kicker">ONE-TIME NON-CONSUMABLE LICENSE</div>
        <h3 class="hw-title" style="margin:4px 0 8px;">${IAP_CONFIG.removeAdsTitle}</h3>
        <p class="justified-copy" style="margin-bottom:12px;">${IAP_CONFIG.removeAdsDesc}</p>
        <div style="display:flex;flex-direction:column;gap:6px;">
          <button class="hw-btn primary" id="iap-buy" ${this.save.removeAdsOwned ? 'disabled' : ''}>
            ${this.save.removeAdsOwned ? 'ALREADY OWNED ✓' : `UNLOCK FOR ${IAP_CONFIG.removeAdsPriceUsd}`}
          </button>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <button class="hw-btn sm" id="iap-restore">RESTORE PURCHASE</button>
            <button class="hw-btn sm" id="iap-close">CLOSE</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    (backdrop.querySelector('#iap-buy') as HTMLButtonElement).onclick = async () => {
      foleyAudio.playSwitchClick(true);
      const res = await nativeBridge.purchaseRemoveAds();
      if (res.purchased) {
        this.save.removeAdsOwned = true;
        persistSave(this.save);
        this.syncBannerForView(this.currentView);
        backdrop.remove();
        this.showToast(res.message || 'Remove Ads unlocked!');
        if (this.currentView === 'hangar') this.renderHangar();
        if (this.currentView === 'settings') this.renderSettings();
      } else {
        this.showToast(res.message || 'Purchase not completed.');
      }
    };
    (backdrop.querySelector('#iap-restore') as HTMLButtonElement).onclick = async () => {
      const res = await nativeBridge.restorePurchases();
      if (res.purchased) {
        this.save.removeAdsOwned = true;
        persistSave(this.save);
        this.syncBannerForView(this.currentView);
        backdrop.remove();
        if (this.currentView === 'hangar') this.renderHangar();
      }
      this.showToast(res.message || 'Checked Google Play purchases.');
    };
    (backdrop.querySelector('#iap-close') as HTMLButtonElement).onclick = () => backdrop.remove();
  }

  private openPauseModal() {
    const backdrop = document.createElement('div');
    backdrop.className = 'f7-modal-backdrop';
    backdrop.innerHTML = `
      <div class="f7-modal-card hw-panel" style="max-width:340px;text-align:center;">
        <div class="hw-kicker">FLIGHT TELEMETRY PAUSED</div>
        <h3 class="hw-title" style="margin:4px 0 12px;">WAVE ${this.activeRun?.wave || 1} STANDBY</h3>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <button class="hw-btn primary" id="p-resume">RESUME ORBITAL FLIGHT ▶</button>
          <button class="hw-btn" id="p-theme">SWITCH TO ${this.save.settings.theme === 'light' ? 'DARK' : 'LIGHT'} MODE</button>
          <button class="hw-btn" id="p-retreat">SAVE & RETURN TO HANGAR</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    (backdrop.querySelector('#p-resume') as HTMLButtonElement).onclick = () => {
      foleyAudio.playSwitchClick(true);
      backdrop.remove();
      this.combatEngine?.setPaused(false);
    };
    (backdrop.querySelector('#p-theme') as HTMLButtonElement).onclick = () => {
      this.save.settings.theme = this.save.settings.theme === 'light' ? 'dark' : 'light';
      this.applyTheme(this.save.settings.theme);
      persistSave(this.save);
      foleyAudio.playSwitchClick(false);
      backdrop.remove();
      this.combatEngine?.setPaused(false);
    };
    (backdrop.querySelector('#p-retreat') as HTMLButtonElement).onclick = () => {
      foleyAudio.playSwitchClick(false);
      backdrop.remove();
      saveActiveRun(this.activeRun);
      persistSave(this.save);
      this.navigate('hangar');
    };
  }

  private openPrivacyPolicyModal() {
    const backdrop = document.createElement('div');
    backdrop.className = 'f7-modal-backdrop';
    backdrop.innerHTML = `
      <div class="f7-modal-card hw-panel">
        <div class="hw-kicker">F7 DEVELOPER DATA DISCLOSURE</div>
        <h3 class="hw-title" style="margin:4px 0 8px;">PRIVACY POLICY</h3>
        <p class="justified-copy" style="margin-bottom:8px;">
          Orbital Foundry: Starship Circuit stores all gameplay progress, avionics discoveries, unlocked spacecraft frames, and preference settings locally on your device using crash-safe versioned storage. F7 Developer does not collect personal contact profiles or sell private player records.
        </p>
        <p class="justified-copy" style="margin-bottom:12px;">
          When optional Rewarded Ads or Banner/Interstitial placements are enabled, Google Mobile Ads (AdMob) and Google Play Billing process standard device advertising and transaction tokens strictly according to Google Play Developer Program Policies. Purchasing Remove Ads permanently disables Banner and Interstitial requests.
        </p>
        <button class="hw-btn primary" id="pp-close" style="width:100%;">CLOSE</button>
      </div>
    `;
    document.body.appendChild(backdrop);
    (backdrop.querySelector('#pp-close') as HTMLButtonElement).onclick = () => backdrop.remove();
  }
}
