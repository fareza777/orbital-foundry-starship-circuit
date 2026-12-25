/**
 * Orbital Foundry: Starship Circuit — Real-Time Internal Signal Routing Simulation Engine
 *
 * Drives BOTH:
 *   1. Live Combat Action: Reactor Cores emit timed pulses along conductive gold traces;
 *      Splitters fork signals; Capacitor Banks accumulate 3-4 pulses before firing 1
 *      catastrophic Mega-Discharge; Overclock Amplifiers surge power & heat; Cryo Heat-Sinks
 *      cool the grid & chill pulses; Loopback Relays echo pulses; Frequency Shifters & Shield
 *      Capacitors recharge thermal shields; mounted Weapon Pods & Escort Satellites fire on
 *      exact engineered rhythms!
 *   2. Interactive Avionics Bay Preview: Runs the exact same simulation live while wiring so
 *      players SEE golden power pulses racing through their engineered circuit in real time!
 */

import { ITEMS_BY_ID, SYNERGY_INFO } from '../data/itemsCatalog';
import { SHIPS_BY_ID } from '../data/shipsAndModes';
import type {
  CircuitPulse,
  Direction,
  ItemDef,
  PlacedChip,
  ShipFrameDef,
  SynergyTag,
} from '../types';

export interface WeaponFireEvent {
  chip: PlacedChip;
  item: ItemDef;
  power: number;
  isMega: boolean;
  isCryo: boolean;
  isOverclock: boolean;
  isRicochet: boolean;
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
  netHeatPerSec: number;
  connectedWeaponCount: number;
  totalWeaponCount: number;
}

const DIR_DX = [0, 1, 0, -1];
const DIR_DY = [-1, 0, 1, 0];

export function rotateDir(baseDir: Direction, rot: Direction): Direction {
  return ((baseDir + rot) & 3) as Direction;
}

export function getWorldOutPorts(item: ItemDef, rot: Direction): Direction[] {
  const base: Direction[] = item.outPorts && item.outPorts.length > 0 ? item.outPorts : [0];
  return base.map((d) => rotateDir(d, rot));
}

export class CircuitSimulator {
  private ship: ShipFrameDef;
  private chips: PlacedChip[] = [];
  private relicIds: string[] = [];
  private gridMap = new Map<string, PlacedChip>();
  private reactorTimers = new Map<string, number>();
  public pulses: CircuitPulse[] = [];
  private nextPulseId = 1;
  public heatLevel = 0; // 0..100
  public overheated = false;
  private overheatCooldown = 0;
  public recentFireFlash: Array<{ x: number; y: number; color: string; ttl: number; mega: boolean }> = [];
  public summary: CircuitSummary;
  private hangarReactorBonus = 0;

  constructor(shipId: string, chips: PlacedChip[], relicIds: string[], hangarReactorLevel = 0) {
    this.ship = SHIPS_BY_ID[shipId] || SHIPS_BY_ID.delta_interceptor;
    this.hangarReactorBonus = hangarReactorLevel * 0.06;
    this.syncLoadout(chips, relicIds);
    this.summary = this.computeSummary();
  }

  syncLoadout(chips: PlacedChip[], relicIds: string[]) {
    this.chips = chips;
    this.relicIds = relicIds;
    this.gridMap.clear();
    for (const c of chips) {
      this.gridMap.set(`${c.x},${c.y}`, c);
    }
    // Keep timers for existing reactors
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

    // Count unique tags across placed chips + equipped relics + ship affinity bonus
    synergyCounts[this.ship.bonusTag] += 1;

    const allDefs: ItemDef[] = [];
    for (const c of this.chips) {
      const def = ITEMS_BY_ID[c.itemId];
      if (!def) continue;
      allDefs.push(def);
      if (def.category === 'reactor') {
        estimatedPulsesPerSec += def.stats.pulseRate || 1.0;
      }
      netHeatPerSec += def.stats.heatDelta || 0;
    }
    for (const rid of this.relicIds) {
      const def = ITEMS_BY_ID[rid];
      if (def) {
        allDefs.push(def);
        netHeatPerSec += (def.stats.heatDelta || 0) * 0.5;
      }
    }

    for (const def of allDefs) {
      for (const tag of def.tags) {
        synergyCounts[tag] = (synergyCounts[tag] || 0) + 1;
      }
      totalMaxHullBonus += def.stats.maxHull || 0;
      totalMaxShieldBonus += def.stats.maxShield || 0;
      moveSpeedBonusPct += def.stats.moveSpeed || 0;
      pickupRangeBonusPct += def.stats.pickupRange || 0;
      scrapBonusPct += def.stats.scrapBonus || 0;
      if (def.stats.droneCount && def.stats.droneCount > 0) {
        escortSatellites.push({ item: def, count: def.stats.droneCount });
      }
    }

    // Apply Synergy tier bonuses to summary stats
    if (synergyCounts['Shield-Pulse'] >= 2) totalMaxShieldBonus += 25;
    if (synergyCounts['Shield-Pulse'] >= 6) totalMaxShieldBonus += 70;
    if (synergyCounts['Drone-Swarm'] >= 6) {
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

    // Breadth-first reachability check from reactors to weapon pods
    const reachable = new Set<string>();
    const queue: PlacedChip[] = [];
    for (const c of this.chips) {
      const def = ITEMS_BY_ID[c.itemId];
      if (def?.category === 'reactor') {
        reachable.add(c.uid);
        queue.push(c);
      }
    }
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const def = ITEMS_BY_ID[cur.itemId];
      if (!def) continue;
      for (const dir of getWorldOutPorts(def, cur.rot)) {
        const nx = cur.x + DIR_DX[dir];
        const ny = cur.y + DIR_DY[dir];
        const next = this.gridMap.get(`${nx},${ny}`);
        if (next && !reachable.has(next.uid)) {
          reachable.add(next.uid);
          queue.push(next);
        }
      }
    }

    let connectedWeaponCount = 0;
    let totalWeaponCount = 0;
    for (const c of this.chips) {
      const def = ITEMS_BY_ID[c.itemId];
      if (def && (def.category === 'weapon' || def.category === 'satellite')) {
        totalWeaponCount++;
        if (reachable.has(c.uid)) connectedWeaponCount++;
      }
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
      netHeatPerSec,
      connectedWeaponCount,
      totalWeaponCount,
    };
  }

  /** Step live circuit pulse flow by dt seconds */
  step(dt: number, nowSec: number, previewMode = false): CircuitStepResult {
    const weaponFires: WeaponFireEvent[] = [];
    let shieldRestored = 0;
    let pulsesCreated = 0;
    let megaDischarges = 0;

    // Aggregate relic global modifiers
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

    // Synergy modifiers
    const ovcTier = this.getSynergyTier('Overclock');
    const cryoTier = this.getSynergyTier('Cryo-Cool');
    const arcTier = this.getSynergyTier('Arc-Capacitor');
    const ricoTier = this.getSynergyTier('Ricochet');
    const shdTier = this.getSynergyTier('Shield-Pulse');

    const rateMult = 1 + relicRateBonus + (ovcTier === 3 ? 0.60 : ovcTier === 2 ? 0.35 : ovcTier === 1 ? 0.16 : 0);
    const busSpeed = 2.65 * (1 + (ovcTier >= 1 ? 0.22 : 0));

    // Passive thermal radiation cooling
    const cryoCoolBonus = cryoTier === 3 ? 28 : cryoTier === 2 ? 18 : cryoTier === 1 ? 12 : 7;
    this.heatLevel = Math.max(0, this.heatLevel - (cryoCoolBonus + Math.max(0, -relicHeatDelta * 0.4)) * dt);
    if (this.overheated) {
      this.overheatCooldown -= dt;
      if (this.overheatCooldown <= 0 || this.heatLevel < 35) {
        this.overheated = false;
      }
    }

    const thermalRateFactor = this.overheated && cryoTier < 3 ? 0.55 : 1.0;

    // 1. Reactor Cores emit fresh pulses along their rotated output ports
    for (const chip of this.chips) {
      const def = ITEMS_BY_ID[chip.itemId];
      if (!def || def.category !== 'reactor') continue;
      const interval = 1 / Math.max(0.25, (def.stats.pulseRate || 1.0) * rateMult * thermalRateFactor);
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
            const isCryo = def.tags.includes('Cryo-Cool');
            const isOvc = def.tags.includes('Overclock');
            this.spawnPulse(
              chip.x,
              chip.y,
              tx,
              ty,
              busSpeed,
              (def.stats.pulsePower || 1.0) * relicPowerMult,
              def.stats.heatDelta || 0,
              false,
              isCryo,
              isOvc,
              def.tags.includes('Ricochet'),
              1
            );
            pulsesCreated++;
          }
        }
        if (def.stats.shieldRestore) {
          shieldRestored += def.stats.shieldRestore * (shdTier >= 1 ? 1.3 : 1.0);
        }
      } else {
        this.reactorTimers.set(chip.uid, t);
      }
    }

    // 2. Advance active pulses along gold bus traces & resolve node arrivals
    const nextPulses: CircuitPulse[] = [];
    const maxPulses = previewMode ? 48 : 84;

    for (const p of this.pulses) {
      p.progress += p.speed * dt;
      if (p.progress < 1.0) {
        nextPulses.push(p);
        continue;
      }
      // Arrived at target cell (toX, toY)
      const node = this.gridMap.get(`${p.toX},${p.toY}`);
      if (!node) continue;
      const def = ITEMS_BY_ID[node.itemId];
      if (!def) continue;

      node.lastPulseAt = nowSec;
      node.pulseCount++;

      // Apply heat contribution (mitigated by Cryo synergy)
      const heatFactor = cryoTier === 3 ? 0 : cryoTier >= 1 ? 0.7 : 1.0;
      const nodeHeat = def.stats.heatDelta || 0;
      if (nodeHeat > 0) {
        this.heatLevel = Math.min(100, this.heatLevel + nodeHeat * 0.65 * heatFactor);
      } else if (nodeHeat < 0) {
        this.heatLevel = Math.max(0, this.heatLevel + nodeHeat * 0.9);
      }
      if (this.heatLevel >= 98 && cryoTier < 3) {
        this.overheated = true;
        this.overheatCooldown = 2.2;
      }

      // Apply Shield-Pulse restoration
      if (def.stats.shieldRestore) {
        shieldRestored += def.stats.shieldRestore * (p.isMega ? 2.2 : 1.0) * (shdTier >= 1 ? 1.3 : 1.0);
      }

      // Ring-Bus Carrier passive: 3+ hops grants shield & +15% power
      let power = p.power;
      if (this.ship.id === 'ring_carrier' && p.hops >= 3) {
        power *= 1.15;
        shieldRestored += 2;
      }

      let isMega = p.isMega;
      let isCryo = p.isCryo || def.tags.includes('Cryo-Cool');
      let isOverclock = p.isOverclock || def.logicType === 'overclock_amp';
      let isRicochet = p.isRicochet || def.logicType === 'ricochet_bus';

      // Node Category Handling
      if (def.category === 'weapon' || def.category === 'satellite') {
        // Trigger Weapon Pod / Escort Satellite Volley!
        let shipBonus = 1.0;
        let extraPierce = relicExtraPierce;
        if (this.ship.id === 'delta_interceptor' && p.hops <= 3) shipBonus *= 1.12;
        if (this.ship.id === 'rail_barge' && node.y === 0) {
          shipBonus *= 1.20;
          extraPierce += 2;
        }
        if (this.ship.id === 'solar_skimmer' && def.tags.includes('Solar-Beam')) {
          shipBonus *= 1.25;
        }

        const extraRicochet =
          relicExtraRicochet + (ricoTier === 3 ? 4 : ricoTier === 2 ? 2 : ricoTier === 1 ? 1 : 0) + (isRicochet ? 1 : 0);
        const extraCrit = relicExtraCrit + (ovcTier >= 2 ? 0.2 : 0) + (isOverclock ? 0.1 : 0);

        weaponFires.push({
          chip: node,
          item: def,
          power: power * shipBonus,
          isMega,
          isCryo,
          isOverclock,
          isRicochet,
          extraPierce,
          extraRicochet,
          extraCrit,
          hops: p.hops,
        });

        this.recentFireFlash.push({
          x: node.x,
          y: node.y,
          color: isMega ? '#F59E0B' : isCryo ? '#06B6D4' : '#EA580C',
          ttl: isMega ? 0.42 : 0.24,
          mega: isMega,
        });

        // Allow attenuated pass-through if another node sits directly ahead (capped at 7 hops)
        if (p.hops < 6 && nextPulses.length < maxPulses) {
          const outDirs = getWorldOutPorts(def, node.rot);
          for (const dir of outDirs) {
            const nx = node.x + DIR_DX[dir];
            const ny = node.y + DIR_DY[dir];
            if ((nx !== p.fromX || ny !== p.fromY) && this.gridMap.has(`${nx},${ny}`)) {
              this.enqueuePulse(
                nextPulses,
                node.x,
                node.y,
                nx,
                ny,
                busSpeed,
                power * 0.62,
                0,
                false,
                isCryo,
                isOverclock,
                isRicochet,
                p.hops + 1
              );
            }
          }
        }
        continue;
      }

      // Capacitor Bank: accumulates N pulses, then emits 1 colossal Mega-Discharge!
      if (def.logicType === 'capacitor_bank') {
        const needed = Math.max(2, (def.stats.chargeNeeded || 3) - (arcTier === 3 ? 1 : 0));
        node.storedCharge = (node.storedCharge || 0) + 1;
        if (node.storedCharge < needed) {
          this.recentFireFlash.push({ x: node.x, y: node.y, color: '#FACC15', ttl: 0.2, mega: false });
          continue; // Stored! Wait for full charge
        }
        node.storedCharge = 0;
        const arcMult = arcTier === 3 ? 1.9 : arcTier >= 1 ? 1.35 : 1.0;
        const twinShipMult = this.ship.id === 'twin_reactor' ? 1.25 : 1.0;
        power = power * ((def.stats.megaMultiplier || 3.4) + relicMegaBonus) * arcMult * twinShipMult;
        isMega = true;
        megaDischarges++;
        this.recentFireFlash.push({ x: node.x, y: node.y, color: '#F59E0B', ttl: 0.45, mega: true });
      } else {
        power *= def.stats.pulsePower || 1.05;
      }

      // Forward signal along all rotated output ports (prevent trivial 2-cell infinite bounce, cap at 8 hops)
      if (p.hops >= 8 || nextPulses.length >= maxPulses) continue;

      const outDirs = getWorldOutPorts(def, node.rot);
      for (const dir of outDirs) {
        const nx = node.x + DIR_DX[dir];
        const ny = node.y + DIR_DY[dir];
        if (nx === p.fromX && ny === p.fromY && outDirs.length > 1) continue;
        if (this.gridMap.has(`${nx},${ny}`)) {
          this.enqueuePulse(
            nextPulses,
            node.x,
            node.y,
            nx,
            ny,
            busSpeed * (isMega ? 1.25 : 1.0),
            power,
            0,
            isMega,
            isCryo,
            isOverclock,
            isRicochet,
            p.hops + 1
          );
          pulsesCreated++;

          // Loopback Echo Relay chance to launch a trailing echo pulse!
          const echoChance = (def.stats.loopChance || 0) + relicLoopBonus;
          if (echoChance > 0 && p.hops < 6 && Math.random() < echoChance && nextPulses.length < maxPulses) {
            this.enqueuePulse(
              nextPulses,
              node.x,
              node.y,
              nx,
              ny,
              busSpeed * 0.72,
              power * 0.72,
              0,
              false,
              isCryo,
              isOverclock,
              isRicochet,
              p.hops + 2
            );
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
      overheated: this.overheated,
    };
  }

  private spawnPulse(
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
    this.enqueuePulse(
      this.pulses,
      fromX,
      fromY,
      toX,
      toY,
      speed,
      power,
      heat,
      isMega,
      isCryo,
      isOverclock,
      isRicochet,
      hops
    );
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
        ? '#06B6D4'
        : isOverclock
          ? '#EA580C'
          : isRicochet
            ? '#6366F1'
            : '#EAB308';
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
