/**
 * Orbital Foundry: Starship Circuit — AAA v3 60 FPS Portrait Orbital Combat Engine
 *
 * Upgraded Features (P1 + P2 + P3):
 *  - Weapon Pod Gimbal Tracking & Recoil Kickback on wing mounts
 *  - Active Tactical Switch: CAPACITOR SURGE / CRYO VENT (charges per 22 routed pulses;
 *    unleashes all-weapons mega volley + Cryo EMP projectile wipe + full thermal cooldown!)
 *  - Multi-Part Destructible Station-Core Bosses: 4 individual orbiting defense pylons /
 *    mirror petals with separate HP pools that shatter off + Phase 2 Telegraphed Laser Sweeps!
 *  - Dynamic WebGL2 Point Light emissions from explosions, railgun flashes & mega-discharges
 *  - Directional Hexagonal Sapphire Shield Impact Lattice + Redline Overdrive Thermal Shimmer
 *  - Orbit Sector Route Modifiers (`asteroid_belt`, `drone_convoy`, `solar_flare`) live in wave!
 *  - Boss Relic `br_rico_echo` (every 3 ricochets/pierces injects a free reactor feedback pulse!)
 */

import { ITEMS_BY_ID } from '../data/itemsCatalog';
import { ORBIT_ROUTES, SHIPS_BY_ID, getAscensionModifier, mulberry32 } from '../data/shipsAndModes';
import { foleyAudio } from '../services/audioEngine';
import { nativeBridge } from '../services/nativeBridge';
import type { ActiveRunState, ItemDef, ThemeMode } from '../types';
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
  charge: number;     // 0..0.85s telegraph warning, then fires for 0.45s
  maxCharge: number;
  firing: boolean;
  fireTtl: number;
}

interface EnemyEntity {
  active: boolean;
  id: number;
  kind: 'probe' | 'drone' | 'relay' | 'mortar' | 'asteroid' | 'debris' | 'boss_foundry' | 'boss_helios';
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
  scrapValue: number;
  pylons?: BossPylon[];
  laserCd?: number;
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
  style: 'rail' | 'solar' | 'flak' | 'plasma' | 'arc' | 'enemy_bolt' | 'enemy_mine';
  life: number;
  maxLife: number;
  hitIds: number[];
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
  bossName: string | null;
  bossHpRatio: number;
  bossPylonsLeft: number;
  pulsesPerSec: number;
  surgeChargePct: number;   // 0..100 for Active SURGE/VENT tactical button
  routeTag: string;
  solarFlareActive: boolean;
  shieldRebootReady: boolean;
}

export interface CombatWaveResult {
  outcome: 'wave_cleared' | 'victory' | 'defeat';
  scrapEarned: number;
  solarCellsEarned: number;
  enemiesDefeated: number;
  asteroidsShattered: number;
  bossesDefeated: number;
  pulsesRouted: number;
  megaDischarges: number;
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

  // Player state
  private px = 195;
  private py = 560;
  private pvx = 0;
  private pvy = 0;
  private bankAngle = 0;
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

  // Active Tactical Switch (SURGE / CRYO VENT)
  private surgeCharge = 0; // 0..22 pulses
  private readonly surgeRequired = 22;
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

  // Mounted wing weapon pods with live gimbal angle & recoil kickback!
  private mountedPods: Array<{
    spriteKey: string;
    ox: number;
    oy: number;
    aimRot: number;
    recoil: number;
  }> = [];
  private escorts: EscortSat[] = [];

  // Wave & entity pools
  private waveDuration = 60;
  private waveElapsed = 0;
  private spawnTimer = 0;
  private bossSpawned = false;
  private bossDefeatedInWave = false;
  private nextEnemyId = 1;
  private enemies: EnemyEntity[] = [];
  private projectiles: Projectile[] = [];
  private beams: BeamEffect[] = [];
  private telegraphs: BossTelegraph[] = [];
  private particles: Particle[] = [];
  private pickups: Pickup[] = [];
  private ticks: FloatingTick[] = [];
  private lightPulses: ActiveLightPulse[] = [];

  // Telemetry counters
  private scrapEarned = 0;
  private solarCellsEarned = 0;
  private enemiesDefeated = 0;
  private asteroidsShattered = 0;
  private bossesDefeated = 0;
  private pulsesRouted = 0;
  private megaDischarges = 0;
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
    this.onHudUpdate = opts.onHudUpdate;
    this.onWaveFinish = opts.onWaveFinish;

    this.rng = mulberry32((opts.run.seed ^ (opts.run.wave * 2654435761)) >>> 0);
    this.circuit = new CircuitSimulator(
      opts.run.shipId,
      opts.run.placedChips,
      opts.run.relicIds,
      opts.hangarUpgrades.reactorOutput,
      opts.run.bossRelicIds || []
    );

    const ship = SHIPS_BY_ID[opts.run.shipId] || SHIPS_BY_ID.delta_interceptor;
    const sum = this.circuit.summary;
    const route = ORBIT_ROUTES[opts.run.selectedRoute || 'standard'];
    this.maxHull = ship.baseHull + sum.totalMaxHullBonus + opts.hangarUpgrades.hullPlating * 18;
    this.maxShield = ship.baseShield + sum.totalMaxShieldBonus;
    this.hull = Math.min(this.maxHull, opts.run.hull > 0 ? opts.run.hull : this.maxHull);
    this.shield = this.maxShield;
    this.moveSpeed = 305 * ship.baseSpeed * (1 + sum.moveSpeedBonusPct / 100);
    this.pickupRange = (96 + opts.hangarUpgrades.scrapMagnet * 16) * (1 + sum.pickupRangeBonusPct / 100);
    const asc = getAscensionModifier(opts.run.ascension);
    this.scrapBonusMult = 1 + (sum.scrapBonusPct + asc.titaniumBonusPct + route.scrapBonusPct) / 100;

    const isBossWave = opts.run.wave % 5 === 0;
    this.waveDuration = isBossWave ? 80 : opts.run.wave === 1 ? 45 : 60;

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
        this.mountedPods.push({ spriteKey: key, ...podOffsets[pIdx++], aimRot: 0, recoil: 0 });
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

    pbrRenderer.attachCanvas(this.glCanvas);

    this.boundResize = () => this.resize();
    this.boundKeyDown = (e) => {
      this.keys.add(e.code);
      if (e.code === 'Space' && this.surgeCharge >= this.surgeRequired) {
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
    this.py = this.height * 0.74;
  }

  setTheme(theme: ThemeMode) {
    this.theme = theme;
  }

  setPaused(p: boolean) {
    this.paused = p;
    if (!p) this.lastTs = performance.now();
  }

  /** Active 1-tap Tactical Switch: Unleashes Mega Capacitor Volley + Cryo EMP Thermal Vent! */
  triggerTacticalSurgeVent(): boolean {
    if (this.surgeCharge < this.surgeRequired || !this.running || this.paused) return false;
    this.surgeCharge = 0;
    const events = this.circuit.triggerThermalVentAndSurge();
    for (const ev of events) {
      this.executeWeaponFire(ev);
    }
    // Clear hostile bullets inside a 260px Cryo EMP radius & chill nearby foes
    for (const pr of this.projectiles) {
      if (!pr.friendly && Math.hypot(pr.x - this.px, pr.y - this.py) < 280) {
        pr.active = false;
        this.spawnVfx(pr.x, pr.y, 3, 3, 28, 0.18);
      }
    }
    for (const e of this.enemies) {
      if (e.active && Math.hypot(e.x - this.px, e.y - this.py) < 260) {
        this.damageEnemy(e, 34, true, true);
      }
    }
    this.spawnVfx(this.px, this.py, 2, 3, 260, 0.48);
    this.emitDynamicLight(this.px, this.py, 320, 0.3, 0.88, 1.0, 0.45);
    this.shakeTimer = 0.24;
    this.shakeMag = 7.5;
    foleyAudio.playCryoVent();
    nativeBridge.haptic('heavy');
    this.emitHud();
    return true;
  }

  triggerEmergencyShieldReboot() {
    this.run.shieldRebootUsed = true;
    this.shield = this.maxShield;
    this.hull = Math.min(this.maxHull, Math.max(this.hull, Math.round(this.maxHull * 0.45)));
    this.invulnTimer = 2.6;
    for (const pr of this.projectiles) {
      if (!pr.friendly) pr.active = false;
    }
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
    this.py = Math.max(85, Math.min(this.height - 65, this.py));
  }

  private handlePointerDown(e: PointerEvent) {
    foleyAudio.unlock();
    this.pointerActive = true;
    this.pointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  }

  private handlePointerMove(e: PointerEvent) {
    if (!this.pointerActive || e.pointerId !== this.pointerId || this.paused) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.px = Math.max(28, Math.min(this.width - 28, this.px + dx * 1.18));
    this.py = Math.max(88, Math.min(this.height - 68, this.py + dy * 1.18));
    this.pvx = dx * 28;
    this.pvy = dy * 28;
    if (Math.abs(dx) > 2.2 && this.rcsPuffCd <= 0) {
      this.spawnRcsPuff(dx > 0 ? -1 : 1);
      this.rcsPuffCd = 0.08;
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
      x: this.px + side * 22,
      y: this.py + 8,
      vx: side * (55 + Math.random() * 40),
      vy: 35 + Math.random() * 35,
      size: 16 + Math.random() * 10,
      vfxCol: Math.floor(Math.random() * 4),
      vfxRow: 0,
      rot: side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
      spin: 0,
      life: 0.22,
      maxLife: 0.22,
      additive: true,
    });
  }

  private spawnVfx(x: number, y: number, col: number, row: number, size: number, life: number) {
    if (this.particles.length > 220) return;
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
    for (let i = 0; i < count && this.particles.length < 240; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (isBoss ? 115 : 65) + Math.random() * (isBoss ? 230 : 135);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: (isBoss ? 9 : 5) + Math.random() * 7,
        vfxCol: -1,
        vfxRow: -1,
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 14,
        life: 0.35 + Math.random() * 0.45,
        maxLife: 0.8,
        additive: false,
        color,
      });
    }
    this.spawnVfx(x, y, isBoss ? 1 : 0, 3, isBoss ? 175 : 64, isBoss ? 0.52 : 0.26);
    this.emitDynamicLight(x, y, isBoss ? 340 : 185, 1.0, 0.52, 0.14, isBoss ? 0.48 : 0.22);
  }

  private update(dt: number) {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    this.simTime += dt;
    this.waveElapsed += dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.playerFlash > 0) this.playerFlash = Math.max(0, this.playerFlash - dt * 5);
    if (this.shieldImpactTimer > 0) this.shieldImpactTimer = Math.max(0, this.shieldImpactTimer - dt * 2.8);
    if (this.rcsPuffCd > 0) this.rcsPuffCd -= dt;
    if (this.shakeTimer > 0) this.shakeTimer -= dt;

    // Periodic Solar Flare Orbit Sector Event
    const route = ORBIT_ROUTES[this.run.selectedRoute || 'standard'];
    if (route.solarBoost) {
      this.solarFlareTimer += dt;
      const cycle = this.solarFlareTimer % 18;
      this.solarFlareActive = cycle >= 4 && cycle <= 14;
    } else {
      this.solarFlareActive = false;
    }

    // Keyboard movement alongside 1-thumb drag
    let kx = 0;
    let ky = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) kx -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) kx += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) ky -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) ky += 1;
    if (kx !== 0 || ky !== 0) {
      const mag = Math.hypot(kx, ky);
      this.pvx = (kx / mag) * this.moveSpeed;
      this.pvy = (ky / mag) * this.moveSpeed;
      this.px = Math.max(28, Math.min(this.width - 28, this.px + this.pvx * dt));
      this.py = Math.max(88, Math.min(this.height - 68, this.py + this.pvy * dt));
      if (Math.abs(kx) > 0 && this.rcsPuffCd <= 0) {
        this.spawnRcsPuff(kx > 0 ? -1 : 1);
        this.rcsPuffCd = 0.11;
      }
    } else if (!this.pointerActive) {
      this.pvx *= 0.82;
      this.pvy *= 0.82;
    }

    const targetBank = Math.max(-0.24, Math.min(0.24, this.pvx * 0.00085));
    this.bankAngle += (targetBank - this.bankAngle) * Math.min(1, dt * 14);

    // Update wing weapon pod gimbal tracking & recoil spring recovery!
    const nearestForGimbal = this.findNearestEnemy(this.px, this.py, 520);
    for (const pod of this.mountedPods) {
      pod.recoil = Math.max(0, pod.recoil - dt * 26);
      const wantRot = nearestForGimbal
        ? Math.max(-0.55, Math.min(0.55, Math.atan2(nearestForGimbal.y - this.py, nearestForGimbal.x - this.px) + Math.PI * 0.5))
        : this.bankAngle;
      pod.aimRot += (wantRot - pod.aimRot) * Math.min(1, dt * 12);
    }

    if (Math.random() < dt * 26) {
      this.particles.push({
        x: this.px + (Math.random() - 0.5) * 14,
        y: this.py + 30,
        vx: (Math.random() - 0.5) * 16,
        vy: 120 + Math.random() * 55,
        size: 16 + Math.random() * 10,
        vfxCol: 0,
        vfxRow: 0,
        rot: 0,
        spin: 0,
        life: 0.16,
        maxLife: 0.16,
        additive: true,
      });
    }

    // 1. STEP LIVE INTERNAL CIRCUIT ENGINE
    const circRes = this.circuit.step(dt, this.simTime, false);
    this.pulsesRouted += circRes.pulsesCreated;
    this.megaDischarges += circRes.megaDischarges;
    this.surgeCharge = Math.min(this.surgeRequired, this.surgeCharge + circRes.pulsesCreated);

    if (circRes.megaDischarges > 0) {
      foleyAudio.playMegaCapacitor();
      nativeBridge.haptic('medium');
      this.emitDynamicLight(this.px, this.py - 18, 220, 1.0, 0.78, 0.18, 0.25);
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
        const target = this.findNearestEnemy(sat.x, sat.y, 400);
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
            sat.item.weaponType === 'solar_mirror' ? 'solar' : 'rail'
          );
        }
      }
    }

    // 3. WAVE DIRECTOR & MULTI-PART BOSS SPAWNER
    const isBossWave = this.run.wave % 5 === 0;
    if (isBossWave && !this.bossSpawned && this.waveElapsed >= 2.0) {
      this.spawnStationBoss();
    }

    const asc = getAscensionModifier(this.run.ascension);
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && (!isBossWave || !this.bossDefeatedInWave)) {
      const wavePressure = 1 + (this.run.wave - 1) * 0.14;
      const baseInterval = isBossWave ? 2.6 : Math.max(0.42, 1.32 / (wavePressure * asc.spawnRateMult));
      this.spawnTimer = baseInterval;
      this.spawnWaveUnit();
    }

    // 4. UPDATE ALL ENTITIES
    this.updateEnemies(dt);
    this.updateBossTelegraphs(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateEffects(dt);

    if (isBossWave && this.bossSpawned && this.bossDefeatedInWave && !this.enemies.some((e) => e.isBoss)) {
      this.finishWave(this.run.mode === 'orbit_campaign' && this.run.wave >= this.run.maxWaves ? 'victory' : 'wave_cleared');
      return;
    }
    if (!isBossWave && this.waveElapsed >= this.waveDuration) {
      this.finishWave(this.run.mode === 'orbit_campaign' && this.run.wave >= this.run.maxWaves ? 'victory' : 'wave_cleared');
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
    const baseDmg = (def.stats.damage || 16) * ev.power;
    const isCrit = Math.random() < (def.stats.critChance || 0.05) + ev.extraCrit;
    const finalDmg = baseDmg * (isCrit ? 1.65 : 1.0);
    const pierce = (def.stats.pierce || 1) + ev.extraPierce + (this.circuit.getSynergyTier('Rail-Kinetic') >= 1 ? 1 : 0);
    const ricochet = (def.stats.ricochet || 0) + ev.extraRicochet;
    const count = (def.stats.projectileCount || 1) + (ev.isMega && def.weaponType === 'flak_cannon' ? 3 : 0);

    // Kick back a mounted wing pod visually!
    if (this.mountedPods.length > 0) {
      const pod = this.mountedPods[Math.abs(ev.chip.x + ev.chip.y) % this.mountedPods.length];
      pod.recoil = ev.isMega ? 6.5 : 4.0;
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
      this.emitDynamicLight(muzzleX, muzzleY, 160, 1.0, 0.85, 0.25, 0.14);
      for (let i = 0; i < count; i++) {
        const spread = (i - (count - 1) * 0.5) * 0.14;
        this.fireSolarBeam(muzzleX, muzzleY, baseAngle + spread, dmg, ev.isMega, ev.isCryo, slrTier >= 2);
      }
      return;
    }

    if (def.weaponType === 'arc_emitter') {
      foleyAudio.playRailgun(ev.isMega);
      this.emitDynamicLight(muzzleX, muzzleY, 190, 1.0, 0.82, 0.22, 0.18);
      this.fireArcChain(muzzleX, muzzleY, finalDmg, ev.isMega, ev.isCryo, 2 + ricochet + (arcTier >= 2 ? 3 : 0));
      return;
    }

    if (def.weaponType === 'flak_cannon') {
      foleyAudio.playFlak();
      const dmg = finalDmg * rlkMult;
      for (let i = 0; i < count; i++) {
        const spread = (i - (count - 1) * 0.5) * 0.16 + (Math.random() - 0.5) * 0.05;
        const a = baseAngle + spread;
        this.spawnFriendlyProjectile(muzzleX, muzzleY, Math.cos(a) * 580, Math.sin(a) * 580, dmg, pierce, ricochet, ev.isMega, ev.isCryo, 'flak');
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
        this.spawnFriendlyProjectile(muzzleX, muzzleY, Math.cos(a) * 510, Math.sin(a) * 510, dmg, pierce + 1, ricochet, ev.isMega, ev.isCryo, 'plasma');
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
        'rail'
      );
    }
    this.spawnVfx(muzzleX, muzzleY, ev.isMega ? 2 : 1, 1, ev.isMega ? 62 : 34, 0.16);
    this.emitDynamicLight(muzzleX, muzzleY, 150, 0.32, 0.86, 1.0, 0.12);
  }

  private fireSolarBeam(sx: number, sy: number, angle: number, damage: number, isMega: boolean, isCryo: boolean, refract: boolean) {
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
      // Also check boss destructible pylons!
      if (e.pylons) {
        for (const py of e.pylons) {
          if (!py.active) continue;
          const t = Math.max(0, Math.min(1, ((py.x - sx) * dx + (py.y - sy) * dy) / lenSq));
          if (Math.hypot(py.x - (sx + t * dx), py.y - (sy + t * dy)) <= 22 + beamWidth) {
            this.damageBossPylon(e, py, damage, isMega);
          }
        }
      }
      const t = Math.max(0, Math.min(1, ((e.x - sx) * dx + (e.y - sy) * dy) / lenSq));
      if (Math.hypot(e.x - (sx + t * dx), e.y - (sy + t * dy)) <= e.radius + beamWidth * 0.8) {
        this.damageEnemy(e, damage, isCryo, isMega);
        if (!firstHit) firstHit = e;
      }
    }
    if (refract && firstHit) {
      const near = this.findNearestEnemy(firstHit.x, firstHit.y, 190, firstHit.id);
      if (near) {
        this.beams.push({ x1: firstHit.x, y1: firstHit.y, x2: near.x, y2: near.y, color: '#F59E0B', width: 4.5, ttl: 0.16, maxTtl: 0.16 });
        this.damageEnemy(near, damage * 0.65, isCryo, false);
      }
    }
  }

  private fireArcChain(sx: number, sy: number, damage: number, isMega: boolean, isCryo: boolean, maxJumps: number) {
    let curX = sx;
    let curY = sy;
    const visited = new Set<number>();
    let curDmg = damage;
    for (let j = 0; j < maxJumps; j++) {
      let best: EnemyEntity | null = null;
      let bestD = j === 0 ? 480 : 220;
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
        ttl: 0.20,
        maxTtl: 0.20,
        jagged: true,
      });
      this.spawnVfx(best.x, best.y, 2, 2, isMega ? 54 : 32, 0.18);
      this.damageEnemy(best, curDmg, isCryo, isMega);
      curX = best.x;
      curY = best.y;
      curDmg *= 0.82;
    }
  }

  private triggerShieldPulseWave() {
    this.spawnVfx(this.px, this.py, 2, 3, 210, 0.42);
    for (const e of this.enemies) {
      if (!e.active) continue;
      if (Math.hypot(e.x - this.px, e.y - this.py) < 165) {
        this.damageEnemy(e, 26, true, false);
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
    style: Projectile['style']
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
      style,
      life: 0,
      maxLife: 1.85,
      hitIds: [],
    });
  }

  private spawnWaveUnit() {
    const asc = getAscensionModifier(this.run.ascension);
    const routeId = this.run.selectedRoute || 'standard';
    const waveScale = (1 + (this.run.wave - 1) * 0.24) * asc.enemyHpMult * (routeId === 'drone_convoy' ? 1.15 : 1.0);
    const spdScale = asc.enemySpeedMult;
    const roll = this.rng();

    let kind: EnemyEntity['kind'] = 'probe';
    let spriteKey = 'enemy_probe_scout';
    let radius = 20;
    let hp = 32 * waveScale;
    let speed = 78 * spdScale;
    let scrapValue = 4;

    const astCut = routeId === 'asteroid_belt' ? 0.50 : 0.26;
    if (roll < astCut) {
      kind = 'asteroid';
      spriteKey = `asteroid_${1 + Math.floor(this.rng() * 3)}`;
      radius = 23 + this.rng() * 10;
      hp = 46 * waveScale;
      speed = (58 + this.rng() * 38) * spdScale;
      scrapValue = 6;
    } else if (roll < astCut + 0.08) {
      kind = 'debris';
      spriteKey = 'debris_panel';
      radius = 21;
      hp = 26 * waveScale;
      speed = 70 * spdScale;
      scrapValue = 4;
    } else if (roll < 0.66) {
      kind = 'probe';
      spriteKey = 'enemy_probe_scout';
      radius = 20;
      hp = 34 * waveScale;
      speed = 84 * spdScale;
      scrapValue = 5;
    } else if (roll < 0.82 && this.run.wave >= 2) {
      kind = 'drone';
      spriteKey = 'enemy_drone_interceptor';
      radius = 21;
      hp = 42 * waveScale;
      speed = 115 * spdScale;
      scrapValue = 6;
    } else if (roll < 0.92 && this.run.wave >= 3) {
      kind = 'relay';
      spriteKey = 'enemy_shield_relay';
      radius = 25;
      hp = 68 * waveScale;
      speed = 55 * spdScale;
      scrapValue = 8;
    } else if (this.run.wave >= 4 || routeId === 'drone_convoy') {
      kind = 'mortar';
      spriteKey = 'enemy_mortar_barge';
      radius = 28;
      hp = 96 * waveScale;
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
      spin: kind === 'asteroid' || kind === 'debris' ? (this.rng() - 0.5) * 2.6 : kind === 'relay' ? 1.1 : 0,
      radius,
      hp,
      maxHp: hp,
      shield: kind === 'relay' ? hp * 0.45 : 0,
      fireCd: 1.2 + this.rng() * 1.5,
      flash: 0,
      chillTimer: 0,
      phaseTimer: this.rng() * 6,
      isBoss: false,
      scrapValue,
    });
  }

  private spawnStationBoss() {
    this.bossSpawned = true;
    const isHelios = this.run.wave % 10 === 0;
    const asc = getAscensionModifier(this.run.ascension);
    const hp = (isHelios ? 1850 : 1250) * (1 + (this.run.wave - 5) * 0.18) * asc.enemyHpMult;
    const pylonHp = Math.round(hp * 0.20);
    const pylons: BossPylon[] = [0, 1, 2, 3].map((i) => ({
      active: true,
      angleOffset: (i * Math.PI) / 2,
      orbitDist: 64,
      hp: pylonHp,
      maxHp: pylonHp,
      flash: 0,
      x: this.width * 0.5,
      y: -110,
    }));

    this.enemies.push({
      active: true,
      id: this.nextEnemyId++,
      kind: isHelios ? 'boss_helios' : 'boss_foundry',
      spriteKey: isHelios ? 'boss_helios_array' : 'boss_foundry_core',
      x: this.width * 0.5,
      y: -110,
      vx: 38,
      vy: 42,
      rot: 0,
      spin: 0.36,
      radius: 68,
      hp,
      maxHp: hp,
      shield: hp * 0.15,
      fireCd: 1.6,
      laserCd: 4.5,
      flash: 0,
      chillTimer: 0,
      phaseTimer: 0,
      isBoss: true,
      scrapValue: 55,
      pylons,
    });
    foleyAudio.playExplosion(false);
    this.emitHud();
  }

  private damageBossPylon(boss: EnemyEntity, py: BossPylon, dmg: number, isMega: boolean) {
    if (!py.active) return;
    py.hp -= dmg;
    py.flash = 1;
    // Partial kinetic transfer to station core
    boss.hp = Math.max(1, boss.hp - dmg * 0.35);
    if (this.ticks.length < 28) {
      this.ticks.push({
        x: py.x,
        y: py.y - 12,
        text: `${Math.round(dmg)}`,
        color: isMega ? '#FDE047' : '#FB923C',
        big: isMega,
        life: 0.45,
        maxLife: 0.45,
      });
    }
    if (py.hp <= 0) {
      py.active = false;
      this.hitstopTimer = 0.025;
      this.shakeTimer = 0.28;
      this.shakeMag = 8;
      foleyAudio.playExplosion(true);
      nativeBridge.haptic('heavy');
      this.spawnDebrisBurst(py.x, py.y, 18, '#F59E0B', false);
      // Drop bonus scrap burst from shattered pylon!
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
          tg.fireTtl = 0.48;
          foleyAudio.playSolarBeam(true);
          this.shakeTimer = 0.16;
          this.shakeMag = 5;
        }
      } else {
        tg.fireTtl -= dt;
        // Sweeping beam hit check against player core
        const ex = tg.x1 + Math.cos(tg.angle) * 760;
        const ey = tg.y1 + Math.sin(tg.angle) * 760;
        const dx = ex - tg.x1;
        const dy = ey - tg.y1;
        const t = Math.max(0, Math.min(1, ((this.px - tg.x1) * dx + (this.py - tg.y1) * dy) / (dx * dx + dy * dy)));
        if (Math.hypot(this.px - (tg.x1 + t * dx), this.py - (tg.y1 + t * dy)) < 18) {
          this.applyPlayerDamage(18, Math.atan2(tg.y1 - this.py, tg.x1 - this.px));
        }
        if (tg.fireTtl <= 0) {
          this.telegraphs.splice(i, 1);
        }
      }
    }
  }

  private updateEnemies(dt: number) {
    const cryoTier = this.circuit.getSynergyTier('Cryo-Cool');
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
      e.rot += e.spin * dt * chillFactor;

      if (e.isBoss) {
        if (e.y < 148) {
          e.y += e.vy * dt;
        } else {
          e.x += e.vx * dt * chillFactor;
          if (e.x < 94 || e.x > this.width - 94) e.vx *= -1;
          e.y = 148 + Math.sin(e.phaseTimer * 1.1) * 18;
        }

        // Sync destructible radial defense pylons around Boss frame
        let activePylons = 0;
        if (e.pylons) {
          for (const py of e.pylons) {
            if (!py.active) continue;
            activePylons++;
            if (py.flash > 0) py.flash = Math.max(0, py.flash - dt * 6);
            const a = e.rot + py.angleOffset;
            py.x = e.x + Math.cos(a) * py.orbitDist;
            py.y = e.y + Math.sin(a) * py.orbitDist;
          }
        }

        // Radial volley cadence scales with remaining pylons; Phase 2 (<=2 pylons) unlocks Telegraphed Laser Sweeps!
        e.fireCd -= dt * chillFactor;
        if (e.fireCd <= 0) {
          e.fireCd = e.kind === 'boss_helios' ? 1.45 : 1.65;
          const spokes = Math.max(5, 4 + activePylons * 2);
          const offset = e.phaseTimer * 0.75;
          for (let k = 0; k < spokes; k++) {
            const a = offset + (k * Math.PI * 2) / spokes;
            this.projectiles.push({
              active: true,
              friendly: false,
              x: e.x + Math.cos(a) * 52,
              y: e.y + Math.sin(a) * 52,
              vx: Math.cos(a) * 165,
              vy: Math.sin(a) * 165,
              radius: 6,
              damage: 14,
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

        // Telegraphed Boss Targeting Laser!
        e.laserCd = (e.laserCd ?? 4.5) - dt * chillFactor * (activePylons <= 2 ? 1.35 : 0.85);
        if (e.laserCd <= 0 && e.y >= 120) {
          e.laserCd = activePylons <= 2 ? 3.8 : 5.6;
          const aim = Math.atan2(this.py - e.y, this.px - e.x);
          this.telegraphs.push({
            x1: e.x,
            y1: e.y,
            angle: aim,
            charge: 0,
            maxCharge: 0.85,
            firing: false,
            fireTtl: 0,
          });
        }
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

        if (e.kind === 'probe' || e.kind === 'mortar' || e.kind === 'drone') {
          e.fireCd -= dt * chillFactor;
          if (e.fireCd <= 0 && e.y > 40 && e.y < this.height * 0.65) {
            e.fireCd = e.kind === 'mortar' ? 2.4 : 2.9;
            const aim = Math.atan2(this.py - e.y, this.px - e.x);
            const shots = e.kind === 'mortar' ? 3 : 1;
            for (let s = 0; s < shots; s++) {
              const a = aim + (s - (shots - 1) * 0.5) * 0.25;
              this.projectiles.push({
                active: true,
                friendly: false,
                x: e.x,
                y: e.y + 12,
                vx: Math.cos(a) * (e.kind === 'mortar' ? 155 : 195),
                vy: Math.sin(a) * (e.kind === 'mortar' ? 155 : 195),
                radius: e.kind === 'mortar' ? 7 : 5.5,
                damage: e.kind === 'mortar' ? 14 : 10,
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

      if (Math.hypot(e.x - this.px, e.y - this.py) < e.radius + 18) {
        this.applyPlayerDamage(e.isBoss ? 24 : 15, Math.atan2(e.y - this.py, e.x - this.px));
        if (!e.isBoss) {
          e.hp -= 45;
          e.flash = 1;
          if (e.hp <= 0) this.destroyEnemy(e);
        }
      }

      if (!e.isBoss && e.y > this.height + 64) {
        e.active = false;
      }
    }
  }

  private damageEnemy(e: EnemyEntity, dmg: number, isCryo: boolean, isMega: boolean) {
    if (!e.active) return;
    let finalDmg = dmg;
    // Intact Boss Pylons reduce core hull damage by 40% until shattered!
    if (e.isBoss && e.pylons && e.pylons.some((p) => p.active)) {
      finalDmg *= 0.6;
    }
    if (e.chillTimer > 0 && this.circuit.getSynergyTier('Cryo-Cool') >= 2) {
      finalDmg *= 1.25;
    }
    if (e.shield > 0) {
      const absorb = Math.min(e.shield, finalDmg);
      e.shield -= absorb;
      finalDmg -= absorb;
    }
    e.hp -= finalDmg;
    e.flash = 1;
    if (isCryo) e.chillTimer = 3.0;
    this.run.totalDamageDealt += Math.round(dmg);

    if (isMega) {
      this.spawnVfx(e.x, e.y, 1, 2, 54, 0.22);
    }

    if (this.ticks.length < 28 && (isMega || finalDmg >= 18 || Math.random() < 0.45)) {
      this.ticks.push({
        x: e.x + (Math.random() - 0.5) * 18,
        y: e.y - e.radius * 0.6,
        text: `${Math.round(finalDmg)}`,
        color: isMega ? '#FDE047' : isCryo ? '#67E8F9' : '#FFFFFF',
        big: isMega || finalDmg >= 45,
        life: 0.55,
        maxLife: 0.55,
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

    if (e.isBoss) {
      this.bossesDefeated++;
      this.bossDefeatedInWave = true;
      this.telegraphs = [];
      this.hitstopTimer = 0.034;
      this.shakeTimer = 0.48;
      this.shakeMag = 12;
      foleyAudio.playExplosion(true);
      nativeBridge.haptic('heavy');
      this.spawnDebrisBurst(e.x, e.y, 38, '#EA580C', true);
      for (let k = 0; k < 10; k++) {
        const a = (k * Math.PI * 2) / 10;
        this.pickups.push({
          x: e.x + Math.cos(a) * 28,
          y: e.y + Math.sin(a) * 28,
          vx: Math.cos(a) * 70,
          vy: Math.sin(a) * 70,
          kind: k % 3 === 0 ? 'solar_cell' : 'titanium',
          value: k % 3 === 0 ? 1 : 6,
          rot: Math.random() * 6,
          life: 16,
        });
      }
    } else {
      foleyAudio.playExplosion(false);
      this.spawnDebrisBurst(e.x, e.y, 10, e.kind === 'asteroid' ? '#94A3B8' : '#F59E0B', false);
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
  }

  private applyPlayerDamage(amount: number, impactAngle = -Math.PI * 0.5) {
    if (this.invulnTimer > 0) return;
    this.invulnTimer = 0.65;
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
        if (p.isCryo && cryoTier === 3) {
          for (const hp of this.projectiles) {
            if (!hp.friendly && hp.active && Math.hypot(hp.x - p.x, hp.y - p.y) < 18) {
              hp.active = false;
              this.spawnVfx(hp.x, hp.y, 3, 3, 24, 0.16);
            }
          }
        }

        let consumed = false;
        for (const e of this.enemies) {
          if (!e.active) continue;
          // Check boss destructible pylons FIRST!
          if (e.pylons) {
            for (const py of e.pylons) {
              if (!py.active) continue;
              if (Math.hypot(py.x - p.x, py.y - p.y) <= 22 + p.radius) {
                this.damageBossPylon(e, py, p.damage, p.isMega);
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
            this.damageEnemy(e, p.damage, p.isCryo, p.isMega);

            if (p.style === 'rail') {
              this.spawnVfx(p.x, p.y, 1, 1, p.isMega ? 58 : 30, 0.18);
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
        if (Math.hypot(p.x - this.px, p.y - this.py) <= 13 + p.radius) {
          p.active = false;
          this.applyPlayerDamage(p.damage, Math.atan2(p.y - this.py, p.x - this.px));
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
        const pull = 440 + (this.pickupRange - dist) * 3.2;
        pk.vx = (dx / Math.max(1, dist)) * pull;
        pk.vy = (dy / Math.max(1, dist)) * pull;
      } else {
        pk.vx *= 0.94;
        pk.vy = Math.min(72, pk.vy + 45 * dt);
      }
      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;

      if (dist < 26) {
        if (pk.kind === 'solar_cell') {
          this.solarCellsEarned += 1;
          this.shield = Math.min(this.maxShield, this.shield + 6);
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
      scrapEarned: this.scrapEarned + (outcome !== 'defeat' ? 18 + this.run.wave * 5 : 0),
      solarCellsEarned: this.solarCellsEarned,
      enemiesDefeated: this.enemiesDefeated,
      asteroidsShattered: this.asteroidsShattered,
      bossesDefeated: this.bossesDefeated,
      pulsesRouted: this.pulsesRouted,
      megaDischarges: this.megaDischarges,
      remainingHull: Math.round(this.hull),
      remainingShield: Math.round(this.shield),
    });
  }

  private emitHud() {
    const boss = this.enemies.find((e) => e.isBoss && e.active);
    const pylonsLeft = boss?.pylons ? boss.pylons.filter((p) => p.active).length : 0;
    const route = ORBIT_ROUTES[this.run.selectedRoute || 'standard'];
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
      bossName: boss ? (boss.kind === 'boss_helios' ? 'HELIOS SOLAR ARRAY' : 'FOUNDRY CORE STATION') : null,
      bossHpRatio: boss ? Math.max(0, boss.hp / boss.maxHp) : 0,
      bossPylonsLeft: pylonsLeft,
      pulsesPerSec: Number(this.circuit.summary.estimatedPulsesPerSec.toFixed(1)),
      surgeChargePct: Math.min(100, Math.round((this.surgeCharge / this.surgeRequired) * 100)),
      routeTag: route.tag,
      solarFlareActive: this.solarFlareActive,
      shieldRebootReady: !this.run.shieldRebootUsed,
    });
  }

  // ===========================================================================
  // DUAL-LAYER RENDERING WITH DYNAMIC WEBGL2 POINT LIGHTS & HEX SHIELD LATTICE
  // ===========================================================================

  private render() {
    const dark = this.theme === 'dark';
    const shakeX = this.shakeTimer > 0 && !this.reducedFlash ? (Math.random() - 0.5) * this.shakeMag : 0;
    const shakeY = this.shakeTimer > 0 && !this.reducedFlash ? (Math.random() - 0.5) * this.shakeMag : 0;

    // 1. Background Orbital Photograph + Cirrus Parallax + Floating Orbital Drop Shadows
    const bg = this.bgCtx;
    const bgImg = dark ? pbrRenderer.bgDarkImg : pbrRenderer.bgLightImg;
    if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
      const scale = Math.max(this.width / bgImg.naturalWidth, this.height / bgImg.naturalHeight);
      const dw = bgImg.naturalWidth * scale;
      const dh = bgImg.naturalHeight * scale;
      const ox = (this.width - dw) * 0.5;
      const drift = Math.sin(this.simTime * 0.14) * 14;
      bg.drawImage(bgImg, ox, (this.height - dh) * 0.5 + drift, dw, dh);
    } else {
      bg.fillStyle = dark ? '#0B1324' : '#356EB2';
      bg.fillRect(0, 0, this.width, this.height);
    }

    // Golden sunlit wash during Solar Flare event
    if (this.solarFlareActive) {
      const flareGrad = bg.createLinearGradient(0, 0, this.width, this.height * 0.6);
      flareGrad.addColorStop(0, 'rgba(250, 204, 21, 0.24)');
      flareGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      bg.fillStyle = flareGrad;
      bg.fillRect(0, 0, this.width, this.height);
    }

    bg.save();
    for (let c = 0; c < 5; c++) {
      const cx = ((c * 137 + this.simTime * (12 + c * 3)) % (this.width + 180)) - 90;
      const cy = ((c * 193 + this.simTime * (48 + c * 11)) % (this.height + 220)) - 110;
      const grad = bg.createRadialGradient(cx, cy, 8, cx, cy, 92);
      grad.addColorStop(0, dark ? 'rgba(148, 197, 255, 0.055)' : 'rgba(255, 255, 255, 0.14)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      bg.fillStyle = grad;
      bg.beginPath();
      bg.ellipse(cx, cy, 92, 42, 0.3, 0, Math.PI * 2);
      bg.fill();
    }
    bg.fillStyle = dark ? 'rgba(0, 0, 0, 0.38)' : 'rgba(6, 26, 62, 0.24)';
    bg.beginPath();
    bg.ellipse(this.px + 14, this.py + 22, 28, 20, this.bankAngle, 0, Math.PI * 2);
    bg.fill();
    for (const e of this.enemies) {
      if (!e.active) continue;
      bg.beginPath();
      bg.ellipse(e.x + 12, e.y + 18, e.radius * 0.92, e.radius * 0.72, 0, 0, Math.PI * 2);
      bg.fill();
    }
    bg.restore();

    // 2. WebGL2 PBR Normal-Mapped 2.5D Sprites + 3 LIVE DYNAMIC POINT LIGHTS!
    const useGL = pbrRenderer.isWebGL;
    if (useGL) {
      const dynLights: DynamicPointLight[] = this.lightPulses.slice(0, 3).map((lp) => ({
        x: (lp.x + shakeX) * this.dpr,
        y: (lp.y + shakeY) * this.dpr,
        radius: lp.radius * this.dpr,
        r: lp.r,
        g: lp.g,
        b: lp.b,
        intensity: Math.max(0, lp.ttl / lp.maxTtl) * 1.4,
      }));
      pbrRenderer.beginFrame(this.glCanvas.width, this.glCanvas.height, dark, dynLights);
    }

    const drawSpr = (
      key: string,
      x: number,
      y: number,
      w: number,
      h: number,
      rot: number,
      opts: { flash?: number; heatGlow?: number; alpha?: number; tintR?: number; tintG?: number; tintB?: number } = {}
    ) => {
      if (useGL) {
        pbrRenderer.drawSpriteWebGL({
          key,
          x: (x + shakeX) * this.dpr,
          y: (y + shakeY) * this.dpr,
          w: w * this.dpr,
          h: h * this.dpr,
          rot,
          ...opts,
        });
      } else {
        pbrRenderer.drawSprite2D(this.fxCtx, { key, x: x + shakeX, y: y + shakeY, w, h, rot, ...opts });
      }
    };

    for (const pk of this.pickups) {
      drawSpr(pk.kind === 'solar_cell' ? 'pickup_solar_cell' : 'pickup_titanium', pk.x, pk.y, 24, 24, pk.rot);
    }

    for (const e of this.enemies) {
      const sz = e.radius * 2.45;
      const tint = e.chillTimer > 0 ? { tintR: 0.72, tintG: 0.94, tintB: 1.15 } : {};
      drawSpr(e.spriteKey, e.x, e.y, sz, sz, e.rot, {
        flash: e.flash,
        heatGlow: e.isBoss ? 0.25 + 0.15 * Math.sin(this.simTime * 5) : 0,
        ...tint,
      });
      // Draw destructible Boss Pylon turrets mounted around the Boss rim!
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

    for (const sat of this.escorts) {
      drawSpr('pod_escort_sat', sat.x, sat.y, 32, 32, sat.angle + Math.PI * 0.5);
    }

    // Mounted Wing Pods with live Gimbal Aiming + Recoil Kickback!
    const ship = SHIPS_BY_ID[this.run.shipId] || SHIPS_BY_ID.delta_interceptor;
    const cosB = Math.cos(this.bankAngle);
    const sinB = Math.sin(this.bankAngle);
    for (const pod of this.mountedPods) {
      const recoilY = pod.oy + pod.recoil;
      const wx = this.px + pod.ox * cosB - recoilY * sinB;
      const wy = this.py + pod.ox * sinB + recoilY * cosB;
      drawSpr(pod.spriteKey, wx, wy, 30, 30, pod.aimRot);
    }

    const heatNorm = this.circuit.heatLevel / 100;
    const invulnAlpha = this.invulnTimer > 0 ? 0.65 + 0.35 * Math.sin(this.simTime * 28) : 1.0;
    drawSpr(ship.spriteKey, this.px, this.py, 76, 76, this.bankAngle, {
      flash: this.playerFlash,
      heatGlow: this.circuit.inRedline ? 0.65 + 0.25 * Math.sin(this.simTime * 14) : heatNorm > 0.5 ? (heatNorm - 0.5) * 1.1 : 0,
      alpha: invulnAlpha,
    });

    // 3. Top VFX Layer (Additive Beams, Boss Telegraphs, Hex Shield Impact, Projectiles, Ticks)
    const fx = this.fxCtx;
    fx.clearRect(0, 0, this.width, this.height);
    fx.save();
    fx.translate(shakeX, shakeY);

    // Thermal Overdrive Redline Aura when heat is in the 70%-95% Sweet Spot!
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

    // Directional Hexagonal Sapphire Shield Impact Flash!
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
      // Hex lattice accent arcs at impact zone
      fx.strokeStyle = `rgba(224, 242, 254, ${this.shieldImpactTimer * 0.9})`;
      fx.lineWidth = 2;
      fx.beginPath();
      fx.arc(this.px, this.py, 36, this.shieldImpactAngle - 0.55, this.shieldImpactAngle + 0.55);
      fx.stroke();
      fx.restore();
    }

    // Boss Telegraphed Targeting Lasers!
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

    // Enemy & Boss Pylon mini health bars
    for (const e of this.enemies) {
      if (e.pylons) {
        for (const py of e.pylons) {
          if (!py.active || py.hp >= py.maxHp) continue;
          fx.fillStyle = 'rgba(8, 15, 28, 0.85)';
          fx.fillRect(py.x - 14, py.y - 22, 28, 4);
          fx.fillStyle = '#FACC15';
          fx.fillRect(py.x - 14, py.y - 22, 28 * Math.max(0, py.hp / py.maxHp), 4);
        }
      }
      if (e.isBoss || e.hp >= e.maxHp) continue;
      const bw = Math.max(26, e.radius * 1.4);
      const bx = e.x - bw * 0.5;
      const by = e.y - e.radius - 10;
      fx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      fx.fillRect(bx, by, bw, 4);
      fx.fillStyle = '#EA580C';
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
          const len = p.isMega ? 38 : 24;
          const grad = fx.createLinearGradient(-len, 0, 6, 0);
          grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
          grad.addColorStop(0.6, p.isMega ? '#F59E0B' : '#38BDF8');
          grad.addColorStop(1, '#FFFFFF');
          fx.strokeStyle = grad;
          fx.lineWidth = p.isMega ? 5.5 : 3.2;
          fx.lineCap = 'round';
          fx.beginPath();
          fx.moveTo(-len, 0);
          fx.lineTo(6, 0);
          fx.stroke();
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
      if (slot.kind === 'blocked') continue;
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
