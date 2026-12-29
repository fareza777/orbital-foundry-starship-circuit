/**
 * Orbital Foundry: Starship Circuit — AAA v3 Internal Signal Routing Simulation Engine
 *
 * Upgraded Features:
 *  - Real Hardpoint & Reactor Bay Slot Bonuses:
 *      * CORE (reactor_bay) -> +25% Pulse Rate (+50% with Boss Relic BR-05)
 *      * POD (weapon_hardpoint) -> +35% Damage & +1 Pierce (+70% / +2 with Boss Relic BR-05)
 *  - Chip Fusion Scaling: Lv.1 = 1.0x | Lv.2 = 1.45x | Lv.3 = 1.95x
 *  - Thermal Overdrive Redline Sweet Spot (70%–95% heat -> +45% Power, or +65% zero-throttle with BR-04!)
 *  - Live Powered/Unpowered (`poweredUids`) detection + Real-Time Estimated DPS & Mega-Burst Telemetry!
 *  - Full support for all 6 Rule-Changing Boss Telemetry Relics + Active Surge/Cryo Vent trigger!
 */

import { ITEMS_BY_ID, SYNERGY_INFO } from '../data/itemsCatalog';
import { SHIPS_BY_ID } from '../data/shipsAndModes';
import type {
  CircuitPulse,
  Direction,
  GridSlotDef,
  ItemDef,
  PlacedChip,
  ShipFrameDef,
  SynergyTag,
  TechBonuses,
} from '../types';

export interface WeaponFireEvent {
  chip: PlacedChip;
  item: ItemDef;
  power: number;
  isMega: boolean;
  isCryo: boolean;
  isOverclock: boolean;
  isRicochet: boolean;
  inRedline: boolean;
  onHardpoint: boolean;
  extraPierce: number;
  extraRicochet: number;
  extraCrit: number;
  hops: number;
}

export interface CircuitStepResult {
  weaponFires: WeaponFireEvent[];
  shieldRestored: number;
  pulsesCreated: number;
  megaDischarges: number;
  heatLevel: number;        // 0..100 normalized ship thermal bar
  inRedline: boolean;       // 70..95 thermal overdrive sweet spot (+45% power!)
  overheated: boolean;
}

export interface CircuitSummary {
  synergyCounts: Record<SynergyTag, number>;
  activeSynergies: Array<{ tag: SynergyTag; count: number; tier: number; summary: string }>;
  totalMaxHullBonus: number;
  totalMaxShieldBonus: number;
  moveSpeedBonusPct: number;
  pickupRangeBonusPct: number;
  scrapBonusPct: number;
  escortSatellites: Array<{ item: ItemDef; count: number }>;
  estimatedPulsesPerSec: number;
  estimatedDps: number;
  netHeatPerSec: number;
  connectedWeaponCount: number;
  totalWeaponCount: number;
  poweredUids: Set<string>;
  nodeFluxMap: Map<string, number>;
}

const DIR_DX = [0, 1, 0, -1];
const DIR_DY = [-1, 0, 1, 0];

export function chipLevelMult(level?: number): number {
  const lv = level || 1;
  return lv >= 3 ? 1.95 : lv === 2 ? 1.45 : 1.0;
}

export function rotateDir(baseDir: Direction, rot: Direction): Direction {
  return ((baseDir + rot) & 3) as Direction;
}

export function getWorldOutPorts(item: ItemDef, rot: Direction): Direction[] {
  const base: Direction[] = item.outPorts && item.outPorts.length > 0 ? item.outPorts : [0];
  return base.map((d) => rotateDir(d, rot));
}

export class CircuitSimulator {
  private ship: ShipFrameDef;
  private slotMap = new Map<string, GridSlotDef>();
  private chips: PlacedChip[] = [];
  private relicIds: string[] = [];
  private bossRelicIds: string[] = [];
  private gridMap = new Map<string, PlacedChip>();
  private reactorTimers = new Map<string, number>();
  public pulses: CircuitPulse[] = [];
  private nextPulseId = 1;
  public heatLevel = 0; // 0..100
  public overheated = false;
  public inRedline = false;
  private overheatCooldown = 0;
  public recentFireFlash: Array<{ x: number; y: number; color: string; ttl: number; mega: boolean }> = [];
  public summary: CircuitSummary;
  private hangarReactorBonus = 0;
  private techHeatReduct = 0;
  private techWeaponDmgMult = 1.0;
  private techRedlineBonus = 0;
  private unlockedSlots = new Set<string>();

  constructor(
    shipId: string,
    chips: PlacedChip[],
    relicIds: string[],
    hangarReactorLevel = 0,
    bossRelicIds: string[] = [],
    unlockedSlots: string[] = [],
    tech?: Partial<TechBonuses>
  ) {
    this.ship = SHIPS_BY_ID[shipId] || SHIPS_BY_ID.delta_interceptor;
    for (const s of this.ship.layout) {
      this.slotMap.set(`${s.x},${s.y}`, s);
    }
    this.hangarReactorBonus = tech?.reactorRatePct !== undefined ? tech.reactorRatePct / 100 : hangarReactorLevel * 0.06;
    this.techHeatReduct = (tech?.heatReductionPct || 0) / 100;
    this.techWeaponDmgMult = 1 + (tech?.weaponDamagePct || 0) / 100;
    this.techRedlineBonus = (tech?.redlineBonusPct || 0) / 100;
    this.bossRelicIds = bossRelicIds;
    this.unlockedSlots = new Set(unlockedSlots || []);
    this.syncLoadout(chips, relicIds, bossRelicIds, unlockedSlots);
    this.summary = this.computeSummary();
  }

  hasBossRelic(id: string): boolean {
    return this.bossRelicIds.includes(id);
  }

  getSlotKind(x: number, y: number): GridSlotDef['kind'] {
    const raw = this.slotMap.get(`${x},${y}`)?.kind || 'open';
    if (raw === 'blocked' && this.unlockedSlots.has(`${x},${y}`)) return 'open';
    return raw;
  }

  syncLoadout(chips: PlacedChip[], relicIds: string[], bossRelicIds?: string[], unlockedSlots?: string[]) {
    this.chips = chips;
    this.relicIds = relicIds;
    if (bossRelicIds) this.bossRelicIds = bossRelicIds;
    if (unlockedSlots) this.unlockedSlots = new Set(unlockedSlots);
    this.gridMap.clear();
    for (const c of chips) {
      this.gridMap.set(`${c.x},${c.y}`, c);
    }
    const valid = new Set(chips.map((c) => c.uid));
    for (const k of Array.from(this.reactorTimers.keys())) {
      if (!valid.has(k)) this.reactorTimers.delete(k);
    }
    this.summary = this.computeSummary();
  }

  getShip(): ShipFrameDef {
    return this.ship;
  }

  getChipAt(x: number, y: number): PlacedChip | undefined {
    return this.gridMap.get(`${x},${y}`);
  }

  getSynergyTier(tag: SynergyTag): number {
    const c = this.summary.synergyCounts[tag] || 0;
    if (c >= 6) return 3;
    if (c >= 4) return 2;
    if (c >= 2) return 1;
    return 0;
  }

  /** Dual-Mode Tactical Switch (50% Quick Cryo-Dash): sheds 55% thermal load cleanly */
  triggerCryoDashVent() {
    this.heatLevel = Math.max(0, this.heatLevel - 55);
    this.overheated = false;
    this.inRedline = this.heatLevel >= 70;
  }

  /** Triggered by Active Tactical Switch (100% SURGE / CRYO VENT) during live combat! */
  triggerThermalVentAndSurge(): WeaponFireEvent[] {
    this.heatLevel = 0;
    this.overheated = false;
    this.inRedline = false;
    const events: WeaponFireEvent[] = [];
    for (const chip of this.chips) {
      const def = ITEMS_BY_ID[chip.itemId];
      if (!def) continue;
      if (def.logicType === 'capacitor_bank') {
        chip.storedCharge = 0;
      }
      if ((def.category === 'weapon' || def.category === 'satellite') && this.summary.poweredUids.has(chip.uid)) {
        const onHardpoint = this.getSlotKind(chip.x, chip.y) === 'weapon_hardpoint';
        const hpMult = onHardpoint ? (this.hasBossRelic('br_hardpoint_amp') ? 1.7 : 1.35) : 1.0;
        events.push({
          chip,
          item: def,
          power: 2.35 * chipLevelMult(chip.level) * hpMult,
          isMega: true,
          isCryo: true,
          isOverclock: true,
          isRicochet: true,
          inRedline: true,
          onHardpoint,
          extraPierce: onHardpoint ? 2 : 1,
          extraRicochet: 1,
          extraCrit: 0.35,
          hops: 2,
        });
      }
    }
    return events;
  }

  /** Inject a free bonus feedback pulse from Kinetic Feedback Boss Relic (BR-03) */
  injectFeedbackPulse() {
    for (const chip of this.chips) {
      const def = ITEMS_BY_ID[chip.itemId];
      if (def?.category !== 'reactor') continue;
      for (const dir of getWorldOutPorts(def, chip.rot)) {
        const tx = chip.x + DIR_DX[dir];
        const ty = chip.y + DIR_DY[dir];
        if (this.gridMap.has(`${tx},${ty}`) && this.pulses.length < 88) {
          this.enqueuePulse(this.pulses, chip.x, chip.y, tx, ty, 3.4, 1.25 * chipLevelMult(chip.level), 0, false, false, true, true, 1);
          return;
        }
      }
    }
  }

  computeSummary(): CircuitSummary {
    const synergyCounts: Record<SynergyTag, number> = {
      'Rail-Kinetic': 0,
      'Solar-Beam': 0,
      'Arc-Capacitor': 0,
      'Drone-Swarm': 0,
      'Cryo-Cool': 0,
      Overclock: 0,
      Ricochet: 0,
      'Shield-Pulse': 0,
    };

    let totalMaxHullBonus = 0;
    let totalMaxShieldBonus = 0;
    let moveSpeedBonusPct = 0;
    let pickupRangeBonusPct = 0;
    let scrapBonusPct = 0;
    let estimatedPulsesPerSec = 0;
    let netHeatPerSec = 0;
    const escortSatellites: Array<{ item: ItemDef; count: number }> = [];

    synergyCounts[this.ship.bonusTag] += 1;

    const allDefs: Array<{ def: ItemDef; lvMult: number }> = [];
    const hardpointAmp = this.hasBossRelic('br_hardpoint_amp');

    for (const c of this.chips) {
      const def = ITEMS_BY_ID[c.itemId];
      if (!def) continue;
      const lvMult = chipLevelMult(c.level);
      allDefs.push({ def, lvMult });
      if (def.category === 'reactor') {
        const onBay = this.getSlotKind(c.x, c.y) === 'reactor_bay';
        const bayMult = onBay ? (hardpointAmp ? 1.5 : 1.25) : 1.0;
        estimatedPulsesPerSec += (def.stats.pulseRate || 1.0) * lvMult * bayMult;
      }
      netHeatPerSec += def.stats.heatDelta || 0;
    }
    for (const rid of this.relicIds) {
      const def = ITEMS_BY_ID[rid];
      if (def) {
        allDefs.push({ def, lvMult: 1.0 });
        netHeatPerSec += (def.stats.heatDelta || 0) * 0.5;
      }
    }

    for (const { def, lvMult } of allDefs) {
      for (const tag of def.tags) {
        synergyCounts[tag] = (synergyCounts[tag] || 0) + 1;
      }
      totalMaxHullBonus += Math.round((def.stats.maxHull || 0) * lvMult);
      totalMaxShieldBonus += Math.round((def.stats.maxShield || 0) * lvMult);
      moveSpeedBonusPct += Math.round((def.stats.moveSpeed || 0) * lvMult);
      pickupRangeBonusPct += Math.round((def.stats.pickupRange || 0) * lvMult);
      scrapBonusPct += Math.round((def.stats.scrapBonus || 0) * lvMult);
      if (def.stats.droneCount && def.stats.droneCount > 0) {
        escortSatellites.push({ item: def, count: def.stats.droneCount });
      }
    }

    if (synergyCounts['Shield-Pulse'] >= 2) totalMaxShieldBonus += 25;
    if (synergyCounts['Shield-Pulse'] >= 6) totalMaxShieldBonus += 70;
    if (synergyCounts['Drone-Swarm'] >= 6 || this.hasBossRelic('br_escort_overdrive')) {
      const bonusSat = ITEMS_BY_ID.st_01;
      if (bonusSat) escortSatellites.push({ item: bonusSat, count: 1 });
    }

    const activeSynergies: CircuitSummary['activeSynergies'] = [];
    (Object.keys(SYNERGY_INFO) as SynergyTag[]).forEach((tag) => {
      const count = synergyCounts[tag];
      const info = SYNERGY_INFO[tag];
      let tier = 0;
      let summary = '';
      for (let i = 0; i < info.tiers.length; i++) {
        if (count >= info.tiers[i].count) {
          tier = i + 1;
          summary = info.tiers[i].summary;
        }
      }
      if (count > 0) {
        activeSynergies.push({ tag, count, tier, summary: summary || `Next bonus at ${info.tiers[0].count}` });
      }
    });
    activeSynergies.sort((a, b) => b.tier - a.tier || b.count - a.count);

    // Breadth-first signal power propagation + analytical Live DPS estimate
    const poweredUids = new Set<string>();
    const nodeFlux = new Map<string, number>(); // estimated effective power/sec arriving at each cell
    const queue: PlacedChip[] = [];

    for (const c of this.chips) {
      const def = ITEMS_BY_ID[c.itemId];
      if (def?.category === 'reactor') {
        poweredUids.add(c.uid);
        const onBay = this.getSlotKind(c.x, c.y) === 'reactor_bay';
        const bayMult = onBay ? (hardpointAmp ? 1.5 : 1.25) : 1.0;
        const lvMult = chipLevelMult(c.level);
        const flux = (def.stats.pulseRate || 1.0) * (def.stats.pulsePower || 1.0) * lvMult * bayMult;
        nodeFlux.set(c.uid, flux);
        queue.push(c);
      }
    }

    const visitedEdges = new Set<string>();
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const def = ITEMS_BY_ID[cur.itemId];
      if (!def) continue;
      const curFlux = nodeFlux.get(cur.uid) || 1.0;
      const lvMult = chipLevelMult(cur.level);
      let outFlux = curFlux;
      if (def.category === 'logic') {
        if (def.logicType === 'capacitor_bank') {
          const needed = this.hasBossRelic('br_rapid_cap') ? 2 : (def.stats.chargeNeeded || 3);
          const mega = (def.stats.megaMultiplier || 3.4) * lvMult * (this.hasBossRelic('br_rapid_cap') ? 1.3 : 1.0);
          outFlux = (curFlux / needed) * mega;
        } else {
          const baseP = def.stats.pulsePower || 1.05;
          const effP =
            this.hasBossRelic('br_lossless_split') && (def.logicType === 'splitter_2' || def.logicType === 'splitter_3')
              ? Math.max(1.0, baseP)
              : baseP;
          outFlux = curFlux * effP * (1 + (lvMult - 1) * 0.5);
        }
      } else if (def.category === 'weapon' || def.category === 'satellite') {
        outFlux = curFlux * 0.55;
      }

      for (const dir of getWorldOutPorts(def, cur.rot)) {
        const nx = cur.x + DIR_DX[dir];
        const ny = cur.y + DIR_DY[dir];
        const next = this.gridMap.get(`${nx},${ny}`);
        const edgeKey = `${cur.uid}->${next?.uid || ''}`;
        if (next && !visitedEdges.has(edgeKey)) {
          visitedEdges.add(edgeKey);
          nodeFlux.set(next.uid, (nodeFlux.get(next.uid) || 0) + outFlux);
          if (!poweredUids.has(next.uid)) {
            poweredUids.add(next.uid);
            queue.push(next);
          }
        }
      }
    }

    let connectedWeaponCount = 0;
    let totalWeaponCount = 0;
    let estimatedDps = 0;

    for (const c of this.chips) {
      const def = ITEMS_BY_ID[c.itemId];
      if (!def) continue;
      if (def.category === 'weapon' || def.category === 'satellite') {
        totalWeaponCount++;
        if (poweredUids.has(c.uid)) {
          connectedWeaponCount++;
          const onHp = this.getSlotKind(c.x, c.y) === 'weapon_hardpoint';
          const hpMult = onHp ? (hardpointAmp ? 1.7 : 1.35) : 1.0;
          const flux = nodeFlux.get(c.uid) || 1.0;
          const proj = def.stats.projectileCount || 1;
          estimatedDps +=
            (def.stats.damage || 16) *
            proj *
            chipLevelMult(c.level) *
            hpMult *
            flux *
            (1 + this.hangarReactorBonus) *
            this.techWeaponDmgMult;
        }
      }
    }
    // Add passive escort satellite DPS
    for (const sat of escortSatellites) {
      estimatedDps += (sat.item.stats.damage || 14) * sat.count * 1.4 * this.techWeaponDmgMult;
    }

    return {
      synergyCounts,
      activeSynergies,
      totalMaxHullBonus,
      totalMaxShieldBonus,
      moveSpeedBonusPct,
      pickupRangeBonusPct,
      scrapBonusPct,
      escortSatellites,
      estimatedPulsesPerSec,
      estimatedDps: Math.round(estimatedDps),
      netHeatPerSec,
      connectedWeaponCount,
      totalWeaponCount,
      poweredUids,
      nodeFluxMap: nodeFlux,
    };
  }

  /** Step live circuit pulse flow by dt seconds (externalClockMult supports EMP Jammer 0.75x & Overclock Beacon 2.0x!) */
  step(dt: number, nowSec: number, previewMode = false, externalClockMult = 1.0): CircuitStepResult {
    const weaponFires: WeaponFireEvent[] = [];
    let shieldRestored = 0;
    let pulsesCreated = 0;
    let megaDischarges = 0;

    let relicRateBonus = this.hangarReactorBonus;
    let relicPowerMult = 1.0;
    let relicMegaBonus = 0;
    let relicExtraPierce = 0;
    let relicExtraRicochet = 0;
    let relicExtraCrit = 0;
    let relicLoopBonus = 0;
    let relicHeatDelta = 0;

    for (const rid of this.relicIds) {
      const r = ITEMS_BY_ID[rid];
      if (!r) continue;
      relicRateBonus += r.stats.pulseRate || 0;
      if (r.stats.pulsePower && r.stats.pulsePower > 1) relicPowerMult *= r.stats.pulsePower;
      relicMegaBonus += r.stats.megaMultiplier || 0;
      relicExtraPierce += r.stats.pierce || 0;
      relicExtraRicochet += r.stats.ricochet || 0;
      relicExtraCrit += r.stats.critChance || 0;
      relicLoopBonus += r.stats.loopChance || 0;
      relicHeatDelta += r.stats.heatDelta || 0;
    }

    const ovcTier = this.getSynergyTier('Overclock');
    const cryoTier = this.getSynergyTier('Cryo-Cool');
    const arcTier = this.getSynergyTier('Arc-Capacitor');
    const ricoTier = this.getSynergyTier('Ricochet');
    const shdTier = this.getSynergyTier('Shield-Pulse');
    const zeroThrottle = this.hasBossRelic('br_redline_master') || cryoTier === 3;
    const hardpointAmp = this.hasBossRelic('br_hardpoint_amp');

    const rateMult =
      (1 + relicRateBonus + (ovcTier === 3 ? 0.6 : ovcTier === 2 ? 0.35 : ovcTier === 1 ? 0.16 : 0)) *
      Math.max(0.45, externalClockMult);
    const busSpeed = 2.75 * (1 + (ovcTier >= 1 ? 0.22 : 0)) * Math.max(0.65, Math.min(1.65, externalClockMult));

    // Passive thermal cooling
    const cryoCoolBonus = cryoTier === 3 ? 28 : cryoTier === 2 ? 18 : cryoTier === 1 ? 12 : 7.5;
    this.heatLevel = Math.max(0, this.heatLevel - (cryoCoolBonus + Math.max(0, -relicHeatDelta * 0.4)) * dt);

    // Thermal Overdrive Redline Sweet Spot (70%..95% heat grants +45% Power; BR-04 boosts to +65%!)
    this.inRedline = this.heatLevel >= 70 && (!this.overheated || zeroThrottle);

    if (this.overheated) {
      this.overheatCooldown -= dt;
      if (zeroThrottle || this.overheatCooldown <= 0 || this.heatLevel < 38) {
        this.overheated = false;
      }
    }

    const thermalRateFactor = this.overheated && !zeroThrottle ? 0.55 : 1.0;
    const redlineMult = this.inRedline
      ? (this.hasBossRelic('br_redline_master') ? 1.65 : 1.45) + this.techRedlineBonus
      : 1.0;

    // 1. Reactor Cores emit pulses (with +25% / +50% CORE Reactor Bay bonus & Chip Fusion level scaling!)
    for (const chip of this.chips) {
      const def = ITEMS_BY_ID[chip.itemId];
      if (!def || def.category !== 'reactor') continue;
      const onBay = this.getSlotKind(chip.x, chip.y) === 'reactor_bay';
      const bayMult = onBay ? (hardpointAmp ? 1.5 : 1.25) : 1.0;
      const lvMult = chipLevelMult(chip.level);
      const interval = 1 / Math.max(0.25, (def.stats.pulseRate || 1.0) * lvMult * bayMult * rateMult * thermalRateFactor);
      const t = (this.reactorTimers.get(chip.uid) || interval * 0.5) + dt;
      if (t >= interval) {
        this.reactorTimers.set(chip.uid, t - interval);
        chip.lastPulseAt = nowSec;
        chip.pulseCount++;
        const ports = getWorldOutPorts(def, chip.rot);
        for (const dir of ports) {
          const tx = chip.x + DIR_DX[dir];
          const ty = chip.y + DIR_DY[dir];
          if (this.gridMap.has(`${tx},${ty}`)) {
            this.enqueuePulse(
              this.pulses,
              chip.x,
              chip.y,
              tx,
              ty,
              busSpeed,
              (def.stats.pulsePower || 1.0) * relicPowerMult * (1 + (lvMult - 1) * 0.45),
              def.stats.heatDelta || 0,
              false,
              def.tags.includes('Cryo-Cool'),
              def.tags.includes('Overclock'),
              def.tags.includes('Ricochet'),
              1
            );
            pulsesCreated++;
          }
        }
        if (def.stats.shieldRestore) {
          shieldRestored += def.stats.shieldRestore * lvMult * (shdTier >= 1 ? 1.3 : 1.0);
        }
      } else {
        this.reactorTimers.set(chip.uid, t);
      }
    }

    // 2. Advance pulses along conductive gold traces & resolve node arrivals
    const nextPulses: CircuitPulse[] = [];
    const maxPulses = previewMode ? 48 : 88;

    for (const p of this.pulses) {
      p.progress += p.speed * dt;
      if (p.progress < 1.0) {
        nextPulses.push(p);
        continue;
      }
      const node = this.gridMap.get(`${p.toX},${p.toY}`);
      if (!node) continue;
      const def = ITEMS_BY_ID[node.itemId];
      if (!def) continue;

      node.lastPulseAt = nowSec;
      node.pulseCount++;
      const lvMult = chipLevelMult(node.level);

      const heatFactor = (cryoTier === 3 ? 0 : cryoTier >= 1 ? 0.7 : 1.0) * (1 - this.techHeatReduct);
      const nodeHeat = def.stats.heatDelta || 0;
      if (nodeHeat > 0) {
        this.heatLevel = Math.min(100, this.heatLevel + nodeHeat * 0.65 * heatFactor);
      } else if (nodeHeat < 0) {
        this.heatLevel = Math.max(0, this.heatLevel + nodeHeat * 0.9 * lvMult);
      }
      if (this.heatLevel >= 99 && !zeroThrottle) {
        this.overheated = true;
        this.overheatCooldown = 2.0;
      }

      if (def.stats.shieldRestore) {
        shieldRestored += def.stats.shieldRestore * lvMult * (p.isMega ? 2.2 : 1.0) * (shdTier >= 1 ? 1.3 : 1.0);
      }

      let power = p.power;
      if (this.ship.id === 'ring_carrier' && p.hops >= 3) {
        power *= 1.15;
        shieldRestored += 2;
      }

      let isMega = p.isMega;
      let isCryo = p.isCryo || def.tags.includes('Cryo-Cool');
      let isOverclock = p.isOverclock || def.logicType === 'overclock_amp';
      let isRicochet = p.isRicochet || def.logicType === 'ricochet_bus';

      // Weapon Pod / Escort Satellite Trigger
      if (def.category === 'weapon' || def.category === 'satellite') {
        const onHardpoint = this.getSlotKind(node.x, node.y) === 'weapon_hardpoint';
        const hpDmgMult = onHardpoint ? (hardpointAmp ? 1.7 : 1.35) : 1.0;
        const hpPierce = onHardpoint ? (hardpointAmp ? 2 : 1) : 0;

        let shipBonus = 1.0;
        let extraPierce = relicExtraPierce + hpPierce;
        if (this.ship.id === 'delta_interceptor' && p.hops <= 3) shipBonus *= 1.12;
        if (this.ship.id === 'rail_barge' && node.y === 0) {
          shipBonus *= 1.2;
          extraPierce += 2;
        }
        if (this.ship.id === 'solar_skimmer' && def.tags.includes('Solar-Beam')) {
          shipBonus *= 1.25;
        }

        const extraRicochet =
          relicExtraRicochet +
          (ricoTier === 3 ? 4 : ricoTier === 2 ? 2 : ricoTier === 1 ? 1 : 0) +
          (isRicochet ? 1 : 0);
        const extraCrit = relicExtraCrit + (ovcTier >= 2 ? 0.2 : 0) + (isOverclock ? 0.1 : 0);

        weaponFires.push({
          chip: node,
          item: def,
          power: power * lvMult * hpDmgMult * shipBonus * redlineMult * this.techWeaponDmgMult,
          isMega,
          isCryo,
          isOverclock,
          isRicochet,
          inRedline: this.inRedline,
          onHardpoint,
          extraPierce,
          extraRicochet,
          extraCrit,
          hops: p.hops,
        });

        this.recentFireFlash.push({
          x: node.x,
          y: node.y,
          color: isMega ? '#F59E0B' : this.inRedline ? '#FF6B26' : isCryo ? '#22D3EE' : '#FACC15',
          ttl: isMega ? 0.42 : 0.24,
          mega: isMega,
        });

        if (p.hops < 6 && nextPulses.length < maxPulses) {
          for (const dir of getWorldOutPorts(def, node.rot)) {
            const nx = node.x + DIR_DX[dir];
            const ny = node.y + DIR_DY[dir];
            if ((nx !== p.fromX || ny !== p.fromY) && this.gridMap.has(`${nx},${ny}`)) {
              this.enqueuePulse(nextPulses, node.x, node.y, nx, ny, busSpeed, power * 0.62, 0, false, isCryo, isOverclock, isRicochet, p.hops + 1);
            }
          }
        }
        continue;
      }

      // Capacitor Bank: accumulates N pulses -> Mega-Discharge!
      if (def.logicType === 'capacitor_bank') {
        const needed = this.hasBossRelic('br_rapid_cap')
          ? 2
          : Math.max(2, (def.stats.chargeNeeded || 3) - (arcTier === 3 ? 1 : 0));
        node.storedCharge = (node.storedCharge || 0) + 1;
        if (node.storedCharge < needed) {
          this.recentFireFlash.push({ x: node.x, y: node.y, color: '#FACC15', ttl: 0.2, mega: false });
          continue;
        }
        node.storedCharge = 0;
        const arcMult = (arcTier === 3 ? 1.9 : arcTier >= 1 ? 1.35 : 1.0) * (this.hasBossRelic('br_rapid_cap') ? 1.3 : 1.0);
        const twinShipMult = this.ship.id === 'twin_reactor' ? 1.25 : 1.0;
        power = power * ((def.stats.megaMultiplier || 3.4) * lvMult + relicMegaBonus) * arcMult * twinShipMult;
        isMega = true;
        megaDischarges++;
        this.recentFireFlash.push({ x: node.x, y: node.y, color: '#F59E0B', ttl: 0.45, mega: true });
      } else {
        const rawP = def.stats.pulsePower || 1.05;
        const isSplitter = def.logicType === 'splitter_2' || def.logicType === 'splitter_3';
        const effectiveP = isSplitter && this.hasBossRelic('br_lossless_split') ? Math.max(1.0, rawP) : rawP;
        power *= effectiveP * (1 + (lvMult - 1) * 0.45);
      }

      if (p.hops >= 8 || nextPulses.length >= maxPulses) continue;

      const outDirs = getWorldOutPorts(def, node.rot);
      for (const dir of outDirs) {
        const nx = node.x + DIR_DX[dir];
        const ny = node.y + DIR_DY[dir];
        if (nx === p.fromX && ny === p.fromY && outDirs.length > 1) continue;
        if (this.gridMap.has(`${nx},${ny}`)) {
          this.enqueuePulse(nextPulses, node.x, node.y, nx, ny, busSpeed * (isMega ? 1.25 : 1.0), power, 0, isMega, isCryo, isOverclock, isRicochet, p.hops + 1);
          pulsesCreated++;

          const echoChance = (def.stats.loopChance || 0) * lvMult + relicLoopBonus;
          if (echoChance > 0 && p.hops < 6 && Math.random() < echoChance && nextPulses.length < maxPulses) {
            this.enqueuePulse(nextPulses, node.x, node.y, nx, ny, busSpeed * 0.72, power * 0.72, 0, false, isCryo, isOverclock, isRicochet, p.hops + 2);
            pulsesCreated++;
          }
        }
      }
    }

    this.pulses = nextPulses;
    for (let i = this.recentFireFlash.length - 1; i >= 0; i--) {
      this.recentFireFlash[i].ttl -= dt;
      if (this.recentFireFlash[i].ttl <= 0) this.recentFireFlash.splice(i, 1);
    }

    return {
      weaponFires,
      shieldRestored,
      pulsesCreated,
      megaDischarges,
      heatLevel: this.heatLevel,
      inRedline: this.inRedline,
      overheated: this.overheated,
    };
  }

  private enqueuePulse(
    target: CircuitPulse[],
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    speed: number,
    power: number,
    heat: number,
    isMega: boolean,
    isCryo: boolean,
    isOverclock: boolean,
    isRicochet: boolean,
    hops: number
  ) {
    const color = isMega
      ? '#F59E0B'
      : isCryo
        ? '#22D3EE'
        : isOverclock
          ? '#EA580C'
          : isRicochet
            ? '#6366F1'
            : '#FACC15';
    target.push({
      id: this.nextPulseId++,
      fromX,
      fromY,
      toX,
      toY,
      progress: 0,
      speed,
      power,
      heat,
      isMega,
      isCryo,
      isOverclock,
      isRicochet,
      hops,
      color,
    });
  }
}
