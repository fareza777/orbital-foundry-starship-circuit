/**
 * Orbital Foundry: Starship Circuit — Spacecraft Frames (6), Orbit Ascension (1-20),
 * Daily Telemetry Seed, 16 Achievements with Blender-baked Mission Patches, and 7-Day Daily Rewards.
 */

import type {
  AchievementDef,
  ActiveBountyState,
  BossRelicDef,
  BountyDef,
  GameMode,
  GridSlotDef,
  HullCoatingDef,
  OrbitalDilemmaDef,
  OrbitRouteDef,
  OrbitRouteId,
  SaveState,
  ShipFrameDef,
  TechBonuses,
  TechNodeDef,
} from '../types';

function buildGrid(
  cols: number,
  rows: number,
  spec: string[]
): GridSlotDef[] {
  // Legend: '.' = open socket, 'R' = reactor_bay, 'W' = weapon_hardpoint, '#' = blocked
  const slots: GridSlotDef[] = [];
  for (let y = 0; y < rows; y++) {
    const line = spec[y] || '';
    for (let x = 0; x < cols; x++) {
      const ch = line[x] || '.';
      const kind: GridSlotDef['kind'] =
        ch === 'R'
          ? 'reactor_bay'
          : ch === 'W'
            ? 'weapon_hardpoint'
            : ch === '#'
              ? 'blocked'
              : 'open';
      slots.push({ x, y, kind });
    }
  }
  return slots;
}

export const SHIP_FRAMES: readonly ShipFrameDef[] = [
  {
    id: 'delta_interceptor',
    name: 'Delta Interceptor',
    designation: 'OF-01 CERAMIC',
    spriteKey: 'ship_delta_interceptor',
    description:
      'Balanced sunlit orbital striker featuring a central spine reactor bay feeding dual forward wing weapon hardpoints through a crisp five-by-five avionics chassis.',
    unlockCost: 0,
    baseHull: 110,
    baseShield: 55,
    baseSpeed: 1.05,
    gridCols: 5,
    gridRows: 5,
    layout: buildGrid(5, 5, [
      '#W.W#',
      'W...W',
      '.....',
      '..R..',
      '#...#',
    ]),
    starterLoadout: [
      { x: 2, y: 3, itemId: 'rc_01', rot: 0 },
      { x: 2, y: 2, itemId: 'lg_05', rot: 0 }, // Twin-Bus T-Splitter (outputs W & E)
      { x: 1, y: 2, itemId: 'lg_49', rot: 3 }, // Corner 90-E rotated to output NORTH into WP-01
      { x: 1, y: 1, itemId: 'wp_01', rot: 0 }, // EM-10 Linear Railgun
      { x: 3, y: 2, itemId: 'lg_53', rot: 1 }, // Corner 90-W rotated to output NORTH into WP-13
      { x: 3, y: 1, itemId: 'wp_13', rot: 0 }, // Helios-1 Mirror Pod
    ],
    bonusTag: 'Rail-Kinetic',
    passiveTitle: 'Delta Spine Bus',
    passiveDesc: 'Forward-facing railgun and solar pods receive +12% pulse power on straight traces.',
  },
  {
    id: 'twin_reactor',
    name: 'Twin-Reactor Frigate',
    designation: 'OF-02 CATAMARAN',
    spriteKey: 'ship_twin_reactor',
    description:
      'Dual-boom heavy aerospace frigate housing two independent reactor bays capable of driving intersecting capacitor banks and synchronized heavy volleys.',
    unlockCost: 260,
    baseHull: 135,
    baseShield: 70,
    baseSpeed: 0.96,
    gridCols: 5,
    gridRows: 5,
    layout: buildGrid(5, 5, [
      'W.W.W',
      '.....',
      '..#..',
      'R...R',
      '.....',
    ]),
    starterLoadout: [
      { x: 0, y: 3, itemId: 'rc_01', rot: 0 },
      { x: 4, y: 3, itemId: 'rc_03', rot: 0 },
      { x: 0, y: 2, itemId: 'lg_17', rot: 0 }, // 3-Pulse Capacitor Bank
      { x: 0, y: 0, itemId: 'wp_01', rot: 0 },
      { x: 4, y: 0, itemId: 'wp_36', rot: 0 }, // Arc-Capacitor Emitter
      { x: 0, y: 1, itemId: 'lg_01', rot: 0 },
      { x: 4, y: 2, itemId: 'lg_01', rot: 0 },
      { x: 4, y: 1, itemId: 'lg_01', rot: 0 },
    ],
    bonusTag: 'Arc-Capacitor',
    passiveTitle: 'Dual Nacelle Sync',
    passiveDesc: 'Starts with two Reactor Bays; Capacitor Banks gain +25% mega-discharge multiplier.',
  },
  {
    id: 'ring_carrier',
    name: 'Ring-Bus Carrier',
    designation: 'OF-03 TORUS',
    spriteKey: 'ship_ring_carrier',
    description:
      'Circular orbital carrier engineered around a continuous gold-trace perimeter ring ideal for loopback echo relays and multi-hop amplified signal loops.',
    unlockCost: 420,
    baseHull: 145,
    baseShield: 90,
    baseSpeed: 0.94,
    gridCols: 5,
    gridRows: 5,
    layout: buildGrid(5, 5, [
      '.WWW.',
      '.....',
      '.#R#.',
      '.....',
      '.....',
    ]),
    starterLoadout: [
      { x: 2, y: 2, itemId: 'rc_02', rot: 0 }, // 4-way Quad Bus Core
      { x: 2, y: 1, itemId: 'lg_57', rot: 0 }, // Multiplexer (N & W)
      { x: 2, y: 0, itemId: 'wp_25', rot: 0 }, // Rotary Flak Turret
      { x: 1, y: 1, itemId: 'lg_29', rot: 0 }, // Loopback Echo Relay -> N
      { x: 1, y: 0, itemId: 'wp_13', rot: 0 },
      { x: 2, y: 3, itemId: 'cp_02', rot: 0 }, // Sapphire Aegis Capacitor
    ],
    bonusTag: 'Shield-Pulse',
    passiveTitle: 'Perpetual Ring Trace',
    passiveDesc: 'Every pulse completing 3+ hops restores +2 thermal shield and gains +15% power.',
  },
  {
    id: 'rail_barge',
    name: 'Heavy Rail-Barge',
    designation: 'OF-04 MASS-DRV',
    spriteKey: 'ship_rail_barge',
    description:
      'Armored industrial twin-prong barge with long uninterrupted vertical wiring lanes built to stack Overclock Amplifiers and Capacitors into colossal railgun shots.',
    unlockCost: 620,
    baseHull: 175,
    baseShield: 65,
    baseSpeed: 0.88,
    gridCols: 5,
    gridRows: 5,
    layout: buildGrid(5, 5, [
      '#W.W#',
      '#...#',
      '.....',
      '.....',
      '#R.R#',
    ]),
    starterLoadout: [
      { x: 1, y: 4, itemId: 'rc_05', rot: 0 }, // Dual-Rail Core
      { x: 1, y: 3, itemId: 'lg_21', rot: 0 }, // Overclock Amplifier
      { x: 1, y: 2, itemId: 'lg_17', rot: 0 }, // 3-Pulse Capacitor Bank
      { x: 1, y: 1, itemId: 'lg_01', rot: 0 },
      { x: 1, y: 0, itemId: 'wp_01', rot: 0 },
      { x: 3, y: 4, itemId: 'rc_04', rot: 0 },
      { x: 3, y: 3, itemId: 'lg_01', rot: 0 },
      { x: 3, y: 2, itemId: 'lg_01', rot: 0 },
      { x: 3, y: 1, itemId: 'lg_01', rot: 0 },
      { x: 3, y: 0, itemId: 'wp_03', rot: 0 },
    ],
    bonusTag: 'Overclock',
    passiveTitle: 'Linear Super-Rail',
    passiveDesc: 'Weapon pods in the top row gain +2 pierce and +20% electromagnetic slug damage.',
  },
  {
    id: 'solar_skimmer',
    name: 'Solar-Sail Skimmer',
    designation: 'OF-05 HELIOSTAT',
    spriteKey: 'ship_solar_skimmer',
    description:
      'Agile ultra-wide cobalt solar skimmer harvesting intense high-altitude daylight across horizontal wing buses for sweeping prism lasers and cryo heat-sinks.',
    unlockCost: 840,
    baseHull: 100,
    baseShield: 85,
    baseSpeed: 1.18,
    gridCols: 5,
    gridRows: 5,
    layout: buildGrid(5, 5, [
      '##W##',
      'W...W',
      '..R..',
      'W...W',
      '##.##',
    ]),
    starterLoadout: [
      { x: 2, y: 2, itemId: 'rc_02', rot: 0 },
      { x: 2, y: 1, itemId: 'lg_33', rot: 0 }, // Frequency Shifter -> N
      { x: 2, y: 0, itemId: 'wp_13', rot: 0 },
      { x: 1, y: 2, itemId: 'lg_25', rot: 3 }, // Cryo Heat-Sink -> W
      { x: 0, y: 2, itemId: 'lg_01', rot: 0 }, // Bus Conduit -> N
      { x: 0, y: 1, itemId: 'wp_14', rot: 0 },
      { x: 3, y: 2, itemId: 'lg_01', rot: 1 }, // Bus Conduit -> E
      { x: 4, y: 2, itemId: 'lg_01', rot: 0 }, // Bus Conduit -> N
      { x: 4, y: 1, itemId: 'wp_15', rot: 0 },
    ],
    bonusTag: 'Solar-Beam',
    passiveTitle: 'Daylight Overharvest',
    passiveDesc: '+15% movement agility and Solar-Beam pods radiate +25% bonus beam potency.',
  },
  {
    id: 'drone_hive',
    name: 'Micro-Drone Hive',
    designation: 'OF-06 SWARM',
    spriteKey: 'ship_drone_hive',
    description:
      'Hexagonal orbital docking carrier deploying autonomous gold-foil escort satellites from six peripheral bay ports fed by star-splitter telemetry relays.',
    unlockCost: 1100,
    baseHull: 140,
    baseShield: 95,
    baseSpeed: 1.0,
    gridCols: 5,
    gridRows: 5,
    layout: buildGrid(5, 5, [
      '.W.W.',
      'W...W',
      '..R..',
      'W...W',
      '.....',
    ]),
    starterLoadout: [
      { x: 2, y: 2, itemId: 'rc_06', rot: 0 }, // Swarm Telemetry Dynamo (E & W)
      { x: 1, y: 2, itemId: 'lg_13', rot: 3 }, // Tri-Bus Splitter (W, N, S)
      { x: 0, y: 2, itemId: 'lg_01', rot: 0 }, // Conduit -> N
      { x: 1, y: 1, itemId: 'lg_01', rot: 0 }, // Conduit -> N
      { x: 3, y: 2, itemId: 'lg_13', rot: 1 }, // Tri-Bus Splitter (E, S, N)
      { x: 4, y: 2, itemId: 'lg_01', rot: 0 }, // Conduit -> N
      { x: 0, y: 1, itemId: 'st_01', rot: 0 }, // Gold-Foil Recon Sat
      { x: 4, y: 1, itemId: 'st_04', rot: 0 }, // Helio-Wing Escort Sat
      { x: 1, y: 0, itemId: 'wp_25', rot: 0 },
    ],
    bonusTag: 'Drone-Swarm',
    passiveTitle: 'Hexagonal Launch Bay',
    passiveDesc: 'All Escort Micro-Satellites fire +30% faster and deploy with reinforced cobalt arrays.',
  },
];

export const SHIPS_BY_ID: Record<string, ShipFrameDef> = Object.fromEntries(
  SHIP_FRAMES.map((s) => [s.id, s])
);

// ==============================================================================
// ORBIT THREAT LEVELS (ASCENSION 1 - 20)
// ==============================================================================

export interface AscensionModifier {
  level: number;
  title: string;
  enemyHpMult: number;
  enemySpeedMult: number;
  spawnRateMult: number;
  titaniumBonusPct: number;
  note: string;
}

export function getAscensionModifier(level: number): AscensionModifier {
  const lv = Math.max(1, Math.min(20, Math.round(level)));
  const notes = [
    'Standard Low-Earth Sunlit Orbit — baseline telemetry calibration.',
    'Rogue defense probes deploy reinforced ceramic shields.',
    'Iron-nickel asteroid belt density increased across flight lanes.',
    'Interceptor drones engage tighter orbital pursuit trajectories.',
    'Station-Core bosses deploy faster radial defense pylon volleys.',
    'Higher scrap salvage yields offset heightened probe durability.',
    'Shield relay satellites reinforce nearby rogue squads.',
    'Mortar barges launch twin kinetic mine waves.',
    'Elevated orbital drag tightens wave survival windows.',
    'Apex Low-Orbit Threat — dual-phase boss thermal overdrive.',
  ];
  return {
    level: lv,
    title: lv === 1 ? 'Standard Orbit' : `Orbit Threat A-${lv}`,
    enemyHpMult: Number((1 + (lv - 1) * 0.16).toFixed(2)),
    enemySpeedMult: Number((1 + (lv - 1) * 0.035).toFixed(2)),
    spawnRateMult: Number((1 + (lv - 1) * 0.055).toFixed(2)),
    titaniumBonusPct: (lv - 1) * 12,
    note: notes[(lv - 1) % notes.length],
  };
}

// Deterministic Daily Orbital Telemetry Seed (YYYYMMDD -> 32-bit seed)
export function getDailyTelemetrySeed(): { dateCode: string; seed: number; shipId: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const dateCode = `${y}-${m}-${d}`;
  let h = 2166136261;
  for (const ch of `ORBITAL-FOUNDRY-${dateCode}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  const seed = h >>> 0;
  const shipId = SHIP_FRAMES[seed % SHIP_FRAMES.length].id;
  return { dateCode, seed, shipId };
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ==============================================================================
// 16 ACHIEVEMENTS (MAPPED TO 16 BLENDER-BAKED MISSION PATCH MEDALLIONS)
// ==============================================================================

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'ach_first_launch', title: 'First Orbital Sortie', description: 'Launch your first aerospace foundry mission into sunlit orbit.', patchIndex: 0, rewardTitanium: 40, target: 1, statKey: 'runsStarted' },
  { id: 'ach_waves_10', title: 'Telemetry Veteran', description: 'Clear 10 escalating orbital combat waves across any missions.', patchIndex: 1, rewardTitanium: 60, target: 10, statKey: 'wavesCleared' },
  { id: 'ach_waves_50', title: 'High-Altitude Endurance', description: 'Survive and clear 50 total orbital defense waves.', patchIndex: 2, rewardTitanium: 140, target: 50, statKey: 'wavesCleared' },
  { id: 'ach_boss_1', title: 'Foundry Breaker', description: 'Shatter your first colossal Station-Core Boss in orbit.', patchIndex: 3, rewardTitanium: 90, target: 1, statKey: 'bossesDestroyed' },
  { id: 'ach_boss_10', title: 'Station Dismantler', description: 'Dismantle 10 colossal Station-Core or Helios Array bosses.', patchIndex: 4, rewardTitanium: 220, target: 10, statKey: 'bossesDestroyed' },
  { id: 'ach_win_1', title: 'Orbit Secured', description: 'Complete a full 10-wave orbital campaign sortie.', patchIndex: 5, rewardTitanium: 150, target: 1, statKey: 'runsWon' },
  { id: 'ach_pulses_500', title: 'Gold-Trace Architect', description: 'Route 500 live power pulses across internal avionics circuits.', patchIndex: 6, rewardTitanium: 55, target: 500, statKey: 'pulsesRouted' },
  { id: 'ach_pulses_5000', title: 'Bus Synchronization Master', description: 'Route 5,000 live power pulses during orbital combat.', patchIndex: 7, rewardTitanium: 160, target: 5000, statKey: 'pulsesRouted' },
  { id: 'ach_mega_25', title: 'Capacitor Surge Engineer', description: 'Trigger 25 high-voltage Capacitor Bank Mega-Discharges.', patchIndex: 8, rewardTitanium: 80, target: 25, statKey: 'megaDischarges' },
  { id: 'ach_mega_200', title: 'Arc-Capacitor Virtuoso', description: 'Unleash 200 Capacitor Bank Mega-Discharges in live runs.', patchIndex: 9, rewardTitanium: 200, target: 200, statKey: 'megaDischarges' },
  { id: 'ach_enemies_250', title: 'Rogue Probe Interceptor', description: 'Decommission 250 rogue satellites and defense drones.', patchIndex: 10, rewardTitanium: 85, target: 250, statKey: 'enemiesDestroyed' },
  { id: 'ach_asteroids_100', title: 'Iron Belt Miner', description: 'Shatter 100 tumbling iron-nickel metallic asteroids.', patchIndex: 11, rewardTitanium: 75, target: 100, statKey: 'asteroidsShattered' },
  { id: 'ach_scrap_1000', title: 'Orbital Salvage Director', description: 'Collect 1,000 Titanium Scrap ingots across missions.', patchIndex: 12, rewardTitanium: 110, target: 1000, statKey: 'titaniumCollected' },
  { id: 'ach_ascension_5', title: 'Apogee Threat Clearance', description: 'Unlock and reach Orbit Threat Ascension Level 5.', patchIndex: 13, rewardTitanium: 180, target: 5, statKey: 'highestAscension' },
  { id: 'ach_endless_15', title: 'Deep-Orbit Sentinel', description: 'Reach Wave 15 in Endless Deep-Orbit Survival.', patchIndex: 14, rewardTitanium: 200, target: 15, statKey: 'highestEndlessWave' },
  { id: 'ach_catalog_60', title: 'Avionics Archivist', description: 'Discover 60 unique hardware modules in the Avionics Manual.', patchIndex: 15, rewardTitanium: 180, target: 60, statKey: 'uniqueItemsDiscovered' },
];

// ==============================================================================
// 7-DAY DAILY REWARDS CYCLE
// ==============================================================================

export interface DailyRewardDay {
  day: number; // 1..7
  label: string;
  titanium: number;
  highlight?: boolean;
}

export const DAILY_REWARDS: readonly DailyRewardDay[] = [
  { day: 1, label: 'Day 1 Supply', titanium: 50 },
  { day: 2, label: 'Day 2 Ingots', titanium: 75 },
  { day: 3, label: 'Day 3 Telemetry', titanium: 100 },
  { day: 4, label: 'Day 4 Alloy Crate', titanium: 130 },
  { day: 5, label: 'Day 5 Solar Cache', titanium: 165 },
  { day: 6, label: 'Day 6 Foundry Drop', titanium: 210 },
  { day: 7, label: 'Day 7 Zenith Vault', titanium: 350, highlight: true },
];

// ==============================================================================
// 6 RULE-CHANGING BOSS TELEMETRY RELICS (FREE CHOICE AFTER WAVE 5 / 10 / 15 BOSS)
// ==============================================================================

export const BOSS_RELICS: readonly BossRelicDef[] = [
  {
    id: 'br_lossless_split',
    code: 'BR-01',
    name: 'Lossless Gold Bus',
    description: 'Twin and Tri-Bus Splitters never attenuate signal power — every split branch carries 100% pulse strength.',
    iconIndex: 30,
  },
  {
    id: 'br_rapid_cap',
    code: 'BR-02',
    name: '2-Cycle Super Capacitor',
    description: 'All installed Capacitor Banks require only 2 pulses to unleash a full Mega-Discharge (+30% arc power).',
    iconIndex: 31,
  },
  {
    id: 'br_rico_echo',
    code: 'BR-03',
    name: 'Kinetic Feedback Loop',
    description: 'Every 3 projectile ricochets or pierces injects an instant auxiliary pulse straight down your bus rails.',
    iconIndex: 39,
  },
  {
    id: 'br_redline_master',
    code: 'BR-04',
    name: 'Zero-Throttle Redline',
    description: 'Thermal Overdrive Redline (70%–100% heat) grants +65% Weapon Power and completely eliminates Thermal Throttling.',
    iconIndex: 32,
  },
  {
    id: 'br_hardpoint_amp',
    code: 'BR-05',
    name: 'Reinforced Pylon Bus',
    description: 'Doubles all CORE Reactor Bay (+50% Hz) and POD Weapon Hardpoint (+70% Damage, +2 Pierce) chassis slot bonuses.',
    iconIndex: 70,
  },
  {
    id: 'br_escort_overdrive',
    code: 'BR-06',
    name: 'Swarm Resonance Array',
    description: 'Launches +1 extra Gold-Foil Escort Satellite and boosts all autonomous satellite fire rate by +40%.',
    iconIndex: 60,
  },
];

export const BOSS_RELICS_BY_ID: Record<string, BossRelicDef> = Object.fromEntries(
  BOSS_RELICS.map((r) => [r.id, r])
);

// ==============================================================================
// ORBIT SECTOR ROUTE MODIFIERS & TRAJECTORY MAP NODES (CHOOSE BETWEEN WAVES)
// ==============================================================================

export const ORBIT_ROUTES: Record<OrbitRouteId, OrbitRouteDef> = {
  standard: {
    id: 'standard',
    title: 'Low-Orbit Patrol',
    tag: 'BALANCED',
    iconTag: 'LEO',
    color: '#0284C7',
    description: 'Standard sunlit orbital trajectory with balanced probe and asteroid density.',
    scrapBonusPct: 0,
    rareDraftBoost: false,
    solarBoost: false,
  },
  asteroid_belt: {
    id: 'asteroid_belt',
    title: 'Iron Asteroid Belt',
    tag: '+45% SCRAP',
    iconTag: 'AST',
    color: '#D97706',
    description: 'Dense tumbling iron-nickel meteorite corridor yielding +45% bonus Titanium Scrap.',
    scrapBonusPct: 45,
    rareDraftBoost: false,
    solarBoost: false,
  },
  drone_convoy: {
    id: 'drone_convoy',
    title: 'Rogue Relay Convoy',
    tag: 'EPIC BENCH',
    iconTag: 'ELITE',
    color: '#EA580C',
    description: 'Armored drone squadron guaranteeing elevated Rare/Epic chips on the Foundry Bench.',
    scrapBonusPct: 18,
    rareDraftBoost: true,
    solarBoost: false,
  },
  solar_flare: {
    id: 'solar_flare',
    title: 'Solar Flare Corridor',
    tag: '2x SOLAR/SHD',
    iconTag: 'SOLAR',
    color: '#0891B2',
    description: 'Intense orbital daylight surge doubling Solar-Beam damage & Shield recharge cadence.',
    scrapBonusPct: 22,
    rareDraftBoost: false,
    solarBoost: true,
  },
  salvage_depot: {
    id: 'salvage_depot',
    title: 'Orbital Salvage Depot',
    tag: '+35% HULL • +26 Ti',
    iconTag: 'REPAIR',
    color: '#16A34A',
    description: 'Automated orbital drydock repairing +35% Hull integrity and transferring +26 Titanium Scrap before launch.',
    scrapBonusPct: 10,
    rareDraftBoost: false,
    solarBoost: false,
    instantHullHealPct: 35,
    instantBonusScrap: 26,
  },
  overclock_lab: {
    id: 'overclock_lab',
    title: 'Foundry Overclock Lab',
    tag: 'FREE LV+1 / DRILL',
    iconTag: 'LAB',
    color: '#7C3AED',
    description: 'Grants +1 free Chip Overclock (+1 Level) or Chassis Socket Drill to expand blocked circuit bays.',
    scrapBonusPct: 15,
    rareDraftBoost: true,
    solarBoost: false,
    grantFreeOverclock: true,
  },
};

// ==============================================================================
// 18-NODE PERMANENT 3-BRANCH HANGAR ENGINEERING TECH TREE (HEALTHY META CURVE)
// ==============================================================================

export const TECH_TREE: readonly TechNodeDef[] = [
  // Branch 1: PROPULSION & HULL (Survivability & Tactical Agency)
  { id: 'tech_prop_1', branch: 'propulsion', tier: 1, code: 'PR-1', name: 'Ablative Ceramic Coat', cost: 35, summary: '+20 Max Hull on all spacecraft' },
  { id: 'tech_prop_2', branch: 'propulsion', tier: 2, code: 'PR-2', name: 'RCS Vector Thrusters', cost: 55, requires: 'tech_prop_1', summary: '+8% Flight Agility & Roll Speed' },
  { id: 'tech_prop_3', branch: 'propulsion', tier: 3, code: 'PR-3', name: 'Sapphire Aegis Layer', cost: 85, requires: 'tech_prop_2', summary: '+22 Max Thermal Shield' },
  { id: 'tech_prop_4', branch: 'propulsion', tier: 4, code: 'PR-4', name: 'Auto-Dock Hull Patch', cost: 125, requires: 'tech_prop_3', summary: '+8% Hull Repair after every wave' },
  { id: 'tech_prop_5', branch: 'propulsion', tier: 5, code: 'PR-5', name: 'Titanium Bulkhead', cost: 175, requires: 'tech_prop_4', summary: '+35 Max Hull & +25 Max Shield' },
  { id: 'tech_prop_6', branch: 'propulsion', tier: 6, code: 'PR-6', name: 'Pre-Charged Surge Bank', cost: 240, requires: 'tech_prop_5', summary: 'Start every wave with 50% SURGE charge' },

  // Branch 2: AVIONICS BUS & OVERCLOCK (Circuit DPS & Chassis Capacity)
  { id: 'tech_avio_1', branch: 'avionics', tier: 1, code: 'AV-1', name: 'Gold-Plated Bus Traces', cost: 35, summary: '+6% Reactor Pulse Rate (Hz)' },
  { id: 'tech_avio_2', branch: 'avionics', tier: 2, code: 'AV-2', name: 'Cryo Radiator Louvers', cost: 55, requires: 'tech_avio_1', summary: '-12% Circuit Thermal Buildup' },
  { id: 'tech_avio_3', branch: 'avionics', tier: 3, code: 'AV-3', name: 'Hardpoint Power Amp', cost: 85, requires: 'tech_avio_2', summary: '+10% Weapon Pod & Escort Damage' },
  { id: 'tech_avio_4', branch: 'avionics', tier: 4, code: 'AV-4', name: 'Mission Scrap Cache', cost: 125, requires: 'tech_avio_3', summary: '+14 Starting Scrap on every Sortie' },
  { id: 'tech_avio_5', branch: 'avionics', tier: 5, code: 'AV-5', name: 'Redline Stabilizer', cost: 175, requires: 'tech_avio_4', summary: '+15% Redline Overdrive Damage' },
  { id: 'tech_avio_6', branch: 'avionics', tier: 6, code: 'AV-6', name: 'Zenith Chassis Drill', cost: 240, requires: 'tech_avio_5', summary: '+10% Reactor Hz & +1 Free Socket Drill/Run' },

  // Branch 3: SALVAGE & LOGISTICS (Healthy Economy & Meta Rewards)
  { id: 'tech_logi_1', branch: 'logistics', tier: 1, code: 'LG-1', name: 'Magnetic Scrap Scoop', cost: 35, summary: '+24px Magnetic Pickup Range' },
  { id: 'tech_logi_2', branch: 'logistics', tier: 2, code: 'LG-2', name: 'Solar Collector Array I', cost: 55, requires: 'tech_logi_1', summary: '+20 Ti/hr Offline Production' },
  { id: 'tech_logi_3', branch: 'logistics', tier: 3, code: 'LG-3', name: 'Foundry Supply Contract', cost: 85, requires: 'tech_logi_2', summary: '-10% Chip Cost in Avionics Bench' },
  { id: 'tech_logi_4', branch: 'logistics', tier: 4, code: 'LG-4', name: 'Orbital Scrap Refinery', cost: 125, requires: 'tech_logi_3', summary: '+15% Wave Scrap & Meta Titanium' },
  { id: 'tech_logi_5', branch: 'logistics', tier: 5, code: 'LG-5', name: 'Rare Telemetry Scanner', cost: 175, requires: 'tech_logi_4', summary: '+12% Rare/Epic Bench Odds & Free 1st Reroll' },
  { id: 'tech_logi_6', branch: 'logistics', tier: 6, code: 'LG-6', name: 'Zenith Solar Vault', cost: 240, requires: 'tech_logi_5', summary: '+40 Ti/hr Offline & +20% Boss Meta Ti' },
];

export const TECH_NODES_BY_ID: Record<string, TechNodeDef> = Object.fromEntries(
  TECH_TREE.map((n) => [n.id, n])
);

export function computeTechBonuses(save: SaveState): TechBonuses {
  const nodes = new Set(save.unlockedTechNodes || []);
  const upg = save.hangarUpgrades || { hullPlating: 0, reactorOutput: 0, scrapMagnet: 0, solarCollector: 0 };
  return {
    maxHullBonus:
      upg.hullPlating * 18 +
      (nodes.has('tech_prop_1') ? 20 : 0) +
      (nodes.has('tech_prop_5') ? 35 : 0),
    maxShieldBonus:
      (nodes.has('tech_prop_3') ? 22 : 0) +
      (nodes.has('tech_prop_5') ? 25 : 0),
    moveSpeedPct: nodes.has('tech_prop_2') ? 8 : 0,
    interWaveHealPct: 12 + (nodes.has('tech_prop_4') ? 8 : 0),
    startSurgePct: nodes.has('tech_prop_6') ? 50 : 0,
    reactorRatePct:
      upg.reactorOutput * 6 +
      (nodes.has('tech_avio_1') ? 6 : 0) +
      (nodes.has('tech_avio_6') ? 10 : 0),
    heatReductionPct: nodes.has('tech_avio_2') ? 12 : 0,
    weaponDamagePct: nodes.has('tech_avio_3') ? 10 : 0,
    startingScrapBonus: nodes.has('tech_avio_4') ? 14 : 0,
    redlineBonusPct: nodes.has('tech_avio_5') ? 15 : 0,
    freeSocketDrills: nodes.has('tech_avio_6') ? 1 : 0,
    pickupRangeBonusPx: upg.scrapMagnet * 16 + (nodes.has('tech_logi_1') ? 24 : 0),
    offlineRateBonus:
      upg.solarCollector * 18 +
      (nodes.has('tech_logi_2') ? 20 : 0) +
      (nodes.has('tech_logi_6') ? 40 : 0),
    benchDiscountPct: nodes.has('tech_logi_3') ? 10 : 0,
    scrapYieldPct: nodes.has('tech_logi_4') ? 15 : 0,
    rareOddsBonusPct: nodes.has('tech_logi_5') ? 12 : 0,
    freeFirstReroll: nodes.has('tech_logi_5'),
    bossMetaTiBonusPct: nodes.has('tech_logi_6') ? 20 : 0,
  };
}

// ==============================================================================
// CENTRALIZED WAVE & BOSS PROGRESSION BALANCE SPEC (SINGLE SOURCE OF TRUTH)
// Calibrated so Wave 1 -> 3 -> 5 -> 7 -> 10 -> 15 Endless stays fun, brisk & fair!
// ==============================================================================

export interface OrbitalBiomeDef {
  id: 'leo_tropics' | 'terminator_gold' | 'lagrange_solar' | 'foundry_ring';
  name: string;
  altitudeLabel: string;
  washTop: string;
  washBottom: string;
  trussColorLight: string;
  trussColorDark: string;
  hazeColor: string;
}

export const ORBITAL_BIOMES: readonly OrbitalBiomeDef[] = [
  {
    id: 'leo_tropics',
    name: 'LEO Sunlit Tropics',
    altitudeLabel: 'ALT 420 KM • LEO',
    washTop: 'rgba(14, 165, 233, 0.06)',
    washBottom: 'rgba(255, 255, 255, 0.0)',
    trussColorLight: 'rgba(15, 42, 78, 0.16)',
    trussColorDark: 'rgba(148, 197, 255, 0.10)',
    hazeColor: 'rgba(186, 230, 253, 0.14)',
  },
  {
    id: 'terminator_gold',
    name: 'Orbital Terminator',
    altitudeLabel: 'ALT 1,280 KM • MEO',
    washTop: 'rgba(245, 158, 11, 0.14)',
    washBottom: 'rgba(30, 58, 138, 0.16)',
    trussColorLight: 'rgba(46, 35, 22, 0.20)',
    trussColorDark: 'rgba(251, 191, 36, 0.12)',
    hazeColor: 'rgba(253, 224, 71, 0.12)',
  },
  {
    id: 'lagrange_solar',
    name: 'Lagrange Solar Belt',
    altitudeLabel: 'ALT 18,400 KM • L1',
    washTop: 'rgba(234, 88, 12, 0.16)',
    washBottom: 'rgba(8, 145, 178, 0.14)',
    trussColorLight: 'rgba(38, 28, 18, 0.22)',
    trussColorDark: 'rgba(251, 146, 60, 0.14)',
    hazeColor: 'rgba(254, 215, 170, 0.14)',
  },
  {
    id: 'foundry_ring',
    name: 'Deep-Orbit Foundry Ring',
    altitudeLabel: 'ALT 35,786 KM • GEO',
    washTop: 'rgba(30, 41, 59, 0.26)',
    washBottom: 'rgba(14, 165, 233, 0.16)',
    trussColorLight: 'rgba(15, 23, 42, 0.26)',
    trussColorDark: 'rgba(56, 189, 248, 0.16)',
    hazeColor: 'rgba(125, 211, 252, 0.13)',
  },
];

export function getBiomeForWave(wave: number): OrbitalBiomeDef {
  if (wave <= 3) return ORBITAL_BIOMES[0];
  if (wave <= 6) return ORBITAL_BIOMES[1];
  if (wave <= 9) return ORBITAL_BIOMES[2];
  return ORBITAL_BIOMES[3];
}

export type BossKind = 'boss_aegis_carrier' | 'boss_foundry' | 'boss_helios' | 'boss_zenith_ring';

export interface WaveBalanceProfile {
  wave: number;
  durationSec: number;
  enemyHpMult: number;
  enemyBulletDmg: number;
  spawnIntervalSec: number;
  maxAliveEnemies: number;
  completionScrapBonus: number;
  bossKind: BossKind | null;
  bossTitle: string | null;
  bossBaseHp: number;
  bossPylonCount: number;
  bossPylonHpRatio: number;
  isMiniBoss: boolean;
}

export function getWaveBalanceProfile(wave: number, mode: GameMode = 'orbit_campaign'): WaveBalanceProfile {
  const w = Math.max(1, Math.round(wave));

  // BOSS RUSH MODE: 4 back-to-back Colossal Megastructure Bosses!
  if (mode === 'boss_rush') {
    const rushSpecs: Record<number, { kind: BossKind; title: string; hp: number; pylons: number; ratio: number }> = {
      1: { kind: 'boss_aegis_carrier', title: 'RUSH 1/4: AEGIS CARRIER', hp: 1180, pylons: 2, ratio: 0.22 },
      2: { kind: 'boss_foundry', title: 'RUSH 2/4: FOUNDRY CORE', hp: 2250, pylons: 4, ratio: 0.18 },
      3: { kind: 'boss_helios', title: 'RUSH 3/4: HELIOS SOLAR ARRAY', hp: 4200, pylons: 4, ratio: 0.18 },
      4: { kind: 'boss_zenith_ring', title: 'RUSH 4/4: ZENITH RING-STATION', hp: 7400, pylons: 6, ratio: 0.14 },
    };
    const rs = rushSpecs[Math.min(4, w)] || rushSpecs[4];
    return {
      wave: w,
      durationSec: 65,
      enemyHpMult: Number((1.2 + (w - 1) * 0.65).toFixed(2)),
      enemyBulletDmg: 11 + (w - 1) * 2,
      spawnIntervalSec: 3.1,
      maxAliveEnemies: 6,
      completionScrapBonus: 85 + w * 25,
      bossKind: rs.kind,
      bossTitle: rs.title,
      bossBaseHp: rs.hp,
      bossPylonCount: rs.pylons,
      bossPylonHpRatio: rs.ratio,
      isMiniBoss: false,
    };
  }
  const durationMap: Record<number, number> = {
    1: 35,
    2: 40,
    3: 46,
    4: 44,
    5: 52,
    6: 46,
    7: 50,
    8: 48,
    9: 50,
    10: 60,
  };
  const durationSec = durationMap[w] || (w % 5 === 0 ? 64 : 52);

  // Smooth campaign ramp (W1-W10) + crisp exponential Endless scaling (W11+) matching late-game DPS
  const endlessRamp = w > 10 ? Math.pow(w - 10, 1.38) * 0.45 : 0;
  const enemyHpMult = Number((1 + (w - 1) * 0.28 + Math.max(0, w - 6) * 0.11 + endlessRamp).toFixed(2));
  const enemyBulletDmg = Math.round(10 + (w - 1) * 0.9);
  const spawnIntervalSec = Math.max(0.56, Number((1.38 - (w - 1) * 0.068).toFixed(2)));
  const maxAliveEnemies = Math.min(20, 8 + Math.floor(w * 0.85));
  const completionScrapBonus = 22 + w * 5;

  let bossKind: BossKind | null = null;
  let bossTitle: string | null = null;
  let bossBaseHp = 0;
  let bossPylonCount = 0;
  let bossPylonHpRatio = 0.2;
  let isMiniBoss = false;

  if (w === 3) {
    bossKind = 'boss_aegis_carrier';
    bossTitle = 'AEGIS CARRIER DREADNOUGHT';
    bossBaseHp = 980;
    bossPylonCount = 2;
    bossPylonHpRatio = 0.22;
    isMiniBoss = true;
  } else if (w === 5) {
    bossKind = 'boss_foundry';
    bossTitle = 'FOUNDRY CORE STATION';
    bossBaseHp = 1850;
    bossPylonCount = 4;
    bossPylonHpRatio = 0.18;
  } else if (w === 7) {
    bossKind = 'boss_aegis_carrier';
    bossTitle = 'AEGIS HEAVY CARRIER MK-II';
    bossBaseHp = 2850;
    bossPylonCount = 2;
    bossPylonHpRatio = 0.22;
    isMiniBoss = true;
  } else if (w === 10) {
    bossKind = 'boss_helios';
    bossTitle = 'HELIOS SOLAR ARRAY';
    bossBaseHp = 5200;
    bossPylonCount = 4;
    bossPylonHpRatio = 0.18;
  } else if (w >= 15 && w % 5 === 0) {
    const endlessTier = Math.floor((w - 15) / 5);
    bossKind = 'boss_zenith_ring';
    bossTitle = endlessTier === 0 ? 'ZENITH ORBITAL RING-STATION' : `ZENITH RING-STATION MK-${endlessTier + 1}`;
    bossBaseHp = Math.round(10500 * (1 + endlessTier * 0.52));
    bossPylonCount = 6;
    bossPylonHpRatio = 0.14;
  } else if (w > 10 && w % 5 === 3) {
    bossKind = 'boss_aegis_carrier';
    bossTitle = `AEGIS ASSAULT CARRIER W${w}`;
    bossBaseHp = Math.round(4200 * (1 + (w - 13) * 0.18));
    bossPylonCount = 2;
    bossPylonHpRatio = 0.22;
    isMiniBoss = true;
  }

  return {
    wave: w,
    durationSec,
    enemyHpMult,
    enemyBulletDmg,
    spawnIntervalSec,
    maxAliveEnemies,
    completionScrapBonus,
    bossKind,
    bossTitle,
    bossBaseHp,
    bossPylonCount,
    bossPylonHpRatio,
    isMiniBoss,
  };
}

// ==============================================================================
// ORBITAL BOUNTIES (3 ROTATING DAILY CONTRACTS FOR LONG-TERM REPLAYABILITY)
// ==============================================================================

export const ORBITAL_BOUNTY_POOL: readonly BountyDef[] = [
  { id: 'bnt_waves_3', code: 'CT-01', title: 'Clear 3 Escalating Orbital Waves', metric: 'wavesCleared', target: 3, rewardTitanium: 75 },
  { id: 'bnt_mega_10', code: 'CT-02', title: 'Trigger 10 Capacitor Mega-Discharges', metric: 'megaDischarges', target: 10, rewardTitanium: 95 },
  { id: 'bnt_ast_20', code: 'CT-03', title: 'Shatter 20 Iron-Nickel Asteroids', metric: 'asteroidsShattered', target: 20, rewardTitanium: 80 },
  { id: 'bnt_boss_1', code: 'CT-04', title: 'Dismantle 1 Mini-Boss or Station Boss', metric: 'bossesDestroyed', target: 1, rewardTitanium: 115 },
  { id: 'bnt_rings_2', code: 'CT-05', title: 'Fly Through 2 Golden Boost Rings', metric: 'boostRingsPassed', target: 2, rewardTitanium: 90 },
  { id: 'bnt_enemies_45', code: 'CT-06', title: 'Decommission 45 Rogue Drones & Probes', metric: 'enemiesDestroyed', target: 45, rewardTitanium: 85 },
  { id: 'bnt_waves_6', code: 'CT-07', title: 'Clear 6 Orbital Combat Waves', metric: 'wavesCleared', target: 6, rewardTitanium: 130 },
  { id: 'bnt_mega_24', code: 'CT-08', title: 'Unleash 24 High-Voltage Mega Pulses', metric: 'megaDischarges', target: 24, rewardTitanium: 140 },
  { id: 'bnt_ast_40', code: 'CT-09', title: 'Shatter 40 Tumbling Belt Asteroids', metric: 'asteroidsShattered', target: 40, rewardTitanium: 120 },
];

export const BOUNTIES_BY_ID: Record<string, BountyDef> = Object.fromEntries(
  ORBITAL_BOUNTY_POOL.map((b) => [b.id, b])
);

export function rollDailyBounties(dateCode: string): ActiveBountyState[] {
  let h = 2166136261;
  for (const ch of `BOUNTIES-${dateCode}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  const rng = mulberry32(h >>> 0);
  const pool = [...ORBITAL_BOUNTY_POOL];
  const chosen: ActiveBountyState[] = [];
  const usedMetrics = new Set<string>();
  while (chosen.length < 3 && pool.length > 0) {
    const idx = Math.floor(rng() * pool.length);
    const pick = pool.splice(idx, 1)[0];
    if (!usedMetrics.has(pick.metric)) {
      usedMetrics.add(pick.metric);
      chosen.push({ id: pick.id, progress: 0, claimed: false });
    }
  }
  return chosen;
}

// ==============================================================================
// 5 AEROSPACE HULL COATINGS / LIVERIES (100% EARNED MILESTONES — ZERO GACHA!)
// ==============================================================================

export const HULL_COATINGS: readonly HullCoatingDef[] = [
  {
    id: 'ceramic_white',
    name: 'NASA Ceramic',
    swatch: '#e8eef5',
    tint: [1.0, 1.0, 1.0],
    unlockHint: 'Default Standard',
  },
  {
    id: 'apollo_gold',
    name: 'Apollo MLI Gold',
    swatch: '#eab308',
    tint: [1.14, 0.96, 0.60],
    unlockHint: 'Clear 3 Waves',
    statKey: 'wavesCleared',
    target: 3,
  },
  {
    id: 'cobalt_stealth',
    name: 'Cobalt Orbital',
    swatch: '#2563eb',
    tint: [0.68, 0.86, 1.22],
    unlockHint: 'Route 500 Pulses',
    statKey: 'pulsesRouted',
    target: 500,
  },
  {
    id: 'mars_ochre',
    name: 'Mars Ochre',
    swatch: '#ea580c',
    tint: [1.20, 0.78, 0.56],
    unlockHint: 'Defeat 1 Boss',
    statKey: 'bossesDestroyed',
    target: 1,
  },
  {
    id: 'bare_titanium',
    name: 'Raw Titanium',
    swatch: '#94a3b8',
    tint: [0.84, 0.90, 0.98],
    unlockHint: 'Win 1 Campaign',
    statKey: 'runsWon',
    target: 1,
  },
];

export const HULL_COATINGS_BY_ID: Record<string, HullCoatingDef> = Object.fromEntries(
  HULL_COATINGS.map((c) => [c.id, c])
);

export function isCoatingUnlocked(coating: HullCoatingDef, save: SaveState): boolean {
  if (!coating.statKey || !coating.target) return true;
  return (save.stats[coating.statKey] || 0) >= coating.target;
}

// ==============================================================================
// MID-RUN ORBITAL TELEMETRY DILEMMAS (DETERMINISTIC STRATEGIC CHOICES)
// ==============================================================================

export const ORBITAL_DILEMMAS: readonly OrbitalDilemmaDef[] = [
  {
    id: 'dil_derelict_probe',
    code: 'ANOMALY-01',
    title: 'Derelict Solar Survey Probe',
    narrative:
      'Long-range telemetry detects a decommissioned unmanned high-altitude survey probe drifting ahead of the next Station Boss sector. Select an extraction protocol before resuming approach.',
    choices: [
      {
        id: 'salvage',
        label: 'Strip Titanium Reactor Bus',
        tag: '+55 SCRAP • -10% HULL',
        description: 'Cut away volatile fuel cells under thermal stress for immediate Titanium Scrap.',
        scrapDelta: 55,
        hullPctDelta: -10,
      },
      {
        id: 'firmware',
        label: 'Upload Overclock Firmware',
        tag: '+1 LAB LV+1 CHARGE',
        description: 'Download archived signal-timing algorithms to upgrade any installed chip by +1 Level.',
        grantLabCharge: 1,
      },
      {
        id: 'drydock',
        label: 'Harvest Ceramic Plating',
        tag: '+40% HULL • +1 FREE DRILL',
        description: 'Weld intact thermal tiles onto your hull and acquire a laser socket drill charge.',
        hullPctDelta: 40,
        grantSocketDrill: 1,
      },
    ],
  },
  {
    id: 'dil_relay_vault',
    code: 'ANOMALY-02',
    title: 'Autonomous Telemetry Relay Vault',
    narrative:
      'An unshielded orbital data relay floats inside the debris corridor ahead of the Apex Boss. Your unmanned drone arm can execute one rapid docking maneuver before orbital drag pulls it away.',
    choices: [
      {
        id: 'vault_scrap',
        label: 'Crack Alloy Cargo Pod',
        tag: '+70 SCRAP',
        description: 'Secure a pristine titanium ingot pallet straight into your Foundry reserve.',
        scrapDelta: 70,
      },
      {
        id: 'vault_overclock',
        label: 'Sync Twin Bus Oscillators',
        tag: '+1 LAB LV+1 • +25 SCRAP',
        description: 'Calibrate circuit clock crystals for an instant free chip upgrade plus salvage.',
        grantLabCharge: 1,
        scrapDelta: 25,
      },
      {
        id: 'vault_hull',
        label: 'Full Nano-Repair Bay',
        tag: '+60% HULL • +1 FREE DRILL',
        description: 'Restore heavy structural hull damage and unlock an additional chassis circuit bay.',
        hullPctDelta: 60,
        grantSocketDrill: 1,
      },
    ],
  },
];

export const ORBITAL_DILEMMAS_BY_ID: Record<string, OrbitalDilemmaDef> = Object.fromEntries(
  ORBITAL_DILEMMAS.map((d) => [d.id, d])
);
