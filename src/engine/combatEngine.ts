/**
 * Orbital Foundry: Starship Circuit — 60 FPS Portrait Bullet-Heaven Orbital Combat Engine
 *
 * Features:
 *  - Dual-Layer Synced Rendering: WebGL2 PBR Normal-Mapped 2.5D Sprites + Additive VFX Canvas2D
 *  - Zero-latency 1-thumb relative drag steering (thumb never occludes craft) + WASD/Arrows
 *  - Live Internal Circuit Simulator drives ALL weapons, Capacitor Mega-Discharges, Shield Pulses,
 *    Escort Micro-Satellites, and Mini Circuit Telemetry Strip in exact engineered rhythms!
 *  - 60-second escalating orbital waves (45s on Wave 1 for snappy pace, 60s standard, Boss on W5/W10)
 *  - 30ms crisp hitstop + camera micro-shake on Boss Core shatter & Mega-Discharges
 *  - Object-pooled projectiles, particles, beams, and magnetic Titanium Scrap / Solar Cell pickups
 */

import { ITEMS_BY_ID } from '../data/itemsCatalog';
import { SHIPS_BY_ID, getAscensionModifier, mulberry32 } from '../data/shipsAndModes';
import { foleyAudio } from '../services/audioEngine';
import { nativeBridge } from '../services/nativeBridge';
import type { ActiveRunState, ItemDef, ThemeMode } from '../types';
import { CircuitSimulator, type WeaponFireEvent } from './circuitEngine';
import { pbrRenderer } from './webglRenderer';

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

interface FloatingTick {
  x: number;
  y: number;
  text: string;
  color: string;
  big: boolean;
  life: number;
  maxLife: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  vfxCol: number; // 0..3 in atlas_vfx.png
  vfxRow: number; // 0..3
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

interface EscortSat {
  angle: number;
  orbitRadius: number;
  item: ItemDef;
  fireCd: number;
  x: number;
  y: number;
}

export interface CombatHudSnapshot {
  hull: number;
  maxHull: number;
  shield: number;
  maxShield: number;
  heat: number;
  overheated: boolean;
  scrap: number;
  solarCells: number;
  waveTimeLeft: number;
  waveDuration: number;
  wave: number;
  bossName: string | null;
  bossHpRatio: number;
  pulsesPerSec: number;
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
  private bgScroll = 0;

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
  private moveSpeed = 310;
  private pickupRange = 95;
  private scrapBonusMult = 1.0;

  // Input state (relative 1-thumb drag + keyboard)
  private pointerActive = false;
  private pointerId = -1;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private keys = new Set<string>();
  private rcsPuffCd = 0;

  // Mounted visual pods on craft wings
  private mountedPods: Array<{ spriteKey: string; ox: number; oy: number }> = [];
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
  private particles: Particle[] = [];
  private pickups: Pickup[] = [];
  private ticks: FloatingTick[] = [];

  // Telemetry counters for this wave
  private scrapEarned = 0;
  private solarCellsEarned = 0;
  private enemiesDefeated = 0;
  private asteroidsShattered = 0;
  private bossesDefeated = 0;
  private pulsesRouted = 0;
  private megaDischarges = 0;
  private hudEmitAccum = 0;
  private railShotCounter = 0;

  // Bound event listeners for clean teardown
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
      opts.hangarUpgrades.reactorOutput
    );

    const ship = SHIPS_BY_ID[opts.run.shipId] || SHIPS_BY_ID.delta_interceptor;
    const sum = this.circuit.summary;
    this.maxHull = ship.baseHull + sum.totalMaxHullBonus + opts.hangarUpgrades.hullPlating * 18;
    this.maxShield = ship.baseShield + sum.totalMaxShieldBonus;
    this.hull = Math.min(this.maxHull, opts.run.hull > 0 ? opts.run.hull : this.maxHull);
    this.shield = this.maxShield; // Shields recharge fully before each wave sortie!
    this.moveSpeed = 305 * ship.baseSpeed * (1 + sum.moveSpeedBonusPct / 100);
    this.pickupRange = (96 + opts.hangarUpgrades.scrapMagnet * 16) * (1 + sum.pickupRangeBonusPct / 100);
    const asc = getAscensionModifier(opts.run.ascension);
    this.scrapBonusMult = 1 + (sum.scrapBonusPct + asc.titaniumBonusPct) / 100;

    // 60-second escalating orbital waves (Wave 1 slightly snappier at 45s; Boss waves last until boss shatter!)
    const isBossWave = opts.run.wave % 5 === 0;
    this.waveDuration = isBossWave ? 75 : opts.run.wave === 1 ? 45 : 60;

    // Populate external mounted weapon pod visuals bolted to craft hardpoints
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
        this.mountedPods.push({ spriteKey: key, ...podOffsets[pIdx++] });
      }
    }

    // Spawn autonomous escort micro-satellites around the vessel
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

    // Attach WebGL2 PBR renderer
    pbrRenderer.attachCanvas(this.glCanvas);

    // Bind input & resize listeners
    this.boundResize = () => this.resize();
    this.boundKeyDown = (e) => this.keys.add(e.code);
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

  /** Triggered by 1x/run opt-in Rewarded Ad Emergency Shield Reboot! */
  triggerEmergencyShieldReboot() {
    this.run.shieldRebootUsed = true;
    this.shield = this.maxShield;
    this.hull = Math.min(this.maxHull, Math.max(this.hull, Math.round(this.maxHull * 0.45)));
    this.invulnTimer = 2.6;
    // Clear hostile bullets nearby in a sapphire EMP pulse
    for (const pr of this.projectiles) {
      if (!pr.friendly) pr.active = false;
    }
    this.spawnVfx(this.px, this.py, 2, 3, 180, 0.55);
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
      if (!this.paused) {
        this.update(rawDt);
      }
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
    // 1.15x crisp 1-thumb responsiveness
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
      const spd = (isBoss ? 110 : 65) + Math.random() * (isBoss ? 220 : 135);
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
    this.spawnVfx(x, y, isBoss ? 1 : 0, 3, isBoss ? 165 : 64, isBoss ? 0.52 : 0.26);
  }

  private update(dt: number) {
    // 30ms crisp boss shatter / mega hitstop
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    this.simTime += dt;
    this.waveElapsed += dt;
    this.bgScroll = (this.bgScroll + dt * 42) % this.height;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.playerFlash > 0) this.playerFlash = Math.max(0, this.playerFlash - dt * 5);
    if (this.rcsPuffCd > 0) this.rcsPuffCd -= dt;
    if (this.shakeTimer > 0) this.shakeTimer -= dt;

    // Keyboard movement support alongside 1-thumb drag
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

    // Crisp aerodynamic/attitude bank lean
    const targetBank = Math.max(-0.24, Math.min(0.24, this.pvx * 0.00085));
    this.bankAngle += (targetBank - this.bankAngle) * Math.min(1, dt * 14);

    // Subtle main engine plume ticks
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

    // =========================================================================
    // 1. STEP LIVE INTERNAL CIRCUIT ENGINE!
    // =========================================================================
    const circRes = this.circuit.step(dt, this.simTime, false);
    this.pulsesRouted += circRes.pulsesCreated;
    this.megaDischarges += circRes.megaDischarges;
    if (circRes.megaDischarges > 0) {
      foleyAudio.playMegaCapacitor();
      nativeBridge.haptic('medium');
    }

    // Shield-Pulse restoration + Tier 2 Full-Shield Shockwave
    if (circRes.shieldRestored > 0) {
      const wasFull = this.shield >= this.maxShield - 0.5;
      this.shield = Math.min(this.maxShield, this.shield + circRes.shieldRestored);
      if (wasFull && this.circuit.getSynergyTier('Shield-Pulse') >= 2 && Math.random() < 0.35) {
        this.triggerShieldPulseWave();
      }
    }

    // Fire every Weapon Pod & Escort Satellite triggered by arriving gold pulses!
    for (const ev of circRes.weaponFires) {
      this.executeWeaponFire(ev);
    }

    // =========================================================================
    // 2. AUTONOMOUS ESCORT MICRO-SATELLITES ORBIT & ENGAGE
    // =========================================================================
    const droneTier = this.circuit.getSynergyTier('Drone-Swarm');
    const satRateMult = (this.run.shipId === 'drone_hive' ? 1.3 : 1.0) * (droneTier >= 1 ? 1.25 : 1.0);
    const satDmgMult = droneTier === 3 ? 1.65 : 1.0;
    for (const sat of this.escorts) {
      sat.angle += dt * 1.65;
      sat.x = this.px + Math.cos(sat.angle) * sat.orbitRadius;
      sat.y = this.py + Math.sin(sat.angle) * (sat.orbitRadius * 0.72);
      sat.fireCd -= dt * satRateMult;
      if (sat.fireCd <= 0 && this.enemies.length > 0) {
        sat.fireCd = 0.72;
        const target = this.findNearestEnemy(sat.x, sat.y, 380);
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

    // =========================================================================
    // 3. WAVE SPAWNER & BOSS ENCOUNTER DIRECTOR
    // =========================================================================
    const isBossWave = this.run.wave % 5 === 0;
    if (isBossWave && !this.bossSpawned && this.waveElapsed >= 2.2) {
      this.spawnStationBoss();
    }

    const asc = getAscensionModifier(this.run.ascension);
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && (!isBossWave || !this.bossDefeatedInWave)) {
      const wavePressure = 1 + (this.run.wave - 1) * 0.14;
      const baseInterval = isBossWave ? 2.4 : Math.max(0.42, 1.32 / (wavePressure * asc.spawnRateMult));
      this.spawnTimer = baseInterval;
      this.spawnWaveUnit();
    }

    // =========================================================================
    // 4. UPDATE ENEMIES, PROJECTILES, BEAMS, PICKUPS & PARTICLES
    // =========================================================================
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateBeamsAndParticles(dt);

    // Check Wave Victory / Boss Defeat
    if (isBossWave && this.bossSpawned && this.bossDefeatedInWave && !this.enemies.some((e) => e.isBoss)) {
      this.finishWave(this.run.mode === 'orbit_campaign' && this.run.wave >= this.run.maxWaves ? 'victory' : 'wave_cleared');
      return;
    }
    if (!isBossWave && this.waveElapsed >= this.waveDuration) {
      // Sweep remaining minor debris cleanly and advance to Circuit Wiring Bay!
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

    // Synergy damage multipliers
    const rlkTier = this.circuit.getSynergyTier('Rail-Kinetic');
    const slrTier = this.circuit.getSynergyTier('Solar-Beam');
    const arcTier = this.circuit.getSynergyTier('Arc-Capacitor');
    const rlkMult = rlkTier === 3 ? 1.75 : rlkTier === 2 ? 1.4 : rlkTier === 1 ? 1.18 : 1.0;
    const slrMult = slrTier === 3 ? 1.85 : slrTier === 2 ? 1.48 : slrTier === 1 ? 1.22 : 1.0;

    // Slight wing offset based on chip x column on circuit grid
    const muzzleX = this.px + (ev.chip.x - 2) * 11;
    const muzzleY = this.py - 28;
    const target = this.findNearestEnemy(muzzleX, muzzleY, 560);
    const baseAngle = target ? Math.atan2(target.y - muzzleY, target.x - muzzleX) : -Math.PI * 0.5;

    if (def.weaponType === 'solar_mirror') {
      foleyAudio.playSolarBeam(ev.isMega);
      const dmg = finalDmg * slrMult;
      for (let i = 0; i < count; i++) {
        const spread = (i - (count - 1) * 0.5) * 0.14;
        this.fireSolarBeam(muzzleX, muzzleY, baseAngle + spread, dmg, ev.isMega, ev.isCryo, slrTier >= 2);
      }
      return;
    }

    if (def.weaponType === 'arc_emitter') {
      foleyAudio.playRailgun(ev.isMega);
      this.fireArcChain(muzzleX, muzzleY, finalDmg, ev.isMega, ev.isCryo, 2 + ricochet + (arcTier >= 2 ? 3 : 0));
      return;
    }

    if (def.weaponType === 'flak_cannon') {
      foleyAudio.playFlak();
      const dmg = finalDmg * rlkMult;
      for (let i = 0; i < count; i++) {
        const spread = (i - (count - 1) * 0.5) * 0.16 + (Math.random() - 0.5) * 0.05;
        const a = baseAngle + spread;
        this.spawnFriendlyProjectile(
          muzzleX,
          muzzleY,
          Math.cos(a) * 580,
          Math.sin(a) * 580,
          dmg,
          pierce,
          ricochet,
          ev.isMega,
          ev.isCryo,
          'flak'
        );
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
        this.spawnFriendlyProjectile(
          muzzleX,
          muzzleY,
          Math.cos(a) * 510,
          Math.sin(a) * 510,
          dmg,
          pierce + 1,
          ricochet,
          ev.isMega,
          ev.isCryo,
          'plasma'
        );
      }
      this.spawnVfx(muzzleX, muzzleY, 1, 2, ev.isMega ? 56 : 30, 0.16);
      return;
    }

    // Default: Hyper-Velocity Electromagnetic Railgun (plus Drone-Swarm synced shots)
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
  }

  private fireSolarBeam(
    sx: number,
    sy: number,
    angle: number,
    damage: number,
    isMega: boolean,
    isCryo: boolean,
    refract: boolean
  ) {
    const len = 620;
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

    // Line-circle hit check against enemies
    const dx = ex - sx;
    const dy = ey - sy;
    const lenSq = dx * dx + dy * dy;
    let firstHit: EnemyEntity | null = null;
    for (const e of this.enemies) {
      if (!e.active) continue;
      const t = Math.max(0, Math.min(1, ((e.x - sx) * dx + (e.y - sy) * dy) / lenSq));
      const cx = sx + t * dx;
      const cy = sy + t * dy;
      const dist = Math.hypot(e.x - cx, e.y - cy);
      if (dist <= e.radius + beamWidth * 0.8) {
        this.damageEnemy(e, damage, isCryo, isMega);
        if (!firstHit) firstHit = e;
      }
    }
    if (refract && firstHit) {
      const near = this.findNearestEnemy(firstHit.x, firstHit.y, 190, firstHit.id);
      if (near) {
        this.beams.push({
          x1: firstHit.x,
          y1: firstHit.y,
          x2: near.x,
          y2: near.y,
          color: '#F59E0B',
          width: 4.5,
          ttl: 0.16,
          maxTtl: 0.16,
        });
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
    const waveScale = (1 + (this.run.wave - 1) * 0.24) * asc.enemyHpMult;
    const spdScale = asc.enemySpeedMult;
    const roll = this.rng();

    let kind: EnemyEntity['kind'] = 'probe';
    let spriteKey = 'enemy_probe_scout';
    let radius = 20;
    let hp = 32 * waveScale;
    let speed = 78 * spdScale;
    let scrapValue = 4;

    if (roll < 0.26) {
      kind = 'asteroid';
      spriteKey = `asteroid_${1 + Math.floor(this.rng() * 3)}`;
      radius = 23 + this.rng() * 10;
      hp = 46 * waveScale;
      speed = (58 + this.rng() * 38) * spdScale;
      scrapValue = 5;
    } else if (roll < 0.34) {
      kind = 'debris';
      spriteKey = 'debris_panel';
      radius = 21;
      hp = 26 * waveScale;
      speed = 70 * spdScale;
      scrapValue = 4;
    } else if (roll < 0.62) {
      kind = 'probe';
      spriteKey = 'enemy_probe_scout';
      radius = 20;
      hp = 34 * waveScale;
      speed = 84 * spdScale;
      scrapValue = 5;
    } else if (roll < 0.80 && this.run.wave >= 2) {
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
    } else if (this.run.wave >= 4) {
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
      radius: 74,
      hp,
      maxHp: hp,
      shield: hp * 0.15,
      fireCd: 1.5,
      flash: 0,
      chillTimer: 0,
      phaseTimer: 0,
      isBoss: true,
      scrapValue: 55,
    });
    foleyAudio.playExplosion(false);
    this.emitHud();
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
        // Boss descends to orbital hover lane then sweeps side-to-side firing patterned radial volleys
        if (e.y < 148) {
          e.y += e.vy * dt;
        } else {
          e.x += e.vx * dt * chillFactor;
          if (e.x < 94 || e.x > this.width - 94) e.vx *= -1;
          e.y = 148 + Math.sin(e.phaseTimer * 1.1) * 18;
        }
        e.fireCd -= dt * chillFactor;
        if (e.fireCd <= 0) {
          e.fireCd = e.kind === 'boss_helios' ? 1.35 : 1.55;
          const spokes = e.kind === 'boss_helios' ? 10 : 8;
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
          // Targeted 3-bolt burst toward player
          const aim = Math.atan2(this.py - e.y, this.px - e.x);
          for (const dAng of [-0.18, 0, 0.18]) {
            this.projectiles.push({
              active: true,
              friendly: false,
              x: e.x,
              y: e.y + 42,
              vx: Math.cos(aim + dAng) * 210,
              vy: Math.sin(aim + dAng) * 210,
              radius: 6.5,
              damage: 16,
              pierce: 1,
              ricochet: 0,
              isMega: false,
              isCryo: false,
              style: 'enemy_mine',
              life: 0,
              maxLife: 4.5,
              hitIds: [],
            });
          }
        }
      } else {
        if (e.kind === 'drone') {
          // Gentle horizontal tracking toward player flight lane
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

        // Rogue probes & mortar barges fire telegraphed orbital shots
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

      // Collision with player vessel
      const distP = Math.hypot(e.x - this.px, e.y - this.py);
      if (distP < e.radius + 18) {
        this.applyPlayerDamage(e.isBoss ? 24 : 15);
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

    if (this.ticks.length < 28 && (isMega || finalDmg >= 20 || Math.random() < 0.45)) {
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
    if (e.kind === 'asteroid') {
      this.asteroidsShattered++;
    } else {
      this.enemiesDefeated++;
    }

    if (e.isBoss) {
      this.bossesDefeated++;
      this.bossDefeatedInWave = true;
      // 30ms crisp boss shatter hitstop + triumphant shake!
      this.hitstopTimer = 0.032;
      this.shakeTimer = 0.45;
      this.shakeMag = 11;
      foleyAudio.playExplosion(true);
      nativeBridge.haptic('heavy');
      this.spawnDebrisBurst(e.x, e.y, 34, '#EA580C', true);
      // Drop shower of Titanium Scrap & Solar Cells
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

  private applyPlayerDamage(amount: number) {
    if (this.invulnTimer > 0) return;
    this.invulnTimer = 0.65;
    this.playerFlash = 1.0;
    this.shakeTimer = 0.22;
    this.shakeMag = 6.5;
    foleyAudio.playHullHit();
    nativeBridge.haptic('medium');

    let rem = amount;
    if (this.shield > 0) {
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
        // Cryo Tier 3 shatters hostile projectiles on contact
        if (p.isCryo && cryoTier === 3) {
          for (const hp of this.projectiles) {
            if (!hp.friendly && hp.active && Math.hypot(hp.x - p.x, hp.y - p.y) < 18) {
              hp.active = false;
              this.spawnVfx(hp.x, hp.y, 3, 3, 24, 0.16);
            }
          }
        }
        for (const e of this.enemies) {
          if (!e.active || p.hitIds.includes(e.id)) continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius) {
            p.hitIds.push(e.id);
            this.damageEnemy(e, p.damage, p.isCryo, p.isMega);

            if (p.style === 'rail') {
              this.spawnVfx(p.x, p.y, 1, 1, p.isMega ? 58 : 30, 0.18);
            }

            if (p.ricochet > 0) {
              p.ricochet--;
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
            if (p.pierce <= 0) {
              p.active = false;
              break;
            }
          }
        }
      } else {
        // Hostile projectile hitting player core hitbox (forgiving arcade core radius = 13px)
        if (Math.hypot(p.x - this.px, p.y - this.py) <= 13 + p.radius) {
          p.active = false;
          this.applyPlayerDamage(p.damage);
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

  private updateBeamsAndParticles(dt: number) {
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
    this.onHudUpdate({
      hull: Math.round(this.hull),
      maxHull: Math.round(this.maxHull),
      shield: Math.round(this.shield),
      maxShield: Math.round(this.maxShield),
      heat: Math.round(this.circuit.heatLevel),
      overheated: this.circuit.overheated,
      scrap: this.run.scrap + this.scrapEarned,
      solarCells: this.run.solarCells + this.solarCellsEarned,
      waveTimeLeft: Math.max(0, Math.ceil(this.waveDuration - this.waveElapsed)),
      waveDuration: this.waveDuration,
      wave: this.run.wave,
      bossName: boss ? (boss.kind === 'boss_helios' ? 'HELIOS SOLAR ARRAY' : 'FOUNDRY CORE STATION') : null,
      bossHpRatio: boss ? Math.max(0, boss.hp / boss.maxHp) : 0,
      pulsesPerSec: Number(this.circuit.summary.estimatedPulsesPerSec.toFixed(1)),
      shieldRebootReady: !this.run.shieldRebootUsed,
    });
  }

  // ===========================================================================
  // DUAL-LAYER RENDERING: BACKDROP + WEBGL2 PBR SPRITES + OPTICAL VFX + MINI CIRCUIT
  // ===========================================================================

  private render() {
    const dark = this.theme === 'dark';
    const shakeX = this.shakeTimer > 0 && !this.reducedFlash ? (Math.random() - 0.5) * this.shakeMag : 0;
    const shakeY = this.shakeTimer > 0 && !this.reducedFlash ? (Math.random() - 0.5) * this.shakeMag : 0;

    // 1. Background Orbital Daylight / Eclipse Canvas
    const bg = this.bgCtx;
    const bgImg = dark ? pbrRenderer.bgDarkImg : pbrRenderer.bgLightImg;
    if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
      const scale = Math.max(this.width / bgImg.naturalWidth, this.height / bgImg.naturalHeight);
      const dw = bgImg.naturalWidth * scale;
      const dh = bgImg.naturalHeight * scale;
      const ox = (this.width - dw) * 0.5;
      // Gentle slow orbital drift
      const drift = Math.sin(this.simTime * 0.14) * 14;
      bg.drawImage(bgImg, ox, (this.height - dh) * 0.5 + drift, dw, dh);
    } else {
      const grad = bg.createLinearGradient(0, 0, 0, this.height);
      if (dark) {
        grad.addColorStop(0, '#0B1324');
        grad.addColorStop(1, '#16243D');
      } else {
        grad.addColorStop(0, '#2B62A8');
        grad.addColorStop(0.55, '#89BCE8');
        grad.addColorStop(1, '#E6F1FA');
      }
      bg.fillStyle = grad;
      bg.fillRect(0, 0, this.width, this.height);
    }

    // Soft high-altitude atmospheric cirrus streaks + directional floating drop shadows for 3D orbital depth!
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

    // 2. WebGL2 PBR Normal-Mapped 2.5D Sprite Layer
    const useGL = pbrRenderer.isWebGL;
    if (useGL) {
      pbrRenderer.beginFrame(this.glCanvas.width, this.glCanvas.height, dark);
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

    // Draw Pickups (with crisp metallic orbital glint!)
    for (const pk of this.pickups) {
      drawSpr(pk.kind === 'solar_cell' ? 'pickup_solar_cell' : 'pickup_titanium', pk.x, pk.y, 24, 24, pk.rot);
    }

    // Draw Enemies & Colossal Bosses
    for (const e of this.enemies) {
      const sz = e.radius * 2.45;
      const tint = e.chillTimer > 0 ? { tintR: 0.72, tintG: 0.94, tintB: 1.15 } : {};
      drawSpr(e.spriteKey, e.x, e.y, sz, sz, e.rot, {
        flash: e.flash,
        heatGlow: e.isBoss ? 0.25 + 0.15 * Math.sin(this.simTime * 5) : 0,
        ...tint,
      });
    }

    // Draw Autonomous Escort Micro-Satellites
    for (const sat of this.escorts) {
      drawSpr('pod_escort_sat', sat.x, sat.y, 32, 32, sat.angle + Math.PI * 0.5);
    }

    // Draw Swappable External Weapon Pods bolted to ship wings + Player Spacecraft Frame!
    const ship = SHIPS_BY_ID[this.run.shipId] || SHIPS_BY_ID.delta_interceptor;
    const cosB = Math.cos(this.bankAngle);
    const sinB = Math.sin(this.bankAngle);
    for (const pod of this.mountedPods) {
      const wx = this.px + pod.ox * cosB - pod.oy * sinB;
      const wy = this.py + pod.ox * sinB + pod.oy * cosB;
      drawSpr(pod.spriteKey, wx, wy, 28, 28, this.bankAngle);
    }
    const heatNorm = this.circuit.heatLevel / 100;
    const invulnAlpha = this.invulnTimer > 0 ? 0.65 + 0.35 * Math.sin(this.simTime * 28) : 1.0;
    drawSpr(ship.spriteKey, this.px, this.py, 74, 74, this.bankAngle, {
      flash: this.playerFlash,
      heatGlow: heatNorm > 0.6 ? (heatNorm - 0.6) * 1.4 : 0,
      alpha: invulnAlpha,
    });

    // 3. Top VFX & Projectile Layer (2D Canvas with Additive Blending)
    const fx = this.fxCtx;
    fx.clearRect(0, 0, this.width, this.height);
    fx.save();
    fx.translate(shakeX, shakeY);

    // Subtle Sapphire Thermal Shield Ring around player craft when shield > 0
    if (this.shield > 0) {
      const sRatio = this.shield / Math.max(1, this.maxShield);
      fx.strokeStyle = `rgba(37, 150, 255, ${0.22 + sRatio * 0.35})`;
      fx.lineWidth = 2.2;
      fx.beginPath();
      fx.arc(this.px, this.py, 41, 0, Math.PI * 2);
      fx.stroke();
    }

    // Enemy mini health bars for damaged elites/bosses
    for (const e of this.enemies) {
      if (e.isBoss || e.hp >= e.maxHp) continue;
      const bw = Math.max(26, e.radius * 1.4);
      const bx = e.x - bw * 0.5;
      const by = e.y - e.radius - 10;
      fx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      fx.fillRect(bx, by, bw, 4);
      fx.fillStyle = '#EA580C';
      fx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 4);
    }

    // Draw Solar Beams & Forked High-Voltage Arc-Capacitor Lightning Bolts!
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

    // Draw Projectiles (hyper-velocity railgun streaks, flak slugs, plasma bolts, hostile bolts)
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
          // Flak / tungsten dart
          fx.fillStyle = p.isMega ? '#FACC15' : '#0EA5E9';
          fx.beginPath();
          fx.moveTo(8, 0);
          fx.lineTo(-5, -3.5);
          fx.lineTo(-5, 3.5);
          fx.closePath();
          fx.fill();
        }
      } else {
        // High-contrast hostile aerospace bolt (crimson core + bright white center so always legible in Light & Dark!)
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

    // Draw Optical VFX Atlas Particles & Metallic Fragmentation Shards
    const vfxImg = pbrRenderer.vfxAtlas;
    for (const pt of this.particles) {
      const a = Math.max(0, pt.life / pt.maxLife);
      fx.save();
      fx.translate(pt.x, pt.y);
      fx.rotate(pt.rot);
      fx.globalAlpha = a;
      if (pt.vfxCol >= 0 && vfxImg && vfxImg.complete && vfxImg.naturalWidth > 0) {
        if (pt.additive) fx.globalCompositeOperation = 'lighter';
        const sx = pt.vfxCol * 128;
        const sy = pt.vfxRow * 128;
        const sz = pt.size * (1.2 - a * 0.3);
        fx.drawImage(vfxImg, sx, sy, 128, 128, -sz * 0.5, -sz * 0.5, sz, sz);
      } else {
        // Spinning tumbling satellite panel / metallic debris fragment
        fx.fillStyle = pt.color || '#CBD5E1';
        fx.fillRect(-pt.size * 0.6, -pt.size * 0.35, pt.size * 1.2, pt.size * 0.7);
      }
      fx.restore();
    }

    // Crisp floating telemetry damage numbers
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

    // 4. Live Mini Circuit Telemetry Strip (real-time electric-gold pulses racing during combat!)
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

    // Draw sockets & placed chips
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

    // Draw live electric-gold power pulses racing across the circuit!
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
