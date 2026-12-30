/**
 * Orbital Foundry: Starship Circuit — AAA v4 "Massive Orbital Scale & Fluid Animation" Combat Engine
 *
 * v4 Flagship Upgrades:
 *  - Multi-Layer Deep Orbital Parallax + 4 Dynamic Altitude Biomes + Silhouetted Orbital Megastructures
 *  - True 2.5D Roll/Bank Perspective (WebGL2 u_bankRoll) + Volumetric Multi-Nozzle Plasma Thrusters + RCS Puffs
 *  - Choreographed Launch Boost Drop-In (1.10x->1.0x camera), Boss Threat Pullback (0.92x),
 *    1.45s Multi-Stage Chain-Detonation Boss Death, and Wave-Clear Auto-Vacuum Warp-Out!
 *  - Coordinated Enemy Formations (V-Squadron, Shield Phalanx, Pincer Flanks + Edge Radar Chevrons)
 *  - Mid-Wave Dynamic Setpieces: Meteor Shower Corridor & Armored Cargo Freighter Intercept!
 *  - 4 Colossal Multi-Part Boss Megastructures calibrated from centralized WAVE_BALANCE_SPEC:
 *      * Wave 3 / 7 Mini-Boss: Aegis Carrier Dreadnought (launches probe waves + 2 hangar pylons)
 *      * Wave 5 Boss: Foundry Core Station (4 pylons + Phase 2 Crimson Sweep)
 *      * Wave 10 Boss: Helios Solar Array (4 mirror petals + Twin Solar Sweeps)
 *      * Wave 15+ Apex Boss: Zenith Orbital Ring-Station (6 weapon batteries + armored core shutter!)
 *  - Expanding Shockwave Rings, Asteroid Splitting into molten fragments, Weapon Pod Charge/Recoil,
 *    Solar Beam contact sparks, and Circuit-to-Ship Mega Conduit Arcs!
 */

import { ITEMS_BY_ID } from '../data/itemsCatalog';
import {
  ORBIT_ROUTES,
  SHIPS_BY_ID,
  getAscensionModifier,
  getBiomeForWave,
  getWaveBalanceProfile,
  mulberry32,
  type OrbitalBiomeDef,
  type WaveBalanceProfile,
} from '../data/shipsAndModes';
import { foleyAudio } from '../services/audioEngine';
import { nativeBridge } from '../services/nativeBridge';
import type { ActiveRunState, ItemDef, TechBonuses, ThemeMode } from '../types';
import { CircuitSimulator, type WeaponFireEvent } from './circuitEngine';
import { pbrRenderer, type DynamicPointLight } from './webglRenderer';

interface BossPylon {
  active: boolean;
  angleOffset: number;
  orbitDist: number;
  hp: number;
  maxHp: number;
  flash: number;
  x: number;
  y: number;
}

interface BossTelegraph {
  x1: number;
  y1: number;
  angle: number;
  charge: number;
  maxCharge: number;
  firing: boolean;
  fireTtl: number;
}

interface EnemyEntity {
  active: boolean;
  id: number;
  kind:
    | 'probe'
    | 'drone'
    | 'relay'
    | 'mortar'
    | 'asteroid'
    | 'debris'
    | 'freighter'
    | 'jammer'
    | 'repair_drone'
    | 'boss_aegis_carrier'
    | 'boss_foundry'
    | 'boss_helios'
    | 'boss_zenith_ring';
  spriteKey: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  radius: number;
  hp: number;
  maxHp: number;
  shield: number;
  fireCd: number;
  flash: number;
  chillTimer: number;
  phaseTimer: number;
  isBoss: boolean;
  isFragment?: boolean;
  scrapValue: number;
  pylons?: BossPylon[];
  laserCd?: number;
  hangarLaunchCd?: number;
  shutterOpen?: boolean; // Zenith Ring-Station exposed reactor core window
}

interface Projectile {
  active: boolean;
  friendly: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  pierce: number;
  ricochet: number;
  isMega: boolean;
  isCryo: boolean;
  isCrit?: boolean;
  grazed?: boolean;
  sourceTag?: string;
  style: 'rail' | 'solar' | 'flak' | 'plasma' | 'arc' | 'enemy_bolt' | 'enemy_mine';
  life: number;
  maxLife: number;
  hitIds: number[];
}

interface BoostRing {
  x: number;
  y: number;
  vy: number;
  rot: number;
  collected: boolean;
}

interface OverclockBeacon {
  x: number;
  y: number;
  vy: number;
  hp: number;
  maxHp: number;
  flash: number;
  rot: number;
}

interface BeamEffect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width: number;
  ttl: number;
  maxTtl: number;
  jagged?: boolean;
}

interface ShockwaveRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  lineW: number;
  ttl: number;
  maxTtl: number;
}

interface MeteorLaneWarning {
  x: number;
  width: number;
  ttl: number;
  maxTtl: number;
  fired: boolean;
}

interface EdgeChevron {
  x: number;
  y: number;
  side: 'left' | 'right' | 'top';
  color: string;
  ttl: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  vfxCol: number;
  vfxRow: number;
  rot: number;
  spin: number;
  life: number;
  maxLife: number;
  additive: boolean;
  color?: string;
}

interface Pickup {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'titanium' | 'solar_cell';
  value: number;
  rot: number;
  life: number;
}

interface FloatingTick {
  x: number;
  y: number;
  text: string;
  color: string;
  big: boolean;
  life: number;
  maxLife: number;
}

interface EscortSat {
  angle: number;
  orbitRadius: number;
  item: ItemDef;
  fireCd: number;
  x: number;
  y: number;
}

interface ActiveLightPulse {
  x: number;
  y: number;
  radius: number;
  r: number;
  g: number;
  b: number;
  ttl: number;
  maxTtl: number;
}

interface BossChainDetonation {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  spriteKey: string;
  rot: number;
  timer: number;
  duration: number;
  nextPopAt: number;
  isFinalCampaign: boolean;
}

interface ParallaxMegastructure {
  kind: 'truss' | 'ring' | 'crane';
  x: number;
  y: number;
  scale: number;
  speed: number;
  rot: number;
  spin: number;
}

// Per-ship exact aft nozzle coordinates (relative to ship center in CSS px)
const SHIP_NOZZLES: Record<string, Array<{ ox: number; oy: number; width: number }>> = {
  delta_interceptor: [
    { ox: -7, oy: 33, width: 7.5 },
    { ox: 7, oy: 33, width: 7.5 },
  ],
  twin_reactor: [
    { ox: -18, oy: 32, width: 8.5 },
    { ox: 18, oy: 32, width: 8.5 },
  ],
  ring_carrier: [
    { ox: -12, oy: 34, width: 7.0 },
    { ox: 0, oy: 36, width: 9.0 },
    { ox: 12, oy: 34, width: 7.0 },
  ],
  rail_barge: [
    { ox: -15, oy: 34, width: 9.5 },
    { ox: 15, oy: 34, width: 9.5 },
  ],
  solar_skimmer: [
    { ox: 0, oy: 33, width: 10.0 },
  ],
  drone_hive: [
    { ox: -13, oy: 32, width: 7.5 },
    { ox: 13, oy: 32, width: 7.5 },
  ],
};

export interface CombatHudSnapshot {
  hull: number;
  maxHull: number;
  shield: number;
  maxShield: number;
  heat: number;
  inRedline: boolean;
  overheated: boolean;
  scrap: number;
  solarCells: number;
  waveTimeLeft: number;
  waveDuration: number;
  wave: number;
  biomeLabel: string;
  bossName: string | null;
  bossHpRatio: number;
  bossPylonsLeft: number;
  bossStatusHint: string | null;
  pulsesPerSec: number;
  surgeChargePct: number;
  routeTag: string;
  solarFlareActive: boolean;
  jammerActive: boolean;
  overclockBoostSec: number;
  killChain: number;
  shieldRebootReady: boolean;
  alertBanner: string | null;
}

export interface CombatWaveResult {
  outcome: 'wave_cleared' | 'victory' | 'defeat';
  scrapEarned: number;
  solarCellsEarned: number;
  enemiesDefeated: number;
  asteroidsShattered: number;
  bossesDefeated: number;
  boostRingsPassed: number;
  pulsesRouted: number;
  megaDischarges: number;
  damageBySource: Record<string, number>;
  remainingHull: number;
  remainingShield: number;
}

export class OrbitalCombatEngine {
  private bgCanvas: HTMLCanvasElement;
  private glCanvas: HTMLCanvasElement;
  private fxCanvas: HTMLCanvasElement;
  private miniCircuitCanvas: HTMLCanvasElement | null = null;
  private bgCtx: CanvasRenderingContext2D;
  private fxCtx: CanvasRenderingContext2D;
  private width = 390;
  private height = 740;
  private dpr = 1;

  private run: ActiveRunState;
  private balance: WaveBalanceProfile;
  private biome: OrbitalBiomeDef;
  private circuit: CircuitSimulator;
  private theme: ThemeMode;
  private reducedFlash: boolean;
  private rng: () => number;
  private onHudUpdate: (snap: CombatHudSnapshot) => void;
  private onWaveFinish: (res: CombatWaveResult) => void;

  private rafId = 0;
  private running = false;
  private paused = false;
  private lastTs = 0;
  private simTime = 0;
  private hitstopTimer = 0;
  private shakeTimer = 0;
  private shakeMag = 0;

  // Cinematic Choreography & Camera Zoom State
  private phase: 'launch_intro' | 'active' | 'boss_detonate' | 'warp_out' = 'launch_intro';
  private phaseTimer = 0;
  private pendingOutcome: CombatWaveResult['outcome'] = 'wave_cleared';
  private camZoom = 1.1;
  private targetCamZoom = 1.0;
  private alertBanner: string | null = null;
  private alertBannerTimer = 0;
  private bossChain: BossChainDetonation | null = null;

  // Player state
  private px = 195;
  private py = 560;
  private pvx = 0;
  private pvy = 0;
  private bankAngle = 0;
  private bankRoll = 0; // -1..1 passed to WebGL2 2.5D roll-bank shader!
  private thrustPower = 1.0;
  private hull = 100;
  private maxHull = 100;
  private shield = 50;
  private maxShield = 50;
  private invulnTimer = 0;
  private playerFlash = 0;
  private shieldImpactTimer = 0;
  private shieldImpactAngle = -Math.PI * 0.5;
  private moveSpeed = 310;
  private pickupRange = 95;
  private scrapBonusMult = 1.0;

  // Active Tactical Switch (Dual-Mode: 50% Quick Cryo-Dash vs 100% Full EMP Surge Vent!)
  private surgeCharge = 0;
  private readonly surgeRequired = 22;
  private surgeFlareTimer = 0;
  private dashTimer = 0;
  private overclockBoostTimer = 0;
  private jammerActive = false;
  private killChain = 0;
  private killChainTimer = 0;
  private smokeCd = 0;
  private ricoEchoCounter = 0;

  // Solar Flare periodic orbital weather event
  private solarFlareTimer = 0;
  private solarFlareActive = false;

  // Input state
  private pointerActive = false;
  private pointerId = -1;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private keys = new Set<string>();
  private rcsPuffCd = 0;

  // Mounted wing weapon pods with live gimbal angle, recoil & charge-up glow!
  private mountedPods: Array<{
    spriteKey: string;
    ox: number;
    oy: number;
    aimRot: number;
    recoil: number;
    chargeGlow: number;
  }> = [];
  private escorts: EscortSat[] = [];

  // Wave & entity pools
  private waveDuration = 40;
  private waveElapsed = 0;
  private spawnTimer = 0.6;
  private formationCounter = 0;
  private midEventTriggered = false;
  private bossSpawned = false;
  private bossDefeatedInWave = false;
  private nextEnemyId = 1;
  private enemies: EnemyEntity[] = [];
  private projectiles: Projectile[] = [];
  private beams: BeamEffect[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private meteorLanes: MeteorLaneWarning[] = [];
  private chevrons: EdgeChevron[] = [];
  private telegraphs: BossTelegraph[] = [];
  private particles: Particle[] = [];
  private pickups: Pickup[] = [];
  private ticks: FloatingTick[] = [];
  private lightPulses: ActiveLightPulse[] = [];
  private parallaxProps: ParallaxMegastructure[] = [];
  private boostRings: BoostRing[] = [];
  private overclockBeacons: OverclockBeacon[] = [];
  private dashGhosts: Array<{ x: number; y: number; rot: number; roll: number; ttl: number; maxTtl: number }> = [];
  private dashGhostCd = 0;
  private arenaEventTimer = 11;
  private touchSensitivity = 1.15;
  private thumbOffset = true;
  private hullTint: [number, number, number] = [1, 1, 1];

  // Telemetry counters
  private scrapEarned = 0;
  private solarCellsEarned = 0;
  private enemiesDefeated = 0;
  private asteroidsShattered = 0;
  private bossesDefeated = 0;
  private boostRingsPassed = 0;
  private pulsesRouted = 0;
  private megaDischarges = 0;
  private damageBySource: Record<string, number> = {};
  private hudEmitAccum = 0;
  private railShotCounter = 0;

  private boundResize: () => void;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundPtrDown: (e: PointerEvent) => void;
  private boundPtrMove: (e: PointerEvent) => void;
  private boundPtrUp: (e: PointerEvent) => void;

  constructor(opts: {
    bgCanvas: HTMLCanvasElement;
    glCanvas: HTMLCanvasElement;
    fxCanvas: HTMLCanvasElement;
    miniCircuitCanvas: HTMLCanvasElement | null;
    run: ActiveRunState;
    theme: ThemeMode;
    reducedFlash: boolean;
    hangarUpgrades: { hullPlating: number; reactorOutput: number; scrapMagnet: number };
    techBonuses?: TechBonuses;
    touchSensitivity?: number;
    thumbOffset?: boolean;
    hullTint?: [number, number, number];
    onHudUpdate: (snap: CombatHudSnapshot) => void;
    onWaveFinish: (res: CombatWaveResult) => void;
  }) {
    this.bgCanvas = opts.bgCanvas;
    this.glCanvas = opts.glCanvas;
    this.fxCanvas = opts.fxCanvas;
    this.miniCircuitCanvas = opts.miniCircuitCanvas;
    this.bgCtx = this.bgCanvas.getContext('2d')!;
    this.fxCtx = this.fxCanvas.getContext('2d')!;
    this.run = opts.run;
    this.theme = opts.theme;
    this.reducedFlash = opts.reducedFlash;
    this.touchSensitivity = opts.touchSensitivity ?? 1.15;
    this.thumbOffset = opts.thumbOffset ?? true;
    this.hullTint = opts.hullTint ?? [1, 1, 1];
    this.onHudUpdate = opts.onHudUpdate;
    this.onWaveFinish = opts.onWaveFinish;

    this.balance = getWaveBalanceProfile(opts.run.wave, opts.run.mode);
    this.biome = getBiomeForWave(opts.run.mode === 'boss_rush' ? opts.run.wave * 3 : opts.run.wave);
    this.rng = mulberry32((opts.run.seed ^ (opts.run.wave * 2654435761)) >>> 0);
    this.circuit = new CircuitSimulator(
      opts.run.shipId,
      opts.run.placedChips,
      opts.run.relicIds,
      opts.hangarUpgrades.reactorOutput,
      opts.run.bossRelicIds || [],
      opts.run.unlockedSlots || [],
      opts.techBonuses
    );

    const tech = opts.techBonuses;
    const ship = SHIPS_BY_ID[opts.run.shipId] || SHIPS_BY_ID.delta_interceptor;
    const sum = this.circuit.summary;
    const route = ORBIT_ROUTES[opts.run.selectedRoute || 'standard'];
    const hullBonus = tech ? tech.maxHullBonus : opts.hangarUpgrades.hullPlating * 18;
    const shieldBonus = tech ? tech.maxShieldBonus : 0;
    const speedTechPct = tech ? tech.moveSpeedPct : 0;
    const pickupBonus = tech ? tech.pickupRangeBonusPx : opts.hangarUpgrades.scrapMagnet * 16;
    const scrapTechPct = tech ? tech.scrapYieldPct : 0;

    this.maxHull = ship.baseHull + sum.totalMaxHullBonus + hullBonus;
    this.maxShield = ship.baseShield + sum.totalMaxShieldBonus + shieldBonus;
    this.hull = Math.min(this.maxHull, opts.run.hull > 0 ? opts.run.hull : this.maxHull);
    this.shield = this.maxShield;
    this.moveSpeed = 308 * ship.baseSpeed * (1 + (sum.moveSpeedBonusPct + speedTechPct) / 100);
    this.pickupRange = (98 + pickupBonus) * (1 + sum.pickupRangeBonusPct / 100);
    const asc = getAscensionModifier(opts.run.ascension);
    this.scrapBonusMult = 1 + (sum.scrapBonusPct + asc.titaniumBonusPct + route.scrapBonusPct + scrapTechPct) / 100;
    this.waveDuration = this.balance.durationSec;
    if (tech && tech.startSurgePct > 0) {
      this.surgeCharge = Math.round((this.surgeRequired * tech.startSurgePct) / 100);
    }

    const podOffsets = [
      { ox: -22, oy: -4 },
      { ox: 22, oy: -4 },
      { ox: -32, oy: 12 },
      { ox: 32, oy: 12 },
    ];
    let pIdx = 0;
    for (const c of opts.run.placedChips) {
      const def = ITEMS_BY_ID[c.itemId];
      if (def?.category === 'weapon' && pIdx < podOffsets.length) {
        const key =
          def.weaponType === 'solar_mirror'
            ? 'pod_solar_mirror'
            : def.weaponType === 'flak_cannon'
              ? 'pod_flak_cannon'
              : def.weaponType === 'plasma_torch' || def.weaponType === 'arc_emitter'
                ? 'pod_plasma_torch'
                : 'pod_railgun';
        this.mountedPods.push({ spriteKey: key, ...podOffsets[pIdx++], aimRot: 0, recoil: 0, chargeGlow: 0 });
      }
    }

    let totalSats = 0;
    for (const satGroup of sum.escortSatellites) {
      for (let i = 0; i < satGroup.count && totalSats < 6; i++) {
        this.escorts.push({
          angle: (totalSats * Math.PI * 2) / 6,
          orbitRadius: 56 + (totalSats % 2) * 14,
          item: satGroup.item,
          fireCd: 0.4 + totalSats * 0.25,
          x: this.px,
          y: this.py,
        });
        totalSats++;
      }
    }

    // Seed Multi-Layer Deep Orbital Parallax Megastructures!
    this.parallaxProps = [
      { kind: 'ring', x: 0.78, y: 0.28, scale: 1.0, speed: 12, rot: 0.2, spin: 0.08 },
      { kind: 'truss', x: 0.14, y: 0.55, scale: 1.0, speed: 24, rot: -0.35, spin: 0 },
      { kind: 'crane', x: 0.86, y: 0.85, scale: 0.9, speed: 32, rot: 0.15, spin: 0.03 },
    ];

    pbrRenderer.attachCanvas(this.glCanvas);

    this.boundResize = () => this.resize();
    this.boundKeyDown = (e) => {
      this.keys.add(e.code);
      if (e.code === 'Space' && this.surgeCharge >= Math.ceil(this.surgeRequired * 0.5)) {
        this.triggerTacticalSurgeVent();
      }
    };
    this.boundKeyUp = (e) => this.keys.delete(e.code);
    this.boundPtrDown = (e) => this.handlePointerDown(e);
    this.boundPtrMove = (e) => this.handlePointerMove(e);
    this.boundPtrUp = (e) => this.handlePointerUp(e);

    window.addEventListener('resize', this.boundResize);
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    this.fxCanvas.addEventListener('pointerdown', this.boundPtrDown);
    window.addEventListener('pointermove', this.boundPtrMove);
    window.addEventListener('pointerup', this.boundPtrUp);
    window.addEventListener('pointercancel', this.boundPtrUp);

    this.resize();
    this.px = this.width * 0.5;
    // Start below frame for dramatic Launch Boost Drop-In choreography!
    this.py = this.height + 68;
    this.phase = 'launch_intro';
    this.phaseTimer = 0;
    this.camZoom = 1.1;
    this.targetCamZoom = 1.0;
    this.showAlert(`${this.biome.altitudeLabel} // WAVE ${opts.run.wave}`, 1.7);
  }

  setTheme(theme: ThemeMode) {
    this.theme = theme;
  }

  setPaused(p: boolean) {
    this.paused = p;
    if (!p) this.lastTs = performance.now();
  }

  private showAlert(text: string, duration = 2.1) {
    this.alertBanner = text;
    this.alertBannerTimer = duration;
    this.emitHud();
  }

  private spawnShockwave(x: number, y: number, maxR: number, color: string, lineW = 3.5, duration = 0.34) {
    if (this.shockwaves.length > 18) this.shockwaves.shift();
    this.shockwaves.push({ x, y, r: 8, maxR, color, lineW, ttl: duration, maxTtl: duration });
  }

  /**
   * Dual-Mode Active Tactical Switch:
   *  - 100% Charge: Full EMP SURGE VENT (bullet wipe + all-weapons Mega Volley + 100% thermal reset!)
   *  - 50%-99% Charge: Quick CRYO-DASH (spends 50% gauge, vents 55% heat, +65% speed & 0.45s dodge i-frames!)
   */
  triggerTacticalSurgeVent(): 'full' | 'dash' | null {
    if (!this.running || this.paused || this.phase === 'warp_out') return null;
    const halfReq = Math.ceil(this.surgeRequired * 0.5);
    if (this.surgeCharge < halfReq) return null;

    if (this.surgeCharge < this.surgeRequired) {
      // Quick 50% Cryo-Dash Vent!
      this.surgeCharge = Math.max(0, this.surgeCharge - halfReq);
      this.circuit.triggerCryoDashVent();
      this.dashTimer = 0.9;
      this.invulnTimer = Math.max(this.invulnTimer, 0.45);
      this.surgeFlareTimer = 0.48;
      this.spawnShockwave(this.px, this.py, 115, '#22D3EE', 4.0, 0.28);
      this.emitDynamicLight(this.px, this.py, 210, 0.2, 0.85, 1.0, 0.32);
      foleyAudio.playCryoVent();
      nativeBridge.haptic('medium');
      this.emitHud();
      return 'dash';
    }

    this.surgeCharge = 0;
    this.surgeFlareTimer = 0.78;
    const events = this.circuit.triggerThermalVentAndSurge();
    for (const ev of events) {
      this.executeWeaponFire(ev);
    }
    for (const pr of this.projectiles) {
      if (!pr.friendly && Math.hypot(pr.x - this.px, pr.y - this.py) < 290) {
        pr.active = false;
        this.spawnVfx(pr.x, pr.y, 3, 3, 28, 0.18);
      }
    }
    for (const e of this.enemies) {
      if (e.active && Math.hypot(e.x - this.px, e.y - this.py) < 275) {
        this.damageEnemy(e, 38, true, true, false, 'EMP Surge Vent');
      }
    }
    this.spawnShockwave(this.px, this.py, 295, '#38BDF8', 6.0, 0.42);
    this.spawnShockwave(this.px, this.py, 220, '#FACC15', 3.5, 0.34);
    this.spawnVfx(this.px, this.py, 2, 3, 260, 0.48);
    this.emitDynamicLight(this.px, this.py, 340, 0.3, 0.88, 1.0, 0.5);
    this.shakeTimer = 0.26;
    this.shakeMag = 8.0;
    foleyAudio.playCryoVent();
    nativeBridge.haptic('heavy');
    this.emitHud();
    return 'full';
  }

  triggerEmergencyShieldReboot() {
    this.run.shieldRebootUsed = true;
    this.shield = this.maxShield;
    this.hull = Math.min(this.maxHull, Math.max(this.hull, Math.round(this.maxHull * 0.48)));
    this.invulnTimer = 2.6;
    for (const pr of this.projectiles) {
      if (!pr.friendly) pr.active = false;
    }
    this.spawnShockwave(this.px, this.py, 240, '#38BDF8', 5.0, 0.45);
    this.spawnVfx(this.px, this.py, 2, 3, 195, 0.55);
    this.emitDynamicLight(this.px, this.py, 280, 0.25, 0.78, 1.0, 0.42);
    foleyAudio.playMegaCapacitor();
    nativeBridge.haptic('heavy');
    this.emitHud();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTs = performance.now();
    foleyAudio.playThrusterBoost();
    this.emitHud();
    const loop = (ts: number) => {
      if (!this.running) return;
      const rawDt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      if (!this.paused) this.update(rawDt);
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  destroy() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    this.fxCanvas.removeEventListener('pointerdown', this.boundPtrDown);
    window.removeEventListener('pointermove', this.boundPtrMove);
    window.removeEventListener('pointerup', this.boundPtrUp);
    window.removeEventListener('pointercancel', this.boundPtrUp);
  }

  private resize() {
    const rect = this.fxCanvas.parentElement?.getBoundingClientRect();
    this.width = Math.max(300, Math.round(rect?.width || window.innerWidth));
    this.height = Math.max(460, Math.round(rect?.height || window.innerHeight));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);

    for (const cv of [this.bgCanvas, this.glCanvas, this.fxCanvas]) {
      cv.width = Math.round(this.width * this.dpr);
      cv.height = Math.round(this.height * this.dpr);
      cv.style.width = `${this.width}px`;
      cv.style.height = `${this.height}px`;
    }
    this.bgCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.fxCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.px = Math.max(30, Math.min(this.width - 30, this.px));
    if (this.phase !== 'launch_intro' && this.phase !== 'warp_out') {
      this.py = Math.max(85, Math.min(this.height - 65, this.py));
    }
  }

  private handlePointerDown(e: PointerEvent) {
    foleyAudio.unlock();
    this.pointerActive = true;
    this.pointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    // Ergonomic Thumb Lift Offset on touchscreens so finger never covers spacecraft hitbox!
    if (this.thumbOffset && e.pointerType === 'touch' && this.phase === 'active') {
      const rect = this.fxCanvas.getBoundingClientRect();
      const ty = e.clientY - rect.top;
      if (Math.abs(ty - this.py) < 26) {
        this.py = Math.max(88, this.py - 28);
      }
    }
  }

  private handlePointerMove(e: PointerEvent) {
    if (!this.pointerActive || e.pointerId !== this.pointerId || this.paused || this.phase === 'warp_out') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    const sens = this.touchSensitivity * (this.dashTimer > 0 ? 1.3 : 1.0);
    this.px = Math.max(28, Math.min(this.width - 28, this.px + dx * sens));
    if (this.phase !== 'launch_intro') {
      this.py = Math.max(88, Math.min(this.height - 68, this.py + dy * sens));
    }
    this.pvx = dx * 28;
    this.pvy = dy * 28;
    if (Math.abs(dx) > 2.2 && this.rcsPuffCd <= 0) {
      this.spawnRcsPuff(dx > 0 ? -1 : 1);
      this.rcsPuffCd = 0.075;
    }
  }

  private handlePointerUp(e: PointerEvent) {
    if (e.pointerId === this.pointerId) {
      this.pointerActive = false;
      this.pointerId = -1;
    }
  }

  private emitDynamicLight(x: number, y: number, radius: number, r: number, g: number, b: number, ttl: number) {
    if (this.lightPulses.length >= 6) this.lightPulses.shift();
    this.lightPulses.push({ x, y, radius, r, g, b, ttl, maxTtl: ttl });
  }

  private spawnRcsPuff(side: number) {
    this.particles.push({
      x: this.px + side * 24,
      y: this.py + 8,
      vx: side * (62 + Math.random() * 44),
      vy: 38 + Math.random() * 35,
      size: 16 + Math.random() * 11,
      vfxCol: Math.floor(Math.random() * 4),
      vfxRow: 0,
      rot: side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
      spin: 0,
      life: 0.24,
      maxLife: 0.24,
      additive: true,
    });
  }

  private spawnVfx(x: number, y: number, col: number, row: number, size: number, life: number) {
    if (this.particles.length > 240) return;
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size,
      vfxCol: col,
      vfxRow: row,
      rot: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 4,
      life,
      maxLife: life,
      additive: true,
    });
  }

  private spawnDebrisBurst(x: number, y: number, count: number, color: string, isBoss = false) {
    for (let i = 0; i < count && this.particles.length < 260; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (isBoss ? 120 : 65) + Math.random() * (isBoss ? 250 : 140);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: (isBoss ? 10 : 5) + Math.random() * 7,
        vfxCol: -1,
        vfxRow: -1,
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 14,
        life: 0.35 + Math.random() * 0.48,
        maxLife: 0.85,
        additive: false,
        color,
      });
    }
    this.spawnVfx(x, y, isBoss ? 1 : 0, 3, isBoss ? 185 : 66, isBoss ? 0.55 : 0.26);
    this.emitDynamicLight(x, y, isBoss ? 360 : 190, 1.0, 0.52, 0.14, isBoss ? 0.52 : 0.22);
  }

  private beginWarpOut(outcome: CombatWaveResult['outcome']) {
    if (this.phase === 'warp_out') return;
    this.phase = 'warp_out';
    this.phaseTimer = 0;
    this.pendingOutcome = outcome;
    this.telegraphs = [];
    this.meteorLanes = [];
    for (const pr of this.projectiles) {
      if (!pr.friendly) pr.active = false;
    }
    this.showAlert(outcome === 'victory' ? 'ORBIT SECURED // EXTRACTING' : `WAVE ${this.run.wave} CLEARED // DOCKING`, 1.1);
    foleyAudio.playThrusterBoost();
  }

  private update(dt: number) {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    this.simTime += dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.playerFlash > 0) this.playerFlash = Math.max(0, this.playerFlash - dt * 5);
    if (this.shieldImpactTimer > 0) this.shieldImpactTimer = Math.max(0, this.shieldImpactTimer - dt * 2.8);
    if (this.rcsPuffCd > 0) this.rcsPuffCd -= dt;
    if (this.shakeTimer > 0) this.shakeTimer -= dt;
    if (this.surgeFlareTimer > 0) this.surgeFlareTimer = Math.max(0, this.surgeFlareTimer - dt);
    if (this.alertBannerTimer > 0) {
      this.alertBannerTimer -= dt;
      if (this.alertBannerTimer <= 0) this.alertBanner = null;
    }

    // Smooth camera zoom interpolation (Launch settle 1.10->1.0, Boss pullback 1.0->0.92, Warp-out 1.0->1.06)
    const hasBoss = this.enemies.some((e) => e.isBoss && e.active) || !!this.bossChain;
    this.targetCamZoom =
      this.phase === 'launch_intro' ? 1.0 : this.phase === 'warp_out' ? 1.06 : hasBoss ? 0.92 : 1.0;
    this.camZoom += (this.targetCamZoom - this.camZoom) * Math.min(1, dt * 4.5);

    // Advance deep parallax megastructures
    const speedBoost = this.phase === 'launch_intro' ? 2.6 : this.phase === 'warp_out' ? 4.2 : 1.0;
    for (const pr of this.parallaxProps) {
      pr.y += ((pr.speed * speedBoost) / Math.max(400, this.height)) * dt;
      pr.rot += pr.spin * dt;
      if (pr.y > 1.32) {
        pr.y = -0.32;
        pr.x = 0.14 + this.rng() * 0.72;
      }
    }

    // CHOREOGRAPHY PHASE 1: Launch Boost Entry (0.72s)
    if (this.phase === 'launch_intro') {
      this.phaseTimer += dt;
      const t = Math.min(1, this.phaseTimer / 0.72);
      const easeOut = 1 - Math.pow(1 - t, 3);
      const targetY = this.height * 0.74;
      this.py = (this.height + 68) * (1 - easeOut) + targetY * easeOut;
      this.thrustPower = 2.2 - easeOut * 1.1;
      if (t >= 1) {
        this.phase = 'active';
        this.spawnShockwave(this.px, this.py + 28, 72, '#38BDF8', 2.6, 0.28);
      }
      this.updateEffects(dt);
      return;
    }

    // CHOREOGRAPHY PHASE 3: Wave-Clear Auto-Vacuum + Afterburner Warp-Out (0.85s)
    if (this.phase === 'warp_out') {
      this.phaseTimer += dt;
      // Hyper-magnet all remaining Titanium & Solar Cells straight into the ship!
      for (let i = this.pickups.length - 1; i >= 0; i--) {
        const pk = this.pickups[i];
        const dx = this.px - pk.x;
        const dy = this.py - pk.y;
        const dist = Math.hypot(dx, dy);
        pk.x += (dx / Math.max(1, dist)) * 960 * dt;
        pk.y += (dy / Math.max(1, dist)) * 960 * dt;
        if (dist < 34) {
          if (pk.kind === 'solar_cell') this.solarCellsEarned++;
          else this.scrapEarned += Math.max(1, Math.round(pk.value * this.scrapBonusMult));
          foleyAudio.playScrapClink();
          this.pickups.splice(i, 1);
        }
      }
      this.thrustPower = 2.5;
      if (this.phaseTimer > 0.34) {
        const accel = (this.phaseTimer - 0.34) / 0.51;
        this.py -= (420 + accel * 1150) * dt;
      }
      this.updateEffects(dt);
      if (this.phaseTimer >= 0.85) {
        this.finishWave(this.pendingOutcome);
      }
      return;
    }

    // CHOREOGRAPHY PHASE 2B: 1.45s Multi-Stage Boss Chain Detonation!
    if (this.bossChain && this.bossChain.active) {
      const bc = this.bossChain;
      bc.timer += dt;
      this.shakeTimer = 0.14;
      this.shakeMag = 6 + (bc.timer / bc.duration) * 8;
      if (bc.timer >= bc.nextPopAt && bc.timer < bc.duration - 0.1) {
        bc.nextPopAt = bc.timer + 0.16;
        const a = Math.random() * Math.PI * 2;
        const dist = Math.random() * bc.radius * 0.85;
        const ex = bc.x + Math.cos(a) * dist;
        const ey = bc.y + Math.sin(a) * dist;
        this.spawnDebrisBurst(ex, ey, 10, '#F59E0B', false);
        this.spawnShockwave(ex, ey, 95, '#FACC15', 3.5, 0.28);
        this.hitstopTimer = 0.022;
        foleyAudio.playExplosion(false);
        nativeBridge.haptic('medium');
      }
      if (bc.timer >= bc.duration) {
        // FINAL COLOSSAL CORE SHATTER!
        bc.active = false;
        this.bossChain = null;
        this.bossDefeatedInWave = true;
        this.hitstopTimer = 0.036;
        this.shakeTimer = 0.52;
        this.shakeMag = 14;
        foleyAudio.playExplosion(true);
        nativeBridge.haptic('heavy');
        this.spawnDebrisBurst(bc.x, bc.y, 46, '#EA580C', true);
        this.spawnShockwave(bc.x, bc.y, 320, '#F59E0B', 7.5, 0.55);
        this.spawnShockwave(bc.x, bc.y, 240, '#FFFFFF', 4.5, 0.42);
        this.emitDynamicLight(bc.x, bc.y, 420, 1.0, 0.72, 0.22, 0.65);

        // Golden Titanium & Solar Cell Fountain!
        const dropCount = this.balance.isMiniBoss ? 9 : 14;
        for (let k = 0; k < dropCount; k++) {
          const a = (k * Math.PI * 2) / dropCount + Math.random() * 0.2;
          const spd = 85 + Math.random() * 80;
          this.pickups.push({
            x: bc.x + Math.cos(a) * 22,
            y: bc.y + Math.sin(a) * 22,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            kind: k % 4 === 0 ? 'solar_cell' : 'titanium',
            value: k % 4 === 0 ? 1 : 6,
            rot: Math.random() * 6,
            life: 16,
          });
        }
        this.phase = 'active';
        // After a brief moment to collect or watch scatter, warp out cleanly!
        const nextOutcome: CombatWaveResult['outcome'] = bc.isFinalCampaign ? 'victory' : 'wave_cleared';
        window.setTimeout(() => {
          if (this.running && this.phase === 'active') this.beginWarpOut(nextOutcome);
        }, 620);
      }
      this.updatePickups(dt);
      this.updateEffects(dt);
      return;
    }

    // ACTIVE COMBAT LOOP
    this.waveElapsed += dt;
    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      this.dashGhostCd -= dt;
      if (this.dashGhostCd <= 0 && this.dashGhosts.length < 6) {
        this.dashGhostCd = 0.065;
        this.dashGhosts.push({
          x: this.px,
          y: this.py,
          rot: this.bankAngle,
          roll: this.bankRoll,
          ttl: 0.24,
          maxTtl: 0.24,
        });
      }
    }
    for (let i = this.dashGhosts.length - 1; i >= 0; i--) {
      this.dashGhosts[i].ttl -= dt;
      if (this.dashGhosts[i].ttl <= 0) this.dashGhosts.splice(i, 1);
    }
    if (this.overclockBoostTimer > 0) this.overclockBoostTimer = Math.max(0, this.overclockBoostTimer - dt);
    if (this.killChainTimer > 0) {
      this.killChainTimer -= dt;
      if (this.killChainTimer <= 0) this.killChain = 0;
    }

    // Hull Stress VFX (<35% Hull): subtle smoke puffs & blue ceramic micro-sparks!
    if (this.hull / Math.max(1, this.maxHull) < 0.35) {
      this.smokeCd -= dt;
      if (this.smokeCd <= 0 && this.particles.length < 230) {
        this.smokeCd = 0.14;
        this.particles.push({
          x: this.px + (Math.random() - 0.5) * 26,
          y: this.py + (Math.random() - 0.5) * 14,
          vx: (Math.random() - 0.5) * 18,
          vy: 42 + Math.random() * 25,
          size: 7 + Math.random() * 5,
          vfxCol: -1,
          vfxRow: -1,
          rot: Math.random() * 6,
          spin: (Math.random() - 0.5) * 4,
          life: 0.45,
          maxLife: 0.45,
          additive: false,
          color: Math.random() < 0.28 ? '#38BDF8' : 'rgba(148,163,184,0.65)',
        });
      }
    }

    // Periodic Solar Flare Orbit Sector Event
    const route = ORBIT_ROUTES[this.run.selectedRoute || 'standard'];
    if (route.solarBoost) {
      this.solarFlareTimer += dt;
      const cycle = this.solarFlareTimer % 18;
      this.solarFlareActive = cycle >= 4 && cycle <= 14;
    } else {
      this.solarFlareActive = false;
    }

    // Keyboard movement alongside 1-thumb drag (honors Quick Cryo-Dash 1.65x burst!)
    const effMoveSpd = this.moveSpeed * (this.dashTimer > 0 ? 1.65 : 1.0);
    let kx = 0;
    let ky = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) kx -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) kx += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) ky -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) ky += 1;
    if (kx !== 0 || ky !== 0) {
      const mag = Math.hypot(kx, ky);
      this.pvx = (kx / mag) * effMoveSpd;
      this.pvy = (ky / mag) * effMoveSpd;
      this.px = Math.max(28, Math.min(this.width - 28, this.px + this.pvx * dt));
      this.py = Math.max(88, Math.min(this.height - 68, this.py + this.pvy * dt));
      if (Math.abs(kx) > 0 && this.rcsPuffCd <= 0) {
        this.spawnRcsPuff(kx > 0 ? -1 : 1);
        this.rcsPuffCd = 0.1;
      }
    } else if (!this.pointerActive) {
      this.pvx *= 0.82;
      this.pvy *= 0.82;
    }

    const targetBank = Math.max(-0.24, Math.min(0.24, this.pvx * 0.00085));
    this.bankAngle += (targetBank - this.bankAngle) * Math.min(1, dt * 14);
    const targetRoll = Math.max(-1, Math.min(1, this.pvx / 220));
    this.bankRoll += (targetRoll - this.bankRoll) * Math.min(1, dt * 11);
    const targetThrust = this.surgeFlareTimer > 0 || this.dashTimer > 0 ? 2.0 : this.pvy < -30 ? 1.55 : this.pvy > 40 ? 0.72 : 1.05;
    this.thrustPower += (targetThrust - this.thrustPower) * Math.min(1, dt * 10);

    // Update wing weapon pod gimbal tracking, recoil spring & charge glow!
    const nearestForGimbal = this.findNearestEnemy(this.px, this.py, 520);
    for (const pod of this.mountedPods) {
      pod.recoil = Math.max(0, pod.recoil - dt * 26);
      pod.chargeGlow = Math.max(0, pod.chargeGlow - dt * 4.5);
      const wantRot = nearestForGimbal
        ? Math.max(-0.55, Math.min(0.55, Math.atan2(nearestForGimbal.y - this.py, nearestForGimbal.x - this.px) + Math.PI * 0.5))
        : this.bankAngle;
      pod.aimRot += (wantRot - pod.aimRot) * Math.min(1, dt * 12);
    }

    // 1. STEP LIVE INTERNAL CIRCUIT ENGINE (EMP Jammer 0.75x vs Overclock Beacon 2.0x!)
    this.jammerActive = this.enemies.some((e) => e.active && e.kind === 'jammer' && e.y > 0);
    const extClock = (this.jammerActive ? 0.75 : 1.0) * (this.overclockBoostTimer > 0 ? 2.0 : 1.0);
    const circRes = this.circuit.step(dt, this.simTime, false, extClock);
    this.pulsesRouted += circRes.pulsesCreated;
    this.megaDischarges += circRes.megaDischarges;
    this.surgeCharge = Math.min(this.surgeRequired, this.surgeCharge + circRes.pulsesCreated);

    if (circRes.megaDischarges > 0) {
      foleyAudio.playMegaCapacitor();
      nativeBridge.haptic('medium');
      this.spawnShockwave(this.px, this.py - 12, 86, '#FACC15', 3.0, 0.26);
      this.emitDynamicLight(this.px, this.py - 18, 230, 1.0, 0.78, 0.18, 0.25);
      this.beams.push({
        x1: 38,
        y1: this.height - 46,
        x2: this.px,
        y2: this.py + 8,
        color: '#FACC15',
        width: 3.4,
        ttl: 0.18,
        maxTtl: 0.18,
        jagged: true,
      });
      // DRONE-SWARM TIER 2 SIGNATURE EFFECT: Synchronized twin laser salvos from ALL escort satellites!
      if (this.circuit.getSynergyTier('Drone-Swarm') >= 2) {
        for (const sat of this.escorts) {
          const t = this.findNearestEnemy(sat.x, sat.y, 480);
          if (t) {
            const ang = Math.atan2(t.y - sat.y, t.x - sat.x);
            for (const off of [-0.09, 0.09]) {
              this.spawnFriendlyProjectile(
                sat.x,
                sat.y,
                Math.cos(ang + off) * 620,
                Math.sin(ang + off) * 620,
                (sat.item.stats.damage || 16) * 1.4,
                2,
                1,
                true,
                sat.item.tags.includes('Cryo-Cool'),
                'solar',
                false,
                `[${sat.item.code}] ${sat.item.name}`
              );
            }
          }
        }
      }
    }

    const solarShdMult = this.solarFlareActive ? 2.0 : 1.0;
    if (circRes.shieldRestored > 0) {
      const wasFull = this.shield >= this.maxShield - 0.5;
      this.shield = Math.min(this.maxShield, this.shield + circRes.shieldRestored * solarShdMult);
      if (wasFull && this.circuit.getSynergyTier('Shield-Pulse') >= 2 && Math.random() < 0.35) {
        this.triggerShieldPulseWave();
      }
    }

    for (const ev of circRes.weaponFires) {
      this.executeWeaponFire(ev);
    }

    // 2. AUTONOMOUS ESCORT MICRO-SATELLITES
    const droneTier = this.circuit.getSynergyTier('Drone-Swarm');
    const satBossRelic = this.circuit.hasBossRelic('br_escort_overdrive') ? 1.4 : 1.0;
    const satRateMult = (this.run.shipId === 'drone_hive' ? 1.3 : 1.0) * (droneTier >= 1 ? 1.25 : 1.0) * satBossRelic;
    const satDmgMult = droneTier === 3 ? 1.65 : 1.0;
    for (const sat of this.escorts) {
      sat.angle += dt * 1.65;
      sat.x = this.px + Math.cos(sat.angle) * sat.orbitRadius;
      sat.y = this.py + Math.sin(sat.angle) * (sat.orbitRadius * 0.72);
      sat.fireCd -= dt * satRateMult;
      if (sat.fireCd <= 0 && this.enemies.length > 0) {
        sat.fireCd = 0.72;
        const target = this.findNearestEnemy(sat.x, sat.y, 420);
        if (target) {
          const ang = Math.atan2(target.y - sat.y, target.x - sat.x);
          this.spawnFriendlyProjectile(
            sat.x,
            sat.y,
            Math.cos(ang) * 560,
            Math.sin(ang) * 560,
            (sat.item.stats.damage || 14) * satDmgMult,
            1,
            sat.item.stats.ricochet || 0,
            false,
            sat.item.tags.includes('Cryo-Cool'),
            sat.item.weaponType === 'solar_mirror' ? 'solar' : 'rail',
            false,
            `[${sat.item.code}] ${sat.item.name}`
          );
        }
      }
    }

    // 3. WAVE DIRECTOR: 4 BOSS MEGASTRUCTURES + FORMATIONS + MID-WAVE EVENTS!
    const hasWaveBoss = this.balance.bossKind !== null;
    if (hasWaveBoss && !this.bossSpawned && this.waveElapsed >= 2.2) {
      this.spawnWaveBoss();
    }

    // Mid-wave Dynamic Setpiece Event (~44% into non-boss waves!)
    if (!hasWaveBoss && !this.midEventTriggered && this.waveElapsed >= this.waveDuration * 0.44) {
      this.midEventTriggered = true;
      if (this.run.wave % 2 === 0 || this.run.selectedRoute === 'asteroid_belt') {
        this.triggerMeteorCorridorEvent();
      } else {
        this.spawnArmoredCargoFreighter();
      }
    }

    const asc = getAscensionModifier(this.run.ascension);
    const aliveNonBoss = this.enemies.filter((e) => e.active && !e.isBoss).length;
    this.spawnTimer -= dt;
    if (
      this.spawnTimer <= 0 &&
      (!hasWaveBoss || !this.bossDefeatedInWave) &&
      aliveNonBoss < this.balance.maxAliveEnemies
    ) {
      const baseInt = hasWaveBoss ? 3.2 : Math.max(0.52, this.balance.spawnIntervalSec / asc.spawnRateMult);
      this.spawnTimer = baseInt;
      this.formationCounter++;
      if (!hasWaveBoss && this.formationCounter % 4 === 0) {
        this.spawnCoordinatedFormation();
      } else {
        this.spawnWaveUnit();
      }
    }

    // Interactive Arena Objects: Golden Boost Rings & Overclock Beacons!
    this.arenaEventTimer -= dt;
    if (this.arenaEventTimer <= 0) {
      this.arenaEventTimer = 14 + this.rng() * 5;
      if (this.rng() < 0.58) {
        this.boostRings.push({ x: 64 + this.rng() * (this.width - 128), y: -32, vy: 76, rot: 0, collected: false });
      } else {
        const bhp = Math.round(48 * this.balance.enemyHpMult);
        this.overclockBeacons.push({ x: 68 + this.rng() * (this.width - 136), y: -28, vy: 58, hp: bhp, maxHp: bhp, flash: 0, rot: 0 });
      }
    }

    // 4. UPDATE ALL ENTITIES
    this.updateArenaObjects(dt);
    this.updateMeteorLanes(dt);
    this.updateEnemies(dt);
    this.updateBossTelegraphs(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateEffects(dt);

    if (!hasWaveBoss && this.waveElapsed >= this.waveDuration) {
      this.beginWarpOut(this.run.mode === 'orbit_campaign' && this.run.wave >= this.run.maxWaves ? 'victory' : 'wave_cleared');
      return;
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private executeWeaponFire(ev: WeaponFireEvent) {
    const def = ev.item;
    const srcTag = `[${def.code}] ${def.name}`;
    const baseDmg = (def.stats.damage || 16) * ev.power;
    const isCrit = Math.random() < (def.stats.critChance || 0.05) + ev.extraCrit;
    const finalDmg = baseDmg * (isCrit ? 1.65 : 1.0);
    // OVERCLOCK TIER 3 SIGNATURE EFFECT: Critical hits echo an instant auxiliary pulse into the bus!
    if (isCrit && this.circuit.getSynergyTier('Overclock') >= 3) {
      this.circuit.injectFeedbackPulse();
    }
    const pierce = (def.stats.pierce || 1) + ev.extraPierce + (this.circuit.getSynergyTier('Rail-Kinetic') >= 1 ? 1 : 0);
    const ricochet = (def.stats.ricochet || 0) + ev.extraRicochet;
    const count = (def.stats.projectileCount || 1) + (ev.isMega && def.weaponType === 'flak_cannon' ? 3 : 0);

    // Kick back & flash mounted wing pod!
    if (this.mountedPods.length > 0) {
      const pod = this.mountedPods[Math.abs(ev.chip.x + ev.chip.y) % this.mountedPods.length];
      pod.recoil = ev.isMega ? 7.0 : 4.2;
      pod.chargeGlow = 1.0;
    }

    const rlkTier = this.circuit.getSynergyTier('Rail-Kinetic');
    const slrTier = this.circuit.getSynergyTier('Solar-Beam');
    const arcTier = this.circuit.getSynergyTier('Arc-Capacitor');
    const rlkMult = rlkTier === 3 ? 1.75 : rlkTier === 2 ? 1.4 : rlkTier === 1 ? 1.18 : 1.0;
    const slrMult = (slrTier === 3 ? 1.85 : slrTier === 2 ? 1.48 : slrTier === 1 ? 1.22 : 1.0) * (this.solarFlareActive ? 2.0 : 1.0);

    const muzzleX = this.px + (ev.chip.x - 2) * 11;
    const muzzleY = this.py - 28;
    const target = this.findNearestEnemy(muzzleX, muzzleY, 560);
    const baseAngle = target ? Math.atan2(target.y - muzzleY, target.x - muzzleX) : -Math.PI * 0.5;

    if (def.weaponType === 'solar_mirror') {
      foleyAudio.playSolarBeam(ev.isMega);
      const dmg = finalDmg * slrMult;
      this.emitDynamicLight(muzzleX, muzzleY, 165, 1.0, 0.85, 0.25, 0.14);
      for (let i = 0; i < count; i++) {
        const spread = (i - (count - 1) * 0.5) * 0.14;
        this.fireSolarBeam(muzzleX, muzzleY, baseAngle + spread, dmg, ev.isMega, ev.isCryo, slrTier >= 2, slrTier >= 3, isCrit, srcTag);
      }
      return;
    }

    if (def.weaponType === 'arc_emitter') {
      foleyAudio.playRailgun(ev.isMega);
      this.emitDynamicLight(muzzleX, muzzleY, 190, 1.0, 0.82, 0.22, 0.18);
      this.fireArcChain(muzzleX, muzzleY, finalDmg, ev.isMega, ev.isCryo, 2 + ricochet + (arcTier >= 2 ? 3 : 0), isCrit, srcTag);
      return;
    }

    if (def.weaponType === 'flak_cannon') {
      foleyAudio.playFlak();
      const dmg = finalDmg * rlkMult;
      for (let i = 0; i < count; i++) {
        const spread = (i - (count - 1) * 0.5) * 0.16 + (Math.random() - 0.5) * 0.05;
        const a = baseAngle + spread;
        this.spawnFriendlyProjectile(muzzleX, muzzleY, Math.cos(a) * 580, Math.sin(a) * 580, dmg, pierce, ricochet, ev.isMega, ev.isCryo, 'flak', isCrit, srcTag);
      }
      this.spawnVfx(muzzleX, muzzleY, 0, 1, ev.isMega ? 52 : 28, 0.14);
      return;
    }

    if (def.weaponType === 'plasma_torch') {
      foleyAudio.playSolarBeam(ev.isMega);
      const dmg = finalDmg * slrMult;
      for (let i = 0; i < count; i++) {
        const spread = (i - (count - 1) * 0.5) * 0.12;
        const a = baseAngle + spread;
        this.spawnFriendlyProjectile(muzzleX, muzzleY, Math.cos(a) * 510, Math.sin(a) * 510, dmg, pierce + 1, ricochet, ev.isMega, ev.isCryo, 'plasma', isCrit, srcTag);
      }
      this.spawnVfx(muzzleX, muzzleY, 1, 2, ev.isMega ? 56 : 30, 0.16);
      return;
    }

    foleyAudio.playRailgun(ev.isMega);
    this.railShotCounter++;
    const hyperBurst = rlkTier === 3 && this.railShotCounter % 4 === 0;
    const dmg = finalDmg * rlkMult * (hyperBurst ? 1.6 : 1.0);
    for (let i = 0; i < count; i++) {
      const spread = (i - (count - 1) * 0.5) * 0.09;
      const a = baseAngle + spread;
      this.spawnFriendlyProjectile(
        muzzleX,
        muzzleY,
        Math.cos(a) * 860,
        Math.sin(a) * 860,
        dmg,
        pierce + (ev.isMega ? 2 : 0),
        ricochet,
        ev.isMega || hyperBurst,
        ev.isCryo,
        'rail',
        isCrit,
        srcTag
      );
    }
    this.spawnVfx(muzzleX, muzzleY, ev.isMega ? 2 : 1, 1, ev.isMega ? 62 : 34, 0.16);
    if (ev.isMega || hyperBurst) {
      this.spawnShockwave(muzzleX, muzzleY, 54, '#38BDF8', 2.4, 0.18);
    }
    this.emitDynamicLight(muzzleX, muzzleY, 150, 0.32, 0.86, 1.0, 0.12);
  }

  private fireSolarBeam(
    sx: number,
    sy: number,
    angle: number,
    damage: number,
    isMega: boolean,
    isCryo: boolean,
    refract: boolean,
    flareArc: boolean,
    isCrit: boolean,
    srcTag: string
  ) {
    const len = 640;
    const ex = sx + Math.cos(angle) * len;
    const ey = sy + Math.sin(angle) * len;
    const beamWidth = isMega ? 14 : 6.5;
    this.beams.push({
      x1: sx,
      y1: sy,
      x2: ex,
      y2: ey,
      color: isCryo ? '#22D3EE' : isMega ? '#F59E0B' : '#FACC15',
      width: beamWidth,
      ttl: isMega ? 0.24 : 0.15,
      maxTtl: isMega ? 0.24 : 0.15,
    });

    const dx = ex - sx;
    const dy = ey - sy;
    const lenSq = dx * dx + dy * dy;
    let firstHit: EnemyEntity | null = null;
    for (const e of this.enemies) {
      if (!e.active) continue;
      if (e.pylons) {
        for (const py of e.pylons) {
          if (!py.active) continue;
          const t = Math.max(0, Math.min(1, ((py.x - sx) * dx + (py.y - sy) * dy) / lenSq));
          if (Math.hypot(py.x - (sx + t * dx), py.y - (sy + t * dy)) <= 22 + beamWidth) {
            this.damageBossPylon(e, py, damage, isMega, srcTag);
            this.spawnVfx(py.x, py.y, 1, 2, 34, 0.15);
          }
        }
      }
      const t = Math.max(0, Math.min(1, ((e.x - sx) * dx + (e.y - sy) * dy) / lenSq));
      const hx = sx + t * dx;
      const hy = sy + t * dy;
      if (Math.hypot(e.x - hx, e.y - hy) <= e.radius + beamWidth * 0.8) {
        this.damageEnemy(e, damage, isCryo, isMega, isCrit, srcTag);
        this.spawnVfx(hx, hy, 1, 2, isMega ? 48 : 28, 0.15);
        if (!firstHit) firstHit = e;
      }
    }
    if (refract && firstHit) {
      const near = this.findNearestEnemy(firstHit.x, firstHit.y, 195, firstHit.id);
      if (near) {
        this.beams.push({ x1: firstHit.x, y1: firstHit.y, x2: near.x, y2: near.y, color: '#F59E0B', width: 4.5, ttl: 0.16, maxTtl: 0.16 });
        this.damageEnemy(near, damage * 0.65, isCryo, false, false, srcTag);
      }
    }
    // SOLAR-BEAM TIER 3 SIGNATURE EFFECT: Mega-Pulses ignite sweeping orbital flare arcs!
    if (flareArc && isMega && firstHit) {
      this.spawnShockwave(firstHit.x, firstHit.y, 130, '#F59E0B', 5.0, 0.32);
      for (const other of this.enemies) {
        if (other.active && other.id !== firstHit.id && Math.hypot(other.x - firstHit.x, other.y - firstHit.y) <= 130) {
          this.damageEnemy(other, damage * 0.55, isCryo, false, false, srcTag);
        }
      }
    }
  }

  private fireArcChain(sx: number, sy: number, damage: number, isMega: boolean, isCryo: boolean, maxJumps: number, isCrit: boolean, srcTag: string) {
    let curX = sx;
    let curY = sy;
    const visited = new Set<number>();
    let curDmg = damage;
    for (let j = 0; j < maxJumps; j++) {
      let best: EnemyEntity | null = null;
      let bestD = j === 0 ? 480 : 225;
      for (const e of this.enemies) {
        if (!e.active || visited.has(e.id)) continue;
        const d = Math.hypot(e.x - curX, e.y - curY);
        if (d < bestD) {
          bestD = d;
          best = e;
        }
      }
      if (!best) break;
      visited.add(best.id);
      this.beams.push({
        x1: curX,
        y1: curY,
        x2: best.x,
        y2: best.y,
        color: isCryo ? '#38BDF8' : '#FBBF24',
        width: isMega ? 7.0 : 3.6,
        ttl: 0.2,
        maxTtl: 0.2,
        jagged: true,
      });
      this.spawnVfx(best.x, best.y, 2, 2, isMega ? 54 : 32, 0.18);
      this.damageEnemy(best, curDmg, isCryo, isMega, isCrit, srcTag);
      curX = best.x;
      curY = best.y;
      curDmg *= 0.82;
    }
  }

  private triggerShieldPulseWave() {
    this.spawnShockwave(this.px, this.py, 175, '#38BDF8', 4.0, 0.35);
    this.spawnVfx(this.px, this.py, 2, 3, 210, 0.42);
    for (const e of this.enemies) {
      if (!e.active) continue;
      if (Math.hypot(e.x - this.px, e.y - this.py) < 165) {
        this.damageEnemy(e, 28, true, false, false, 'Shield-Pulse Dome');
      }
    }
  }

  private spawnFriendlyProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
    damage: number,
    pierce: number,
    ricochet: number,
    isMega: boolean,
    isCryo: boolean,
    style: Projectile['style'],
    isCrit = false,
    sourceTag = 'Avionics Bus'
  ) {
    if (this.projectiles.length > 260) return;
    this.projectiles.push({
      active: true,
      friendly: true,
      x,
      y,
      vx,
      vy,
      radius: isMega ? 10 : style === 'flak' ? 5 : 6.5,
      damage,
      pierce,
      ricochet,
      isMega,
      isCryo,
      isCrit,
      sourceTag,
      style,
      life: 0,
      maxLife: 1.85,
      hitIds: [],
    });
  }

  private updateArenaObjects(dt: number) {
    // 1. Golden Orbital Boost Rings (+35% SURGE + +22 Shield when flown through!)
    for (let i = this.boostRings.length - 1; i >= 0; i--) {
      const r = this.boostRings[i];
      r.y += r.vy * dt;
      r.rot += dt * 1.9;
      if (!r.collected && Math.hypot(r.x - this.px, r.y - this.py) < 38) {
        r.collected = true;
        this.boostRingsPassed++;
        this.surgeCharge = Math.min(this.surgeRequired, this.surgeCharge + Math.round(this.surgeRequired * 0.36));
        this.shield = Math.min(this.maxShield, this.shield + 22);
        this.spawnShockwave(r.x, r.y, 125, '#FACC15', 4.5, 0.34);
        this.emitDynamicLight(r.x, r.y, 240, 1.0, 0.84, 0.2, 0.36);
        foleyAudio.playFusionLock();
        nativeBridge.haptic('medium');
        this.ticks.push({ x: r.x, y: r.y - 16, text: '+35% SURGE • +22 SHD', color: '#FDE047', big: true, life: 0.9, maxLife: 0.9 });
        this.boostRings.splice(i, 1);
        continue;
      }
      if (r.y > this.height + 50) this.boostRings.splice(i, 1);
    }

    // 2. Overclock Telemetry Beacons (shoot to unlock 5.0s of 2x BUS CLOCK SPEED!)
    for (let i = this.overclockBeacons.length - 1; i >= 0; i--) {
      const b = this.overclockBeacons[i];
      b.y += b.vy * dt;
      b.rot += dt * 2.4;
      if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 6);
      if (b.hp <= 0) {
        this.overclockBoostTimer = 5.0;
        this.spawnShockwave(b.x, b.y, 160, '#EA580C', 5.0, 0.38);
        this.spawnDebrisBurst(b.x, b.y, 14, '#FACC15', false);
        foleyAudio.playMegaCapacitor();
        nativeBridge.haptic('heavy');
        this.showAlert('OVERCLOCK BEACON CAPTURED // 2x BUS CLOCK (5s)!', 2.0);
        this.overclockBeacons.splice(i, 1);
        continue;
      }
      if (b.y > this.height + 50) this.overclockBeacons.splice(i, 1);
    }
  }

  // ===========================================================================
  // COORDINATED FORMATIONS + MID-WAVE EVENTS (METEOR CORRIDOR & CARGO FREIGHTER)
  // ===========================================================================

  private spawnCoordinatedFormation() {
    const asc = getAscensionModifier(this.run.ascension);
    const hpMult = this.balance.enemyHpMult * asc.enemyHpMult;
    const spdMult = asc.enemySpeedMult;
    const formPick = this.formationCounter % 3;

    if (formPick === 0) {
      // V-SQUADRON INTERCEPTOR FORMATION (3-5 units flying in crisp chevron!)
      const cx = 75 + this.rng() * (this.width - 150);
      const count = this.run.wave >= 4 ? 5 : 3;
      const half = Math.floor(count / 2);
      this.chevrons.push({ x: cx, y: 18, side: 'top', color: '#F59E0B', ttl: 1.1 });
      for (let i = -half; i <= half; i++) {
        const isDrone = this.run.wave >= 2 && Math.abs(i) === 1;
        this.enemies.push({
          active: true,
          id: this.nextEnemyId++,
          kind: isDrone ? 'drone' : 'probe',
          spriteKey: isDrone ? 'enemy_drone_interceptor' : 'enemy_probe_scout',
          x: Math.max(26, Math.min(this.width - 26, cx + i * 36)),
          y: -26 - Math.abs(i) * 28,
          vx: 0,
          vy: 96 * spdMult,
          rot: 0,
          spin: 0,
          radius: 19,
          hp: (isDrone ? 36 : 28) * hpMult,
          maxHp: (isDrone ? 36 : 28) * hpMult,
          shield: 0,
          fireCd: 1.4 + Math.abs(i) * 0.35,
          flash: 0,
          chillTimer: 0,
          phaseTimer: i * 0.6,
          isBoss: false,
          scrapValue: 5,
        });
      }
    } else if (formPick === 1 && this.run.wave >= 2) {
      // FLANKING PINCER DROP WITH SCREEN-EDGE RADAR CHEVRONS!
      for (const side of [-1, 1] as const) {
        const y = 120 + this.rng() * 140;
        this.chevrons.push({
          x: side < 0 ? 16 : this.width - 16,
          y,
          side: side < 0 ? 'left' : 'right',
          color: '#EA580C',
          ttl: 1.2,
        });
        this.enemies.push({
          active: true,
          id: this.nextEnemyId++,
          kind: 'drone',
          spriteKey: 'enemy_drone_interceptor',
          x: side < 0 ? -24 : this.width + 24,
          y,
          vx: -side * 125 * spdMult,
          vy: 52 * spdMult,
          rot: 0,
          spin: 0,
          radius: 20,
          hp: 40 * hpMult,
          maxHp: 40 * hpMult,
          shield: 0,
          fireCd: 1.3,
          flash: 0,
          chillTimer: 0,
          phaseTimer: 0,
          isBoss: false,
          scrapValue: 6,
        });
      }
    } else {
      // SHIELD PHALANX (1 Armored Shield Relay escorted by 2 flank probes)
      const cx = 85 + this.rng() * (this.width - 170);
      this.enemies.push({
        active: true,
        id: this.nextEnemyId++,
        kind: 'relay',
        spriteKey: 'enemy_shield_relay',
        x: cx,
        y: -30,
        vx: 0,
        vy: 54 * spdMult,
        rot: 0,
        spin: 1.15,
        radius: 25,
        hp: 64 * hpMult,
        maxHp: 64 * hpMult,
        shield: 28 * hpMult,
        fireCd: 2.2,
        flash: 0,
        chillTimer: 0,
        phaseTimer: 0,
        isBoss: false,
        scrapValue: 9,
      });
      for (const side of [-1, 1]) {
        this.enemies.push({
          active: true,
          id: this.nextEnemyId++,
          kind: 'probe',
          spriteKey: 'enemy_probe_scout',
          x: Math.max(24, Math.min(this.width - 24, cx + side * 44)),
          y: -14,
          vx: 0,
          vy: 56 * spdMult,
          rot: 0,
          spin: 0,
          radius: 19,
          hp: 30 * hpMult,
          maxHp: 30 * hpMult,
          shield: 0,
          fireCd: 1.6,
          flash: 0,
          chillTimer: 0,
          phaseTimer: side,
          isBoss: false,
          scrapValue: 5,
        });
      }
    }
  }

  private triggerMeteorCorridorEvent() {
    foleyAudio.playBossAlert();
    this.showAlert('METEOR CORRIDOR // SHATTER FOR JACKPOT SCRAP!', 2.3);
    const lanes = 3;
    for (let i = 0; i < lanes; i++) {
      const x = 52 + ((this.width - 104) / (lanes - 1)) * i + (this.rng() - 0.5) * 32;
      this.meteorLanes.push({ x, width: 46, ttl: 1.35, maxTtl: 1.35, fired: false });
    }
  }

  private updateMeteorLanes(dt: number) {
    const asc = getAscensionModifier(this.run.ascension);
    const hpMult = this.balance.enemyHpMult * asc.enemyHpMult;
    for (let i = this.meteorLanes.length - 1; i >= 0; i--) {
      const lane = this.meteorLanes[i];
      lane.ttl -= dt;
      if (lane.ttl <= 0 && !lane.fired) {
        lane.fired = true;
        // Launch fast heavy iron-nickel boulder down the warned corridor!
        this.enemies.push({
          active: true,
          id: this.nextEnemyId++,
          kind: 'asteroid',
          spriteKey: `asteroid_${1 + Math.floor(this.rng() * 3)}`,
          x: lane.x,
          y: -38,
          vx: (this.rng() - 0.5) * 18,
          vy: 235 * asc.enemySpeedMult,
          rot: this.rng() * 6.28,
          spin: (this.rng() - 0.5) * 4.5,
          radius: 31,
          hp: 58 * hpMult,
          maxHp: 58 * hpMult,
          shield: 0,
          fireCd: 99,
          flash: 0,
          chillTimer: 0,
          phaseTimer: 0,
          isBoss: false,
          isFragment: false,
          scrapValue: 13,
        });
        this.meteorLanes.splice(i, 1);
      }
    }
  }

  private spawnArmoredCargoFreighter() {
    const asc = getAscensionModifier(this.run.ascension);
    const hp = 190 * this.balance.enemyHpMult * asc.enemyHpMult;
    const fromLeft = this.rng() < 0.5;
    foleyAudio.playBossAlert();
    this.showAlert('ARMORED CARGO FREIGHTER // INTERCEPT FOR BONUS LOOT!', 2.4);
    this.chevrons.push({
      x: fromLeft ? 16 : this.width - 16,
      y: 165,
      side: fromLeft ? 'left' : 'right',
      color: '#FACC15',
      ttl: 1.6,
    });
    this.enemies.push({
      active: true,
      id: this.nextEnemyId++,
      kind: 'freighter',
      spriteKey: 'enemy_cargo_freighter',
      x: fromLeft ? -36 : this.width + 36,
      y: 165,
      vx: fromLeft ? 62 : -62,
      vy: 6,
      rot: fromLeft ? Math.PI * 0.5 : -Math.PI * 0.5,
      spin: 0,
      radius: 30,
      hp,
      maxHp: hp,
      shield: hp * 0.2,
      fireCd: 99,
      flash: 0,
      chillTimer: 0,
      phaseTimer: 0,
      isBoss: false,
      scrapValue: 26,
    });
  }

  private spawnWaveUnit() {
    const asc = getAscensionModifier(this.run.ascension);
    const routeId = this.run.selectedRoute || 'standard';
    const waveScale = this.balance.enemyHpMult * asc.enemyHpMult * (routeId === 'drone_convoy' ? 1.12 : 1.0);
    const spdScale = asc.enemySpeedMult;
    const roll = this.rng();

    let kind: EnemyEntity['kind'] = 'probe';
    let spriteKey = 'enemy_probe_scout';
    let radius = 20;
    let hp = 30 * waveScale;
    let speed = 80 * spdScale;
    let scrapValue = 5;

    const astCut = routeId === 'asteroid_belt' ? 0.50 : 0.25;
    if (roll < astCut) {
      kind = 'asteroid';
      spriteKey = `asteroid_${1 + Math.floor(this.rng() * 3)}`;
      radius = 24 + this.rng() * 9;
      hp = 44 * waveScale;
      speed = (60 + this.rng() * 36) * spdScale;
      scrapValue = 6;
    } else if (roll < astCut + 0.08) {
      kind = 'debris';
      spriteKey = 'debris_panel';
      radius = 21;
      hp = 24 * waveScale;
      speed = 72 * spdScale;
      scrapValue = 4;
    } else if (roll < 0.66) {
      kind = 'probe';
      spriteKey = 'enemy_probe_scout';
      radius = 20;
      hp = 32 * waveScale;
      speed = 86 * spdScale;
      scrapValue = 5;
    } else if (roll < 0.80 && this.run.wave >= 2) {
      kind = 'drone';
      spriteKey = 'enemy_drone_interceptor';
      radius = 21;
      hp = 40 * waveScale;
      speed = 114 * spdScale;
      scrapValue = 6;
    } else if (roll < 0.86 && this.run.wave >= 2 && !this.enemies.some((u) => u.active && u.kind === 'jammer')) {
      kind = 'jammer';
      spriteKey = 'enemy_emp_jammer';
      radius = 24;
      hp = 56 * waveScale;
      speed = 46 * spdScale;
      scrapValue = 10;
    } else if (roll < 0.91 && this.run.wave >= 3) {
      kind = 'repair_drone';
      spriteKey = 'enemy_repair_drone';
      radius = 22;
      hp = 52 * waveScale;
      speed = 54 * spdScale;
      scrapValue = 9;
    } else if (roll < 0.95 && this.run.wave >= 3) {
      kind = 'relay';
      spriteKey = 'enemy_shield_relay';
      radius = 25;
      hp = 64 * waveScale;
      speed = 55 * spdScale;
      scrapValue = 8;
    } else if (this.run.wave >= 4 || routeId === 'drone_convoy') {
      kind = 'mortar';
      spriteKey = 'enemy_mortar_barge';
      radius = 28;
      hp = 92 * waveScale;
      speed = 46 * spdScale;
      scrapValue = 11;
    }

    const x = 36 + this.rng() * (this.width - 72);
    this.enemies.push({
      active: true,
      id: this.nextEnemyId++,
      kind,
      spriteKey,
      x,
      y: -radius - 16,
      vx: (this.rng() - 0.5) * 44,
      vy: speed,
      rot: kind === 'asteroid' || kind === 'debris' ? this.rng() * Math.PI * 2 : 0,
      spin:
        kind === 'asteroid' || kind === 'debris'
          ? (this.rng() - 0.5) * 2.6
          : kind === 'relay' || kind === 'jammer'
            ? 1.15
            : 0,
      radius,
      hp,
      maxHp: hp,
      shield: kind === 'relay' ? hp * 0.42 : 0,
      fireCd: 1.2 + this.rng() * 1.5,
      flash: 0,
      chillTimer: 0,
      phaseTimer: this.rng() * 6,
      isBoss: false,
      scrapValue,
    });
  }

  private spawnWaveBoss() {
    const bKind = this.balance.bossKind;
    if (!bKind) return;
    this.bossSpawned = true;
    const asc = getAscensionModifier(this.run.ascension);
    const hp = Math.round(this.balance.bossBaseHp * asc.enemyHpMult);
    const pylonCount = this.balance.bossPylonCount;
    const pylonHp = Math.round(hp * this.balance.bossPylonHpRatio);
    const isZenith = bKind === 'boss_zenith_ring';
    const isCarrier = bKind === 'boss_aegis_carrier';
    const orbitDist = isZenith ? 86 : isCarrier ? 58 : 64;

    const pylons: BossPylon[] = Array.from({ length: pylonCount }, (_, i) => ({
      active: true,
      angleOffset: isCarrier ? (i === 0 ? Math.PI : 0) : (i * Math.PI * 2) / pylonCount,
      orbitDist,
      hp: pylonHp,
      maxHp: pylonHp,
      flash: 0,
      x: this.width * 0.5,
      y: -120,
    }));

    const spriteKey =
      bKind === 'boss_aegis_carrier'
        ? 'boss_aegis_carrier'
        : bKind === 'boss_helios'
          ? 'boss_helios_array'
          : bKind === 'boss_zenith_ring'
            ? 'boss_zenith_ring'
            : 'boss_foundry_core';

    this.enemies.push({
      active: true,
      id: this.nextEnemyId++,
      kind: bKind,
      spriteKey,
      x: this.width * 0.5,
      y: -120,
      vx: isZenith ? 24 : 38,
      vy: 48,
      rot: 0,
      spin: isCarrier ? 0 : isZenith ? 0.24 : 0.36,
      radius: isZenith ? 88 : isCarrier ? 58 : 68,
      hp,
      maxHp: hp,
      shield: Math.round(hp * 0.12),
      fireCd: 1.6,
      laserCd: 4.5,
      hangarLaunchCd: 4.2,
      shutterOpen: true,
      flash: 0,
      chillTimer: 0,
      phaseTimer: 0,
      isBoss: true,
      scrapValue: this.balance.isMiniBoss ? 40 : 65,
      pylons,
    });

    foleyAudio.playBossAlert();
    nativeBridge.haptic('heavy');
    this.showAlert(`ORBITAL THREAT // ${this.balance.bossTitle || 'STATION BOSS'}`, 2.4);
    this.emitHud();
  }

  private damageBossPylon(boss: EnemyEntity, py: BossPylon, dmg: number, isMega: boolean, srcTag = 'Avionics Bus') {
    if (!py.active) return;
    py.hp -= dmg;
    py.flash = 1;
    boss.hp = Math.max(1, boss.hp - dmg * 0.36);
    this.damageBySource[srcTag] = (this.damageBySource[srcTag] || 0) + Math.round(dmg);
    if (this.ticks.length < 28) {
      this.ticks.push({
        x: py.x,
        y: py.y - 12,
        text: isMega ? `⚡${Math.round(dmg)}` : `${Math.round(dmg)}`,
        color: isMega ? '#FDE047' : '#FB923C',
        big: isMega,
        life: 0.45,
        maxLife: 0.45,
      });
    }
    if (py.hp <= 0) {
      py.active = false;
      this.hitstopTimer = 0.028;
      this.shakeTimer = 0.3;
      this.shakeMag = 9;
      foleyAudio.playExplosion(true);
      nativeBridge.haptic('heavy');
      this.spawnDebrisBurst(py.x, py.y, 18, '#F59E0B', false);
      this.spawnShockwave(py.x, py.y, 110, '#F59E0B', 4.0, 0.32);
      for (let k = 0; k < 4; k++) {
        const a = Math.random() * Math.PI * 2;
        this.pickups.push({
          x: py.x,
          y: py.y,
          vx: Math.cos(a) * 65,
          vy: Math.sin(a) * 65,
          kind: 'titanium',
          value: 5,
          rot: 0,
          life: 14,
        });
      }
      this.emitHud();
    }
  }

  private updateBossTelegraphs(dt: number) {
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      if (!tg.firing) {
        tg.charge += dt;
        if (tg.charge >= tg.maxCharge) {
          tg.firing = true;
          tg.fireTtl = 0.46;
          foleyAudio.playSolarBeam(true);
          this.shakeTimer = 0.16;
          this.shakeMag = 5.5;
        }
      } else {
        tg.fireTtl -= dt;
        const ex = tg.x1 + Math.cos(tg.angle) * 760;
        const ey = tg.y1 + Math.sin(tg.angle) * 760;
        const dx = ex - tg.x1;
        const dy = ey - tg.y1;
        const t = Math.max(0, Math.min(1, ((this.px - tg.x1) * dx + (this.py - tg.y1) * dy) / (dx * dx + dy * dy)));
        if (Math.hypot(this.px - (tg.x1 + t * dx), this.py - (tg.y1 + t * dy)) < 17) {
          this.applyPlayerDamage(Math.round(this.balance.enemyBulletDmg * 1.45), Math.atan2(tg.y1 - this.py, tg.x1 - this.px));
        }
        if (tg.fireTtl <= 0) {
          this.telegraphs.splice(i, 1);
        }
      }
    }
  }

  private updateEnemies(dt: number) {
    const cryoTier = this.circuit.getSynergyTier('Cryo-Cool');
    const bDmg = this.balance.enemyBulletDmg;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.active) {
        this.enemies.splice(i, 1);
        continue;
      }
      if (e.flash > 0) e.flash = Math.max(0, e.flash - dt * 6);
      if (e.chillTimer > 0) e.chillTimer = Math.max(0, e.chillTimer - dt);
      const chillFactor = e.chillTimer > 0 ? (cryoTier >= 1 ? 0.72 : 0.82) : 1.0;

      e.phaseTimer += dt;
      const bossEnraged = e.isBoss && (e.hp / Math.max(1, e.maxHp) <= 0.5 || (e.pylons && !e.pylons.some((p) => p.active)));
      e.rot += e.spin * (bossEnraged ? 1.65 : 1.0) * dt * chillFactor;

      if (bossEnraged && Math.random() < dt * 7 && this.particles.length < 240) {
        this.particles.push({
          x: e.x + (Math.random() - 0.5) * e.radius,
          y: e.y + (Math.random() - 0.5) * e.radius * 0.6,
          vx: (Math.random() - 0.5) * 30,
          vy: -28 - Math.random() * 25,
          size: 7 + Math.random() * 6,
          vfxCol: -1,
          vfxRow: -1,
          rot: Math.random() * 6,
          spin: 4,
          life: 0.42,
          maxLife: 0.42,
          additive: false,
          color: Math.random() < 0.4 ? '#F97316' : 'rgba(148,163,184,0.6)',
        });
      }

      if (e.isBoss) {
        const hoverY = e.kind === 'boss_zenith_ring' ? 156 : 146;
        if (e.y < hoverY) {
          e.y += e.vy * dt;
        } else {
          e.x += e.vx * dt * chillFactor;
          const margin = e.kind === 'boss_zenith_ring' ? 112 : 90;
          if (e.x < margin || e.x > this.width - margin) e.vx *= -1;
          e.y = hoverY + Math.sin(e.phaseTimer * 1.05) * 16;
        }

        // Zenith Ring-Station Core Shutter cycles every 8s (5s EXPOSED 135% dmg, 3s ARMORED 55% dmg)
        if (e.kind === 'boss_zenith_ring') {
          e.shutterOpen = (e.phaseTimer % 8.0) < 5.2;
        }

        // Sync destructible radial defense pylons (plus wreckage smoke from destroyed sockets!)
        let activePylons = 0;
        if (e.pylons) {
          for (const py of e.pylons) {
            const a = e.rot + py.angleOffset;
            py.x = e.x + Math.cos(a) * py.orbitDist;
            py.y = e.y + Math.sin(a) * (e.kind === 'boss_aegis_carrier' ? py.orbitDist * 0.45 : py.orbitDist);
            if (!py.active) {
              if (Math.random() < dt * 9 && this.particles.length < 245) {
                this.particles.push({
                  x: py.x + (Math.random() - 0.5) * 8,
                  y: py.y + (Math.random() - 0.5) * 8,
                  vx: (Math.random() - 0.5) * 20,
                  vy: -24 - Math.random() * 20,
                  size: 6 + Math.random() * 5,
                  vfxCol: -1,
                  vfxRow: -1,
                  rot: Math.random() * 6,
                  spin: 4,
                  life: 0.4,
                  maxLife: 0.4,
                  additive: false,
                  color: Math.random() < 0.35 ? '#F97316' : 'rgba(100,116,139,0.68)',
                });
              }
              continue;
            }
            activePylons++;
            if (py.flash > 0) py.flash = Math.max(0, py.flash - dt * 6);
          }
        }

        // Aegis Carrier Dreadnought: deploys twin autonomous scout probes from side flight-decks!
        if (e.kind === 'boss_aegis_carrier' && e.y >= 110) {
          e.hangarLaunchCd = (e.hangarLaunchCd ?? 4.2) - dt * chillFactor;
          if (e.hangarLaunchCd <= 0 && this.enemies.length < 11) {
            e.hangarLaunchCd = activePylons > 0 ? 4.4 : 6.2;
            const asc = getAscensionModifier(this.run.ascension);
            for (const s of [-1, 1]) {
              this.enemies.push({
                active: true,
                id: this.nextEnemyId++,
                kind: 'drone',
                spriteKey: 'enemy_drone_interceptor',
                x: e.x + s * 42,
                y: e.y + 24,
                vx: s * 55,
                vy: 105 * asc.enemySpeedMult,
                rot: 0,
                spin: 0,
                radius: 18,
                hp: 28 * this.balance.enemyHpMult * asc.enemyHpMult,
                maxHp: 28 * this.balance.enemyHpMult * asc.enemyHpMult,
                shield: 0,
                fireCd: 1.6,
                flash: 0,
                chillTimer: 0,
                phaseTimer: 0,
                isBoss: false,
                scrapValue: 4,
              });
            }
          }
        }

        // Radial bullet volley cadence
        e.fireCd -= dt * chillFactor;
        if (e.fireCd <= 0 && e.y >= 95) {
          e.fireCd = e.kind === 'boss_zenith_ring' ? 1.35 : e.kind === 'boss_helios' ? 1.48 : 1.7;
          const spokes = Math.max(5, (e.kind === 'boss_zenith_ring' ? 6 : 4) + activePylons * 2);
          const offset = e.phaseTimer * 0.72;
          for (let k = 0; k < spokes; k++) {
            const a = offset + (k * Math.PI * 2) / spokes;
            this.projectiles.push({
              active: true,
              friendly: false,
              x: e.x + Math.cos(a) * (e.radius * 0.75),
              y: e.y + Math.sin(a) * (e.radius * 0.75),
              vx: Math.cos(a) * 165,
              vy: Math.sin(a) * 165,
              radius: 6,
              damage: Math.round(bDmg * 1.15),
              pierce: 1,
              ricochet: 0,
              isMega: false,
              isCryo: false,
              style: 'enemy_bolt',
              life: 0,
              maxLife: 4.5,
              hitIds: [],
            });
          }
        }

        // Telegraphed Boss Targeting Lasers! (Helios & Zenith fire twin cross-sweeps in Phase 2!)
        e.laserCd = (e.laserCd ?? 4.5) - dt * chillFactor * (activePylons <= 2 ? 1.3 : 0.85);
        if (e.laserCd <= 0 && e.y >= 115) {
          e.laserCd = activePylons <= 2 ? 3.8 : 5.5;
          const aim = Math.atan2(this.py - e.y, this.px - e.x);
          const dual = (e.kind === 'boss_helios' || e.kind === 'boss_zenith_ring') && activePylons <= 2;
          const offsets = dual ? [-0.22, 0.22] : [0];
          for (const off of offsets) {
            this.telegraphs.push({
              x1: e.x,
              y1: e.y,
              angle: aim + off,
              charge: 0,
              maxCharge: 0.9,
              firing: false,
              fireTtl: 0,
            });
          }
        }
      } else {
        if (e.kind === 'freighter') {
          e.x += e.vx * dt * chillFactor;
          e.y += e.vy * dt * chillFactor;
          if (e.x < -70 || e.x > this.width + 70) e.active = false;
        } else {
          if (e.kind === 'drone') {
            const dx = this.px - e.x;
            e.vx += Math.sign(dx) * 95 * dt;
            e.vx = Math.max(-135, Math.min(135, e.vx));
          } else if (e.kind === 'probe') {
            e.vx = Math.sin(e.phaseTimer * 2.2) * 56;
          }
          e.x += e.vx * dt * chillFactor;
          e.y += e.vy * dt * chillFactor;
          if (e.x < e.radius + 8) {
            e.x = e.radius + 8;
            e.vx = Math.abs(e.vx);
          } else if (e.x > this.width - e.radius - 8) {
            e.x = this.width - e.radius - 8;
            e.vx = -Math.abs(e.vx);
          }

          if (e.kind === 'repair_drone') {
            e.fireCd -= dt * chillFactor;
            if (e.fireCd <= 0 && e.y > 30 && e.y < this.height * 0.72) {
              e.fireCd = 1.65;
              const ally = this.enemies.find((o) => o.active && o.id !== e.id && o.hp < o.maxHp && Math.hypot(o.x - e.x, o.y - e.y) < 230);
              if (ally) {
                ally.shield = Math.min(ally.maxHp * 0.35, ally.shield + 14);
                ally.hp = Math.min(ally.maxHp, ally.hp + 12);
                this.beams.push({ x1: e.x, y1: e.y, x2: ally.x, y2: ally.y, color: '#38BDF8', width: 3.4, ttl: 0.28, maxTtl: 0.28 });
              }
            }
          } else if (e.kind === 'probe' || e.kind === 'mortar' || e.kind === 'drone') {
            e.fireCd -= dt * chillFactor;
            if (e.fireCd <= 0 && e.y > 40 && e.y < this.height * 0.65) {
              e.fireCd = e.kind === 'mortar' ? 2.45 : 2.95;
              const aim = Math.atan2(this.py - e.y, this.px - e.x);
              const shots = e.kind === 'mortar' ? 3 : 1;
              for (let s = 0; s < shots; s++) {
                const a = aim + (s - (shots - 1) * 0.5) * 0.25;
                this.projectiles.push({
                  active: true,
                  friendly: false,
                  x: e.x,
                  y: e.y + 12,
                  vx: Math.cos(a) * (e.kind === 'mortar' ? 155 : 192),
                  vy: Math.sin(a) * (e.kind === 'mortar' ? 155 : 192),
                  radius: e.kind === 'mortar' ? 7 : 5.5,
                  damage: e.kind === 'mortar' ? Math.round(bDmg * 1.25) : bDmg,
                  pierce: 1,
                  ricochet: 0,
                  isMega: false,
                  isCryo: false,
                  style: e.kind === 'mortar' ? 'enemy_mine' : 'enemy_bolt',
                  life: 0,
                  maxLife: 4.2,
                  hitIds: [],
                });
              }
            }
          }
        }
      }

      if (Math.hypot(e.x - this.px, e.y - this.py) < e.radius + 18) {
        this.applyPlayerDamage(e.isBoss ? Math.round(bDmg * 1.9) : Math.round(bDmg * 1.35), Math.atan2(e.y - this.py, e.x - this.px));
        if (!e.isBoss) {
          e.hp -= 45;
          e.flash = 1;
          if (e.hp <= 0) this.destroyEnemy(e);
        }
      }

      if (!e.isBoss && e.kind !== 'freighter' && e.y > this.height + 64) {
        e.active = false;
      }
    }
  }

  private damageEnemy(
    e: EnemyEntity,
    dmg: number,
    isCryo: boolean,
    isMega: boolean,
    isCrit = false,
    srcTag = 'Avionics Bus'
  ) {
    if (!e.active) return;
    let finalDmg = dmg;
    let immuneTag = false;
    if (e.isBoss && e.pylons && e.pylons.some((p) => p.active)) {
      finalDmg *= 0.62;
    }
    if (e.kind === 'boss_zenith_ring') {
      if (e.shutterOpen) {
        finalDmg *= 1.35;
      } else {
        finalDmg *= 0.5;
        immuneTag = true;
      }
    }
    if (e.chillTimer > 0 && this.circuit.getSynergyTier('Cryo-Cool') >= 2) {
      finalDmg *= 1.25;
    }
    let hitShield = false;
    if (e.shield > 0) {
      hitShield = true;
      const absorb = Math.min(e.shield, finalDmg);
      e.shield -= absorb;
      finalDmg -= absorb;
    }
    e.hp -= finalDmg;
    e.flash = 1;
    if (isCryo) e.chillTimer = 3.0;
    const totalApplied = Math.max(1, Math.round(dmg));
    this.run.totalDamageDealt += totalApplied;
    this.damageBySource[srcTag] = (this.damageBySource[srcTag] || 0) + totalApplied;

    if (isMega) {
      this.spawnVfx(e.x, e.y, 1, 2, 54, 0.22);
    }

    if (this.ticks.length < 30 && (isMega || isCrit || finalDmg >= 16 || Math.random() < 0.45)) {
      const label = immuneTag
        ? `${Math.round(finalDmg)} ARMOR`
        : isMega
          ? `⚡${Math.round(finalDmg)}`
          : isCrit
            ? `✦${Math.round(finalDmg)}`
            : `${Math.round(finalDmg)}`;
      const color = immuneTag
        ? '#94A3B8'
        : isMega
          ? '#F97316'
          : isCrit
            ? '#FDE047'
            : hitShield
              ? '#38BDF8'
              : isCryo
                ? '#67E8F9'
                : '#FFFFFF';
      this.ticks.push({
        x: e.x + (Math.random() - 0.5) * 18,
        y: e.y - e.radius * 0.6,
        text: label,
        color,
        big: isMega || isCrit || finalDmg >= 48,
        life: isMega || isCrit ? 0.68 : 0.52,
        maxLife: isMega || isCrit ? 0.68 : 0.52,
      });
    }

    if (e.hp <= 0) {
      this.destroyEnemy(e);
    }
  }

  private destroyEnemy(e: EnemyEntity) {
    if (!e.active) return;
    e.active = false;
    if (e.kind === 'asteroid') this.asteroidsShattered++;
    else this.enemiesDefeated++;

    // Orbital Kill-Chain Counter (bonus +1 scrap every 5-chain streak!)
    this.killChain++;
    this.killChainTimer = 3.4;
    if (this.killChain > 0 && this.killChain % 5 === 0) {
      this.scrapEarned += 2;
      this.ticks.push({ x: e.x, y: e.y - 22, text: `×${this.killChain} CHAIN +2 Ti`, color: '#FDE047', big: true, life: 0.85, maxLife: 0.85 });
    }

    if (e.isBoss) {
      this.bossesDefeated++;
      this.telegraphs = [];
      // Launch 1.45s cinematic multi-stage chain detonation sequence!
      this.bossChain = {
        active: true,
        x: e.x,
        y: e.y,
        radius: e.radius,
        spriteKey: e.spriteKey,
        rot: e.rot,
        timer: 0,
        duration: 1.42,
        nextPopAt: 0.04,
        isFinalCampaign:
          (this.run.mode === 'orbit_campaign' || this.run.mode === 'boss_rush') && this.run.wave >= this.run.maxWaves,
      };
      this.phase = 'boss_detonate';
      this.showAlert('STATION REACTOR CRITICAL // DETONATING!', 1.5);
      this.emitHud();
      return;
    }

    // ASTEROID SPLITTING: Large iron asteroids fracture into 2 spinning glowing chunks!
    if (e.kind === 'asteroid' && !e.isFragment && e.radius >= 24 && this.enemies.length < 22) {
      for (const side of [-1, 1]) {
        this.enemies.push({
          active: true,
          id: this.nextEnemyId++,
          kind: 'asteroid',
          spriteKey: `asteroid_${1 + Math.floor(this.rng() * 3)}`,
          x: e.x + side * 12,
          y: e.y,
          vx: side * (55 + this.rng() * 45),
          vy: Math.max(45, e.vy * 0.72),
          rot: this.rng() * 6.28,
          spin: side * (4.2 + this.rng() * 2.5),
          radius: Math.max(13, Math.round(e.radius * 0.55)),
          hp: Math.max(14, e.maxHp * 0.34),
          maxHp: Math.max(14, e.maxHp * 0.34),
          shield: 0,
          fireCd: 99,
          flash: 1.0, // glowing hot fracture edge!
          chillTimer: 0,
          phaseTimer: 0,
          isBoss: false,
          isFragment: true,
          scrapValue: Math.max(3, Math.round(e.scrapValue * 0.55)),
        });
      }
      this.spawnShockwave(e.x, e.y, 48, '#FB923C', 2.4, 0.22);
    }

    // ARMORED CARGO FREIGHTER LOOT JACKPOT SHOWER!
    if (e.kind === 'freighter') {
      foleyAudio.playExplosion(true);
      nativeBridge.haptic('heavy');
      this.spawnDebrisBurst(e.x, e.y, 24, '#F59E0B', false);
      this.spawnShockwave(e.x, e.y, 130, '#FACC15', 4.5, 0.38);
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI * 2) / 8;
        this.pickups.push({
          x: e.x,
          y: e.y,
          vx: Math.cos(a) * 78,
          vy: Math.sin(a) * 78,
          kind: k % 4 === 0 ? 'solar_cell' : 'titanium',
          value: k % 4 === 0 ? 1 : 5,
          rot: Math.random() * 6,
          life: 15,
        });
      }
      return;
    }

    foleyAudio.playExplosion(false);
    this.spawnDebrisBurst(e.x, e.y, 11, e.kind === 'asteroid' ? '#94A3B8' : '#F59E0B', false);
    this.pickups.push({
      x: e.x,
      y: e.y,
      vx: (Math.random() - 0.5) * 40,
      vy: 34,
      kind: Math.random() < 0.14 ? 'solar_cell' : 'titanium',
      value: e.scrapValue,
      rot: Math.random() * 6,
      life: 12,
    });
  }

  private applyPlayerDamage(amount: number, impactAngle = -Math.PI * 0.5) {
    if (this.invulnTimer > 0 || this.phase === 'warp_out' || this.phase === 'launch_intro') return;
    this.invulnTimer = 0.68;
    this.playerFlash = 1.0;
    this.shakeTimer = 0.22;
    this.shakeMag = 6.5;
    foleyAudio.playHullHit();
    nativeBridge.haptic('medium');

    let rem = amount;
    if (this.shield > 0) {
      this.shieldImpactTimer = 1.0;
      this.shieldImpactAngle = impactAngle;
      const absorbed = Math.min(this.shield, rem);
      this.shield -= absorbed;
      rem -= absorbed;
      if (this.shield <= 0 && this.circuit.getSynergyTier('Shield-Pulse') === 3) {
        this.invulnTimer = 2.5;
        this.triggerShieldPulseWave();
      }
    }
    if (rem > 0) {
      this.hull = Math.max(0, this.hull - rem);
    }
    this.emitHud();
    if (this.hull <= 0) {
      this.finishWave('defeat');
    }
  }

  private updateProjectiles(dt: number) {
    const ricoTier = this.circuit.getSynergyTier('Ricochet');
    const cryoTier = this.circuit.getSynergyTier('Cryo-Cool');
    const hasRicoEcho = this.circuit.hasBossRelic('br_rico_echo');

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p.active) {
        this.projectiles.splice(i, 1);
        continue;
      }
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.life > p.maxLife || p.x < -30 || p.x > this.width + 30 || p.y < -40 || p.y > this.height + 40) {
        p.active = false;
        continue;
      }

      if (p.friendly) {
        // Check Overclock Beacons FIRST!
        let hitBeacon = false;
        for (const bc of this.overclockBeacons) {
          if (bc.hp > 0 && Math.hypot(bc.x - p.x, bc.y - p.y) <= 22 + p.radius) {
            bc.hp -= p.damage;
            bc.flash = 1;
            p.pierce--;
            if (p.pierce <= 0) {
              p.active = false;
              hitBeacon = true;
            }
            break;
          }
        }
        if (hitBeacon) continue;

        if (p.isCryo && cryoTier === 3) {
          for (const hp of this.projectiles) {
            if (!hp.friendly && hp.active && Math.hypot(hp.x - p.x, hp.y - p.y) < 18) {
              hp.active = false;
              this.spawnVfx(hp.x, hp.y, 3, 3, 24, 0.16);
            }
          }
        }

        const rlkTier = this.circuit.getSynergyTier('Rail-Kinetic');
        let consumed = false;
        for (const e of this.enemies) {
          if (!e.active) continue;
          if (e.pylons) {
            for (const py of e.pylons) {
              if (!py.active) continue;
              if (Math.hypot(py.x - p.x, py.y - p.y) <= 22 + p.radius) {
                this.damageBossPylon(e, py, p.damage, p.isMega, p.sourceTag);
                if (p.style === 'rail') this.spawnVfx(p.x, p.y, 1, 1, 30, 0.16);
                p.pierce--;
                if (p.pierce <= 0) {
                  p.active = false;
                  consumed = true;
                  break;
                }
              }
            }
          }
          if (consumed) break;

          if (p.hitIds.includes(e.id)) continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius) {
            p.hitIds.push(e.id);
            this.damageEnemy(e, p.damage, p.isCryo, p.isMega, !!p.isCrit, p.sourceTag);

            if (p.style === 'rail') {
              this.spawnVfx(p.x, p.y, 1, 1, p.isMega ? 58 : 30, 0.18);
              // RAIL-KINETIC TIER 2 SIGNATURE EFFECT: Shock-ring kinetic splash on pierce!
              if (rlkTier >= 2 && p.pierce > 1) {
                this.spawnShockwave(p.x, p.y, 62, '#38BDF8', 2.4, 0.18);
                for (const other of this.enemies) {
                  if (other.active && other.id !== e.id && Math.hypot(other.x - p.x, other.y - p.y) <= 62) {
                    this.damageEnemy(other, p.damage * 0.36, p.isCryo, false, false, p.sourceTag);
                  }
                }
              }
            }

            if (p.ricochet > 0) {
              p.ricochet--;
              if (hasRicoEcho) {
                this.ricoEchoCounter++;
                if (this.ricoEchoCounter % 3 === 0) this.circuit.injectFeedbackPulse();
              }
              const next = this.findNearestEnemy(e.x, e.y, 260, e.id);
              if (next) {
                const spd = Math.hypot(p.vx, p.vy) * (ricoTier >= 2 ? 1.18 : 1.0);
                const ang = Math.atan2(next.y - p.y, next.x - p.x);
                p.vx = Math.cos(ang) * spd;
                p.vy = Math.sin(ang) * spd;
                p.damage *= ricoTier >= 2 ? 1.12 : 0.92;
                // RICOCHET TIER 3 SIGNATURE EFFECT: Final bounce splits into 2 flak shards!
                if (ricoTier >= 3 && p.ricochet === 0) {
                  for (const off of [-0.45, 0.45]) {
                    this.spawnFriendlyProjectile(
                      p.x,
                      p.y,
                      Math.cos(ang + off) * 520,
                      Math.sin(ang + off) * 520,
                      p.damage * 0.55,
                      1,
                      0,
                      false,
                      p.isCryo,
                      'flak',
                      false,
                      p.sourceTag
                    );
                  }
                }
                continue;
              }
            }

            p.pierce--;
            if (hasRicoEcho && p.pierce > 0) {
              this.ricoEchoCounter++;
              if (this.ricoEchoCounter % 3 === 0) this.circuit.injectFeedbackPulse();
            }
            if (p.pierce <= 0) {
              p.active = false;
              break;
            }
          }
        }
      } else {
        const distP = Math.hypot(p.x - this.px, p.y - this.py);
        if (distP <= 13 + p.radius) {
          p.active = false;
          this.applyPlayerDamage(p.damage, Math.atan2(p.y - this.py, p.x - this.px));
        } else if (!p.grazed && distP <= 32 + p.radius && this.phase === 'active') {
          // NEAR-MISS GRAZE MECHANIC: Rewards skilled tight dodging with +4.5% SURGE + +1 Shield + magnetic sparks!
          p.grazed = true;
          this.surgeCharge = Math.min(this.surgeRequired, this.surgeCharge + 1);
          this.shield = Math.min(this.maxShield, this.shield + 1);
          foleyAudio.playGrazeCrack();
          const gx = (this.px + p.x) * 0.5;
          const gy = (this.py + p.y) * 0.5;
          for (let s = 0; s < 4 && this.particles.length < 250; s++) {
            const ang = Math.atan2(gy - this.py, gx - this.px) + (Math.random() - 0.5) * 1.4;
            this.particles.push({
              x: gx,
              y: gy,
              vx: Math.cos(ang) * (70 + Math.random() * 60),
              vy: Math.sin(ang) * (70 + Math.random() * 60),
              size: 4 + Math.random() * 3,
              vfxCol: -1,
              vfxRow: -1,
              rot: ang,
              spin: 8,
              life: 0.22,
              maxLife: 0.22,
              additive: true,
              color: '#7DD3FC',
            });
          }
          if (this.ticks.length < 30) {
            this.ticks.push({ x: gx, y: gy - 10, text: 'GRAZE +4%', color: '#7DD3FC', big: false, life: 0.45, maxLife: 0.45 });
          }
        }
      }
    }
  }

  private updatePickups(dt: number) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      pk.rot += dt * 2.2;
      const dx = this.px - pk.x;
      const dy = this.py - pk.y;
      const dist = Math.hypot(dx, dy);
      if (dist < this.pickupRange) {
        const pull = 460 + (this.pickupRange - dist) * 3.4;
        pk.vx = (dx / Math.max(1, dist)) * pull;
        pk.vy = (dy / Math.max(1, dist)) * pull;
      } else {
        pk.vx *= 0.94;
        pk.vy = Math.min(72, pk.vy + 45 * dt);
      }
      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;

      if (dist < 28) {
        if (pk.kind === 'solar_cell') {
          this.solarCellsEarned += 1;
          this.shield = Math.min(this.maxShield, this.shield + 7);
        } else {
          this.scrapEarned += Math.max(1, Math.round(pk.value * this.scrapBonusMult));
        }
        foleyAudio.playScrapClink();
        this.pickups.splice(i, 1);
      } else if (pk.life <= 0 || pk.y > this.height + 40) {
        this.pickups.splice(i, 1);
      }
    }
  }

  private updateEffects(dt: number) {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].ttl -= dt;
      if (this.beams[i].ttl <= 0) this.beams.splice(i, 1);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.ttl -= dt;
      const p = 1 - Math.max(0, sw.ttl / sw.maxTtl);
      sw.r = 10 + (sw.maxR - 10) * (1 - Math.pow(1 - p, 2.2));
      if (sw.ttl <= 0) this.shockwaves.splice(i, 1);
    }
    for (let i = this.chevrons.length - 1; i >= 0; i--) {
      this.chevrons[i].ttl -= dt;
      if (this.chevrons[i].ttl <= 0) this.chevrons.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.spin * dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.ticks.length - 1; i >= 0; i--) {
      const tk = this.ticks[i];
      tk.life -= dt;
      tk.y -= 42 * dt;
      if (tk.life <= 0) this.ticks.splice(i, 1);
    }
    for (let i = this.lightPulses.length - 1; i >= 0; i--) {
      this.lightPulses[i].ttl -= dt;
      if (this.lightPulses[i].ttl <= 0) this.lightPulses.splice(i, 1);
    }
  }

  private findNearestEnemy(x: number, y: number, maxRange: number, excludeId = -1): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestD = maxRange;
    for (const e of this.enemies) {
      if (!e.active || e.id === excludeId || e.y < -25) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  private finishWave(outcome: CombatWaveResult['outcome']) {
    if (!this.running) return;
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.onWaveFinish({
      outcome,
      scrapEarned: this.scrapEarned + (outcome !== 'defeat' ? this.balance.completionScrapBonus : 0),
      solarCellsEarned: this.solarCellsEarned,
      enemiesDefeated: this.enemiesDefeated,
      asteroidsShattered: this.asteroidsShattered,
      bossesDefeated: this.bossesDefeated,
      boostRingsPassed: this.boostRingsPassed,
      pulsesRouted: this.pulsesRouted,
      megaDischarges: this.megaDischarges,
      damageBySource: { ...this.damageBySource },
      remainingHull: Math.round(this.hull),
      remainingShield: Math.round(this.shield),
    });
  }

  private emitHud() {
    const boss = this.enemies.find((e) => e.isBoss && e.active);
    const pylonsLeft = boss?.pylons ? boss.pylons.filter((p) => p.active).length : 0;
    const route = ORBIT_ROUTES[this.run.selectedRoute || 'standard'];
    let bossStatusHint: string | null = null;
    if (boss) {
      if (boss.kind === 'boss_zenith_ring') {
        bossStatusHint = boss.shutterOpen ? 'CORE EXPOSED (+35% DMG)' : 'SHUTTER ARMORED';
      } else if (pylonsLeft > 0) {
        bossStatusHint = `${pylonsLeft} PYLONS ACTIVE`;
      } else {
        bossStatusHint = 'CORE VULNERABLE';
      }
    }
    this.onHudUpdate({
      hull: Math.round(this.hull),
      maxHull: Math.round(this.maxHull),
      shield: Math.round(this.shield),
      maxShield: Math.round(this.maxShield),
      heat: Math.round(this.circuit.heatLevel),
      inRedline: this.circuit.inRedline,
      overheated: this.circuit.overheated,
      scrap: this.run.scrap + this.scrapEarned,
      solarCells: this.run.solarCells + this.solarCellsEarned,
      waveTimeLeft: Math.max(0, Math.ceil(this.waveDuration - this.waveElapsed)),
      waveDuration: this.waveDuration,
      wave: this.run.wave,
      biomeLabel: this.biome.altitudeLabel,
      bossName: boss ? this.balance.bossTitle : null,
      bossHpRatio: boss ? Math.max(0, boss.hp / boss.maxHp) : 0,
      bossPylonsLeft: pylonsLeft,
      bossStatusHint,
      pulsesPerSec: Number(this.circuit.summary.estimatedPulsesPerSec.toFixed(1)),
      surgeChargePct: Math.min(100, Math.round((this.surgeCharge / this.surgeRequired) * 100)),
      routeTag: route.tag,
      solarFlareActive: this.solarFlareActive,
      jammerActive: this.jammerActive,
      overclockBoostSec: Math.ceil(this.overclockBoostTimer),
      killChain: this.killChain,
      shieldRebootReady: !this.run.shieldRebootUsed,
      alertBanner: this.alertBanner,
    });
  }

  // ===========================================================================
  // MASSIVE MULTI-LAYER PARALLAX + 2.5D WEBGL2 PBR + VOLUMETRIC PLUMES & VFX
  // ===========================================================================

  private render() {
    const dark = this.theme === 'dark';
    const shakeX = this.shakeTimer > 0 && !this.reducedFlash ? (Math.random() - 0.5) * this.shakeMag : 0;
    const shakeY = this.shakeTimer > 0 && !this.reducedFlash ? (Math.random() - 0.5) * this.shakeMag : 0;
    const cx = this.width * 0.5;
    const cy = this.height * 0.5;
    const camZ = this.camZoom;

    // World-to-screen transform helper honoring dynamic camera zoom (Launch settle / Boss pullback)
    const tx = (wx: number) => cx + (wx - cx) * camZ + shakeX;
    const ty = (wy: number) => cy + (wy - cy) * camZ + shakeY;

    // 1. MULTI-LAYER DEEP ORBITAL PARALLAX + DEDICATED BIOME BACKDROPS + SILHOUETTED MEGASTRUCTURES
    const bg = this.bgCtx;
    const bgImg =
      this.biome.id === 'terminator_gold' && pbrRenderer.bgTerminatorImg?.naturalWidth
        ? pbrRenderer.bgTerminatorImg
        : (this.biome.id === 'lagrange_solar' || this.biome.id === 'foundry_ring') && pbrRenderer.bgRingImg?.naturalWidth
          ? pbrRenderer.bgRingImg
          : dark
            ? pbrRenderer.bgDarkImg
            : pbrRenderer.bgLightImg;
    if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
      const scale = Math.max(this.width / bgImg.naturalWidth, this.height / bgImg.naturalHeight) * 1.08;
      const dw = bgImg.naturalWidth * scale;
      const dh = bgImg.naturalHeight * scale;
      const ox = (this.width - dw) * 0.5;
      const drift = Math.sin(this.simTime * 0.14) * 18;
      bg.drawImage(bgImg, ox, (this.height - dh) * 0.5 + drift, dw, dh);
      if (dark && bgImg !== pbrRenderer.bgDarkImg) {
        bg.fillStyle = 'rgba(7, 13, 24, 0.36)';
        bg.fillRect(0, 0, this.width, this.height);
      }
    } else {
      bg.fillStyle = dark ? '#0B1324' : '#356EB2';
      bg.fillRect(0, 0, this.width, this.height);
    }

    // 4-Biome Orbital Altitude Atmospheric Wash
    const bGrad = bg.createLinearGradient(0, 0, 0, this.height);
    bGrad.addColorStop(0, this.biome.washTop);
    bGrad.addColorStop(1, this.biome.washBottom);
    bg.fillStyle = bGrad;
    bg.fillRect(0, 0, this.width, this.height);

    // SILHOUETTED ORBITAL MEGASTRUCTURES FAR BELOW (Trusses, Rotating Solar Rings, Tether Cranes!)
    bg.save();
    const structCol = dark ? this.biome.trussColorDark : this.biome.trussColorLight;
    for (const pr of this.parallaxProps) {
      const mx = pr.x * this.width;
      const my = pr.y * this.height;
      bg.save();
      bg.translate(mx, my);
      bg.rotate(pr.rot);
      bg.strokeStyle = structCol;
      bg.fillStyle = structCol;
      if (pr.kind === 'ring') {
        bg.lineWidth = 10;
        bg.beginPath();
        bg.arc(0, 0, 118, 0, Math.PI * 2);
        bg.stroke();
        bg.lineWidth = 3;
        bg.beginPath();
        bg.arc(0, 0, 86, 0, Math.PI * 2);
        bg.stroke();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI * 2) / 6;
          bg.beginPath();
          bg.moveTo(Math.cos(a) * 40, Math.sin(a) * 40);
          bg.lineTo(Math.cos(a) * 124, Math.sin(a) * 124);
          bg.stroke();
        }
        // Tiny pulsing aerospace navigation strobe on the distant megastructure
        const strobe = 0.25 + 0.55 * Math.max(0, Math.sin(this.simTime * 3.2));
        bg.fillStyle = `rgba(245, 158, 11, ${strobe})`;
        bg.beginPath();
        bg.arc(118, 0, 3.2, 0, Math.PI * 2);
        bg.fill();
      } else if (pr.kind === 'truss') {
        bg.lineWidth = 4;
        bg.strokeRect(-26, -150, 52, 300);
        for (let gy = -150; gy < 150; gy += 36) {
          bg.beginPath();
          bg.moveTo(-26, gy);
          bg.lineTo(26, gy + 36);
          bg.moveTo(26, gy);
          bg.lineTo(-26, gy + 36);
          bg.stroke();
        }
      } else {
        // Tether dock arm silhouette
        bg.fillRect(-16, -95, 32, 190);
        bg.fillRect(-68, -24, 136, 18);
        bg.fillRect(-52, 38, 104, 14);
      }
      bg.restore();
    }
    bg.restore();

    // Golden sunlit wash + Directional Solar Glare Sunbeams during Solar Flare or Lagrange Belt!
    if (this.solarFlareActive || this.biome.id === 'lagrange_solar') {
      const flareGrad = bg.createLinearGradient(0, 0, this.width, this.height * 0.65);
      flareGrad.addColorStop(0, this.solarFlareActive ? 'rgba(250, 204, 21, 0.24)' : 'rgba(251, 146, 60, 0.12)');
      flareGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      bg.fillStyle = flareGrad;
      bg.fillRect(0, 0, this.width, this.height);

      bg.save();
      bg.globalCompositeOperation = 'lighter';
      for (let r = 0; r < 3; r++) {
        const shift = Math.sin(this.simTime * 0.45 + r * 1.7) * 28;
        const sg = bg.createLinearGradient(this.width + 20, -20, 40 + r * 95 + shift, this.height * 0.62);
        sg.addColorStop(0, 'rgba(254, 240, 138, 0.14)');
        sg.addColorStop(1, 'rgba(254, 240, 138, 0)');
        bg.fillStyle = sg;
        bg.beginPath();
        bg.moveTo(this.width - r * 35, 0);
        bg.lineTo(this.width + 45 - r * 35, 0);
        bg.lineTo(95 + r * 90 + shift, this.height * 0.68);
        bg.lineTo(25 + r * 90 + shift, this.height * 0.68);
        bg.closePath();
        bg.fill();
      }
      bg.restore();
    }

    // High-Altitude Cirrus Clouds + Orbital Speed Streaks (intense during Launch/Warp!)
    bg.save();
    const streakBoost = this.phase === 'launch_intro' || this.phase === 'warp_out';
    for (let c = 0; c < 5; c++) {
      const cx2 = ((c * 137 + this.simTime * (12 + c * 3)) % (this.width + 180)) - 90;
      const cy2 = ((c * 193 + this.simTime * (52 + c * 14) * (streakBoost ? 3.2 : 1)) % (this.height + 220)) - 110;
      const grad = bg.createRadialGradient(cx2, cy2, 8, cx2, cy2, 92);
      grad.addColorStop(0, dark ? 'rgba(148, 197, 255, 0.055)' : this.biome.hazeColor);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      bg.fillStyle = grad;
      bg.beginPath();
      bg.ellipse(cx2, cy2, 92, 42, 0.3, 0, Math.PI * 2);
      bg.fill();
    }
    const streakCount = streakBoost ? 24 : 10;
    bg.strokeStyle = dark ? 'rgba(186, 230, 253, 0.22)' : 'rgba(255, 255, 255, 0.26)';
    bg.lineWidth = streakBoost ? 2.0 : 1.1;
    for (let s = 0; s < streakCount; s++) {
      const sx = ((s * 73.1) % 1) * this.width;
      const sy = ((s * 97 + this.simTime * (streakBoost ? 980 : 190 + (s % 4) * 55)) % (this.height + 120)) - 60;
      const len = streakBoost ? 58 : 16 + (s % 3) * 8;
      bg.beginPath();
      bg.moveTo(sx, sy);
      bg.lineTo(sx, sy + len);
      bg.stroke();
    }

    // Floating Orbital Drop Shadows
    bg.fillStyle = dark ? 'rgba(0, 0, 0, 0.38)' : 'rgba(6, 26, 62, 0.24)';
    bg.beginPath();
    bg.ellipse(tx(this.px) + 14, ty(this.py) + 22, 28 * camZ, 20 * camZ, this.bankAngle, 0, Math.PI * 2);
    bg.fill();
    for (const e of this.enemies) {
      if (!e.active) continue;
      bg.beginPath();
      bg.ellipse(tx(e.x) + 12, ty(e.y) + 18, e.radius * 0.92 * camZ, e.radius * 0.72 * camZ, 0, 0, Math.PI * 2);
      bg.fill();
    }
    bg.restore();

    // 2. WEBGL2 PBR NORMAL-MAPPED 2.5D SPRITES + 3 LIVE DYNAMIC POINT LIGHTS + 2.5D BANK ROLL!
    const useGL = pbrRenderer.isWebGL;
    if (useGL) {
      const dynLights: DynamicPointLight[] = this.lightPulses.slice(0, 3).map((lp) => ({
        x: tx(lp.x) * this.dpr,
        y: ty(lp.y) * this.dpr,
        radius: lp.radius * camZ * this.dpr,
        r: lp.r,
        g: lp.g,
        b: lp.b,
        intensity: Math.max(0, lp.ttl / lp.maxTtl) * 1.45,
      }));
      pbrRenderer.beginFrame(this.glCanvas.width, this.glCanvas.height, dark, dynLights);
    }

    const drawSpr = (
      key: string,
      wx: number,
      wy: number,
      w: number,
      h: number,
      rot: number,
      opts: { bankRoll?: number; flash?: number; heatGlow?: number; alpha?: number; tintR?: number; tintG?: number; tintB?: number } = {}
    ) => {
      const sx = tx(wx);
      const sy = ty(wy);
      const sw = w * camZ;
      const sh = h * camZ;
      if (useGL) {
        pbrRenderer.drawSpriteWebGL({
          key,
          x: sx * this.dpr,
          y: sy * this.dpr,
          w: sw * this.dpr,
          h: sh * this.dpr,
          rot,
          ...opts,
        });
      } else {
        pbrRenderer.drawSprite2D(this.fxCtx, { key, x: sx, y: sy, w: sw, h: sh, rot, ...opts });
      }
    };

    for (const pk of this.pickups) {
      drawSpr(pk.kind === 'solar_cell' ? 'pickup_solar_cell' : 'pickup_titanium', pk.x, pk.y, 24, 24, pk.rot);
    }

    for (const e of this.enemies) {
      const sz = e.radius * (e.kind === 'boss_zenith_ring' ? 2.55 : 2.45);
      const tint = e.chillTimer > 0 ? { tintR: 0.72, tintG: 0.94, tintB: 1.15 } : {};
      const enraged = e.isBoss && (e.hp / Math.max(1, e.maxHp) <= 0.5 || (e.pylons && !e.pylons.some((p) => p.active)));
      drawSpr(e.spriteKey, e.x, e.y, sz, sz, e.rot, {
        flash: e.flash,
        heatGlow: enraged
          ? 0.62 + 0.24 * Math.sin(this.simTime * 11)
          : e.isBoss
            ? 0.25 + 0.16 * Math.sin(this.simTime * 5)
            : e.isFragment
              ? 0.5
              : 0,
        ...tint,
      });
      if (e.pylons) {
        for (const py of e.pylons) {
          if (!py.active) continue;
          drawSpr('enemy_probe_scout', py.x, py.y, 34, 34, e.rot + py.angleOffset, {
            flash: py.flash,
            heatGlow: 0.35,
          });
        }
      }
    }

    // Shuddering Boss Frame during 1.45s Multi-Stage Chain Detonation!
    if (this.bossChain && this.bossChain.active) {
      const bc = this.bossChain;
      const jx = (Math.random() - 0.5) * 10;
      const jy = (Math.random() - 0.5) * 10;
      const pulseFlash = 0.35 + 0.65 * Math.abs(Math.sin(bc.timer * 24));
      drawSpr(bc.spriteKey, bc.x + jx, bc.y + jy, bc.radius * 2.5, bc.radius * 2.5, bc.rot + bc.timer * 0.8, {
        flash: pulseFlash,
        heatGlow: 1.0,
        alpha: Math.max(0.25, 1 - (bc.timer / bc.duration) * 0.55),
      });
    }

    for (const sat of this.escorts) {
      drawSpr('pod_escort_sat', sat.x, sat.y, 32, 32, sat.angle + Math.PI * 0.5);
    }

    const ship = SHIPS_BY_ID[this.run.shipId] || SHIPS_BY_ID.delta_interceptor;
    const cosB = Math.cos(this.bankAngle);
    const sinB = Math.sin(this.bankAngle);
    for (const pod of this.mountedPods) {
      const recoilY = pod.oy + pod.recoil;
      const wx = this.px + pod.ox * cosB - recoilY * sinB;
      const wy = this.py + pod.ox * sinB + recoilY * cosB;
      drawSpr(pod.spriteKey, wx, wy, 30, 30, pod.aimRot, {
        flash: pod.chargeGlow * 0.6,
        heatGlow: pod.chargeGlow * 0.7,
      });
    }

    // CRYO-DASH HOLOGRAPHIC MOTION AFTERIMAGES
    for (const gh of this.dashGhosts) {
      const a = Math.max(0, gh.ttl / gh.maxTtl);
      drawSpr(ship.spriteKey, gh.x, gh.y, 78, 78, gh.rot, {
        bankRoll: gh.roll,
        alpha: a * 0.46,
        tintR: 0.35,
        tintG: 0.92,
        tintB: 1.4,
      });
    }

    const heatNorm = this.circuit.heatLevel / 100;
    const invulnAlpha = this.invulnTimer > 0 ? 0.65 + 0.35 * Math.sin(this.simTime * 28) : 1.0;
    drawSpr(ship.spriteKey, this.px, this.py, 78, 78, this.bankAngle, {
      bankRoll: this.bankRoll,
      flash: this.playerFlash,
      heatGlow: this.circuit.inRedline ? 0.65 + 0.25 * Math.sin(this.simTime * 14) : heatNorm > 0.5 ? (heatNorm - 0.5) * 1.1 : 0,
      alpha: invulnAlpha,
      tintR: this.hullTint[0],
      tintG: this.hullTint[1],
      tintB: this.hullTint[2],
    });

    // 3. TOP VFX LAYER (Volumetric Thrusters, Shockwaves, Meteor Lanes, Chevrons, Beams, Projectiles)
    const fx = this.fxCtx;
    fx.clearRect(0, 0, this.width, this.height);
    fx.save();
    fx.translate(cx + shakeX, cy + shakeY);
    fx.scale(camZ, camZ);
    fx.translate(-cx, -cy);

    // CONTINUOUS VOLUMETRIC MULTI-NOZZLE PLASMA THRUSTER PLUMES!
    const nozzles = SHIP_NOZZLES[ship.id] || SHIP_NOZZLES.delta_interceptor;
    fx.save();
    fx.globalCompositeOperation = 'lighter';
    for (const nz of nozzles) {
      const flicker = 0.86 + Math.sin(this.simTime * 54 + nz.ox) * 0.14;
      const plumeLen = (24 + this.thrustPower * 18) * flicker;
      const nx = this.px + nz.ox * cosB - nz.oy * sinB;
      const ny = this.py + nz.ox * sinB + nz.oy * cosB;
      fx.save();
      fx.translate(nx, ny);
      fx.rotate(this.bankAngle);
      const grad = fx.createLinearGradient(0, 0, 0, plumeLen);
      if (this.surgeFlareTimer > 0 || this.phase === 'warp_out') {
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
        grad.addColorStop(0.32, 'rgba(250, 204, 21, 0.85)');
        grad.addColorStop(0.7, 'rgba(56, 189, 248, 0.55)');
        grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
      } else {
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
        grad.addColorStop(0.35, 'rgba(125, 211, 252, 0.78)');
        grad.addColorStop(0.75, 'rgba(14, 165, 233, 0.35)');
        grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
      }
      fx.fillStyle = grad;
      fx.beginPath();
      fx.moveTo(-nz.width * 0.55, -2);
      fx.quadraticCurveTo(0, plumeLen * 1.18, nz.width * 0.55, -2);
      fx.closePath();
      fx.fill();
      fx.restore();
    }
    fx.restore();

    // METEOR CORRIDOR WARNING LANES
    for (const lane of this.meteorLanes) {
      const p = 1 - lane.ttl / lane.maxTtl;
      fx.save();
      fx.fillStyle = `rgba(239, 68, 68, ${0.1 + p * 0.16})`;
      fx.fillRect(lane.x - lane.width * 0.5, 0, lane.width, this.height);
      fx.strokeStyle = `rgba(251, 146, 60, ${0.45 + Math.sin(this.simTime * 28) * 0.35})`;
      fx.lineWidth = 2;
      fx.setLineDash([12, 8]);
      fx.beginPath();
      fx.moveTo(lane.x, 0);
      fx.lineTo(lane.x, this.height);
      fx.stroke();
      fx.restore();
    }

    // Thermal Overdrive Redline Aura
    if (this.circuit.inRedline) {
      fx.save();
      fx.strokeStyle = 'rgba(255, 107, 38, 0.55)';
      fx.lineWidth = 2.5;
      fx.setLineDash([6, 4]);
      fx.beginPath();
      fx.arc(this.px, this.py, 46 + Math.sin(this.simTime * 18) * 2, 0, Math.PI * 2);
      fx.stroke();
      fx.restore();
    }

    // Directional Hexagonal Sapphire Shield Impact Flash
    if (this.shield > 0) {
      const sRatio = this.shield / Math.max(1, this.maxShield);
      fx.strokeStyle = `rgba(56, 189, 248, ${0.18 + sRatio * 0.28})`;
      fx.lineWidth = 1.8;
      fx.beginPath();
      fx.arc(this.px, this.py, 41, 0, Math.PI * 2);
      fx.stroke();
    }
    if (this.shieldImpactTimer > 0) {
      fx.save();
      fx.strokeStyle = `rgba(56, 189, 248, ${this.shieldImpactTimer})`;
      fx.lineWidth = 4.5;
      fx.beginPath();
      fx.arc(this.px, this.py, 42, this.shieldImpactAngle - 0.85, this.shieldImpactAngle + 0.85);
      fx.stroke();
      fx.strokeStyle = `rgba(224, 242, 254, ${this.shieldImpactTimer * 0.9})`;
      fx.lineWidth = 2;
      fx.beginPath();
      fx.arc(this.px, this.py, 36, this.shieldImpactAngle - 0.55, this.shieldImpactAngle + 0.55);
      fx.stroke();
      fx.restore();
    }

    // Expanding Shockwave Rings
    for (const sw of this.shockwaves) {
      const a = Math.max(0, sw.ttl / sw.maxTtl);
      fx.save();
      fx.globalCompositeOperation = 'lighter';
      fx.strokeStyle = sw.color;
      fx.globalAlpha = a * 0.88;
      fx.lineWidth = sw.lineW * a;
      fx.beginPath();
      fx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      fx.stroke();
      fx.restore();
    }

    // Boss Telegraphed Targeting Lasers
    for (const tg of this.telegraphs) {
      const ex = tg.x1 + Math.cos(tg.angle) * 760;
      const ey = tg.y1 + Math.sin(tg.angle) * 760;
      fx.save();
      if (!tg.firing) {
        const p = tg.charge / tg.maxCharge;
        fx.strokeStyle = `rgba(239, 68, 68, ${0.35 + p * 0.55})`;
        fx.lineWidth = 1.5 + p * 2.5;
        fx.setLineDash([10, 6]);
        fx.beginPath();
        fx.moveTo(tg.x1, tg.y1);
        fx.lineTo(ex, ey);
        fx.stroke();
      } else {
        fx.globalCompositeOperation = 'lighter';
        fx.strokeStyle = '#EF4444';
        fx.lineWidth = 18;
        fx.beginPath();
        fx.moveTo(tg.x1, tg.y1);
        fx.lineTo(ex, ey);
        fx.stroke();
        fx.strokeStyle = '#FEF2F2';
        fx.lineWidth = 6;
        fx.stroke();
      }
      fx.restore();
    }

    // INTERACTIVE ARENA OBJECTS: Golden Orbital Boost Rings & Overclock Beacons!
    for (const r of this.boostRings) {
      fx.save();
      fx.translate(r.x, r.y);
      fx.rotate(r.rot);
      fx.strokeStyle = '#FACC15';
      fx.lineWidth = 4;
      fx.beginPath();
      fx.arc(0, 0, 26, 0, Math.PI * 2);
      fx.stroke();
      fx.strokeStyle = '#FEF08A';
      fx.lineWidth = 2;
      fx.setLineDash([7, 5]);
      fx.beginPath();
      fx.arc(0, 0, 18, 0, Math.PI * 2);
      fx.stroke();
      fx.restore();
      fx.save();
      fx.font = '800 8px "JetBrains Mono", monospace';
      fx.textAlign = 'center';
      fx.fillStyle = '#FEF08A';
      fx.fillText('BOOST', r.x, r.y + 3);
      fx.restore();
    }

    for (const bc of this.overclockBeacons) {
      fx.save();
      fx.translate(bc.x, bc.y);
      fx.rotate(bc.rot);
      fx.fillStyle = bc.flash > 0 ? '#FFFFFF' : '#EA580C';
      fx.strokeStyle = '#FDE047';
      fx.lineWidth = 2.5;
      fx.beginPath();
      fx.moveTo(0, -18);
      fx.lineTo(18, 0);
      fx.lineTo(0, 18);
      fx.lineTo(-18, 0);
      fx.closePath();
      fx.fill();
      fx.stroke();
      fx.restore();
      fx.save();
      fx.font = '800 8px "JetBrains Mono", monospace';
      fx.textAlign = 'center';
      fx.fillStyle = '#FDE047';
      fx.fillText('2x HZ', bc.x, bc.y - 22);
      fx.restore();
    }

    // Player Hull Critical Amber Wingtip Warning Strobes (<35% Hull)
    if (this.hull / Math.max(1, this.maxHull) < 0.35 && Math.sin(this.simTime * 18) > 0) {
      fx.save();
      fx.fillStyle = '#F59E0B';
      fx.beginPath();
      fx.arc(this.px - 26, this.py + 10, 4.2, 0, Math.PI * 2);
      fx.arc(this.px + 26, this.py + 10, 4.2, 0, Math.PI * 2);
      fx.fill();
      fx.restore();
    }

    // Enemy, Boss Pylon, EMP Jammer Aura & Zenith Shutter Readability Indicators
    for (const e of this.enemies) {
      if (e.kind === 'jammer') {
        fx.save();
        fx.strokeStyle = `rgba(245, 158, 11, ${0.42 + 0.25 * Math.sin(this.simTime * 10)})`;
        fx.lineWidth = 2.2;
        fx.setLineDash([8, 6]);
        fx.beginPath();
        fx.arc(e.x, e.y, 78 + Math.sin(this.simTime * 6) * 6, 0, Math.PI * 2);
        fx.stroke();
        fx.restore();
      }
      if (e.kind === 'boss_zenith_ring') {
        fx.save();
        fx.strokeStyle = e.shutterOpen ? 'rgba(56, 189, 248, 0.85)' : 'rgba(148, 163, 184, 0.55)';
        fx.lineWidth = e.shutterOpen ? 3.5 : 2;
        if (!e.shutterOpen) fx.setLineDash([6, 4]);
        fx.beginPath();
        fx.arc(e.x, e.y, 34 + (e.shutterOpen ? Math.sin(this.simTime * 10) * 3 : 0), 0, Math.PI * 2);
        fx.stroke();
        fx.restore();
      }
      if (e.pylons) {
        for (const py of e.pylons) {
          if (!py.active) continue;
          // Crisp pulsing cyan target reticle on destructible weak-point pylons (opengame-depth readability!)
          fx.save();
          fx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
          fx.lineWidth = 1.6;
          fx.beginPath();
          fx.arc(py.x, py.y, 19 + Math.sin(this.simTime * 8) * 1.5, 0, Math.PI * 2);
          fx.stroke();
          fx.restore();
          if (py.hp < py.maxHp) {
            fx.fillStyle = 'rgba(8, 15, 28, 0.85)';
            fx.fillRect(py.x - 14, py.y - 24, 28, 4);
            fx.fillStyle = '#FACC15';
            fx.fillRect(py.x - 14, py.y - 24, 28 * Math.max(0, py.hp / py.maxHp), 4);
          }
        }
      }
      if (e.isBoss || e.hp >= e.maxHp) continue;
      const bw = Math.max(26, e.radius * 1.4);
      const bx = e.x - bw * 0.5;
      const by = e.y - e.radius - 10;
      fx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      fx.fillRect(bx, by, bw, 4);
      fx.fillStyle = e.kind === 'freighter' ? '#FACC15' : '#EA580C';
      fx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 4);
    }

    // Solar Beams & Jagged Arc-Capacitor Lightning
    for (const b of this.beams) {
      const a = Math.max(0, b.ttl / b.maxTtl);
      fx.save();
      fx.globalCompositeOperation = 'lighter';
      fx.strokeStyle = b.color;
      fx.globalAlpha = a * 0.92;
      fx.lineWidth = b.width;
      fx.lineCap = 'round';
      fx.lineJoin = 'round';
      fx.beginPath();
      fx.moveTo(b.x1, b.y1);
      if (b.jagged) {
        const segs = 6;
        const dx = b.x2 - b.x1;
        const dy = b.y2 - b.y1;
        const len = Math.max(1, Math.hypot(dx, dy));
        const nx = -dy / len;
        const ny = dx / len;
        for (let s = 1; s < segs; s++) {
          const t = s / segs;
          const jitter = Math.sin(s * 17.3 + this.simTime * 60) * 12;
          fx.lineTo(b.x1 + dx * t + nx * jitter, b.y1 + dy * t + ny * jitter);
        }
      }
      fx.lineTo(b.x2, b.y2);
      fx.stroke();
      fx.strokeStyle = '#FFFFFF';
      fx.lineWidth = Math.max(1.5, b.width * 0.38);
      fx.stroke();
      fx.restore();
    }

    // Projectiles
    for (const p of this.projectiles) {
      if (!p.active) continue;
      fx.save();
      if (p.friendly) {
        const ang = Math.atan2(p.vy, p.vx);
        fx.translate(p.x, p.y);
        fx.rotate(ang);
        if (p.style === 'rail') {
          const len = p.isMega ? 40 : 24;
          const grad = fx.createLinearGradient(-len, 0, 6, 0);
          grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
          grad.addColorStop(0.6, p.isMega ? '#F59E0B' : '#38BDF8');
          grad.addColorStop(1, '#FFFFFF');
          fx.strokeStyle = grad;
          fx.lineWidth = p.isMega ? 5.8 : 3.2;
          fx.lineCap = 'round';
          fx.beginPath();
          fx.moveTo(-len, 0);
          fx.lineTo(6, 0);
          fx.stroke();
          // Hyper-velocity Mach shock-cones trailing along the railgun wake!
          fx.strokeStyle = p.isMega ? 'rgba(253, 224, 71, 0.72)' : 'rgba(186, 230, 253, 0.58)';
          fx.lineWidth = 1.3;
          for (const mx of [-8, -19]) {
            fx.beginPath();
            fx.moveTo(mx - 5, -5.5);
            fx.lineTo(mx, 0);
            fx.lineTo(mx - 5, 5.5);
            fx.stroke();
          }
        } else if (p.style === 'plasma') {
          fx.fillStyle = p.isCryo ? '#22D3EE' : '#F97316';
          fx.beginPath();
          fx.ellipse(0, 0, p.isMega ? 13 : 9, p.isMega ? 6 : 4, 0, 0, Math.PI * 2);
          fx.fill();
          fx.fillStyle = '#FFFFFF';
          fx.beginPath();
          fx.ellipse(2, 0, 5, 2.2, 0, 0, Math.PI * 2);
          fx.fill();
        } else {
          fx.fillStyle = p.isMega ? '#FACC15' : '#0EA5E9';
          fx.beginPath();
          fx.moveTo(8, 0);
          fx.lineTo(-5, -3.5);
          fx.lineTo(-5, 3.5);
          fx.closePath();
          fx.fill();
        }
      } else {
        fx.fillStyle = p.style === 'enemy_mine' ? '#EA580C' : '#DC2626';
        fx.beginPath();
        fx.arc(p.x, p.y, p.radius + 1.5, 0, Math.PI * 2);
        fx.fill();
        fx.fillStyle = '#FFF7ED';
        fx.beginPath();
        fx.arc(p.x, p.y, p.radius * 0.48, 0, Math.PI * 2);
        fx.fill();
      }
      fx.restore();
    }

    // Optical VFX & Spinning Metallic Debris
    const vfxImg = pbrRenderer.vfxAtlas;
    for (const pt of this.particles) {
      const a = Math.max(0, pt.life / pt.maxLife);
      fx.save();
      fx.translate(pt.x, pt.y);
      fx.rotate(pt.rot);
      fx.globalAlpha = a;
      if (pt.vfxCol >= 0 && vfxImg && vfxImg.complete && vfxImg.naturalWidth > 0) {
        if (pt.additive) fx.globalCompositeOperation = 'lighter';
        const sz = pt.size * (1.2 - a * 0.3);
        fx.drawImage(vfxImg, pt.vfxCol * 128, pt.vfxRow * 128, 128, 128, -sz * 0.5, -sz * 0.5, sz, sz);
      } else {
        fx.fillStyle = pt.color || '#CBD5E1';
        fx.fillRect(-pt.size * 0.6, -pt.size * 0.35, pt.size * 1.2, pt.size * 0.7);
      }
      fx.restore();
    }

    // Crisp Floating Telemetry Damage Numbers
    for (const tk of this.ticks) {
      const a = Math.max(0, tk.life / tk.maxLife);
      fx.save();
      fx.globalAlpha = a;
      fx.font = tk.big ? '700 15px "JetBrains Mono", monospace' : '700 11px "JetBrains Mono", monospace';
      fx.textAlign = 'center';
      fx.strokeStyle = 'rgba(7, 13, 24, 0.85)';
      fx.lineWidth = 3;
      fx.strokeText(tk.text, tk.x, tk.y);
      fx.fillStyle = tk.color;
      fx.fillText(tk.text, tk.x, tk.y);
      fx.restore();
    }

    fx.restore();

    // SCREEN-SPACE TELEMETRY EDGE VIGNETTE (Warm Orange on Redline Overdrive, Crimson on Low Hull <28%!)
    const lowHullRatio = this.hull / Math.max(1, this.maxHull);
    if (!this.reducedFlash && (lowHullRatio < 0.28 || this.circuit.inRedline || this.overclockBoostTimer > 0)) {
      const pulse = 0.45 + 0.45 * Math.sin(this.simTime * (lowHullRatio < 0.28 ? 10 : 6));
      const vCol =
        lowHullRatio < 0.28
          ? `rgba(220, 38, 38, ${0.28 * pulse})`
          : this.overclockBoostTimer > 0
            ? `rgba(250, 204, 21, ${0.20 * pulse})`
            : `rgba(234, 88, 12, ${0.22 * pulse})`;
      fx.save();
      const vg = fx.createRadialGradient(cx, cy, Math.min(this.width, this.height) * 0.34, cx, cy, Math.max(this.width, this.height) * 0.65);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, vCol);
      fx.fillStyle = vg;
      fx.fillRect(0, 0, this.width, this.height);
      fx.restore();
    }

    // SCREEN-SPACE RADAR INCOMING CHEVRONS (unscaled by camera zoom!)
    for (const ch of this.chevrons) {
      const blink = 0.45 + 0.55 * Math.abs(Math.sin(this.simTime * 18));
      fx.save();
      fx.globalAlpha = Math.min(1, ch.ttl * 2) * blink;
      fx.fillStyle = ch.color;
      fx.font = '800 13px "JetBrains Mono", monospace';
      fx.textAlign = 'center';
      fx.fillText(ch.side === 'left' ? '▶▶' : ch.side === 'right' ? '◀◀' : '▼▼', ch.x, ch.y);
      fx.restore();
    }

    if (this.miniCircuitCanvas) {
      this.renderMiniCircuitStrip(this.miniCircuitCanvas, dark);
    }
  }

  private renderMiniCircuitStrip(cv: HTMLCanvasElement, dark: boolean) {
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const w = cv.width;
    const h = cv.height;
    ctx.clearRect(0, 0, w, h);

    const ship = this.circuit.getShip();
    const cell = Math.min((w - 12) / ship.gridCols, (h - 6) / ship.gridRows);
    const ox = (w - cell * ship.gridCols) * 0.5;
    const oy = (h - cell * ship.gridRows) * 0.5;

    for (const slot of ship.layout) {
      if (this.circuit.getSlotKind(slot.x, slot.y) === 'blocked') continue;
      const sx = ox + slot.x * cell + 1;
      const sy = oy + slot.y * cell + 1;
      const chip = this.circuit.getChipAt(slot.x, slot.y);
      if (chip) {
        const def = ITEMS_BY_ID[chip.itemId];
        ctx.fillStyle =
          def?.category === 'reactor'
            ? '#F59E0B'
            : def?.category === 'weapon'
              ? '#EA580C'
              : def?.category === 'capacitor'
                ? '#06B6D4'
                : '#1E3A5F';
        ctx.fillRect(sx, sy, cell - 2, cell - 2);
      } else {
        ctx.fillStyle = dark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.12)';
        ctx.fillRect(sx, sy, cell - 2, cell - 2);
      }
    }

    for (const p of this.circuit.pulses) {
      const px = ox + (p.fromX + (p.toX - p.fromX) * p.progress + 0.5) * cell;
      const py = oy + (p.fromY + (p.toY - p.fromY) * p.progress + 0.5) * cell;
      ctx.fillStyle = p.isMega ? '#F59E0B' : '#FDE047';
      ctx.beginPath();
      ctx.arc(px, py, p.isMega ? 3.8 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
