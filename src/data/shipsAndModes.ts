/**
 * Orbital Foundry: Starship Circuit — Spacecraft Frames (6), Orbit Ascension (1-20),
 * Daily Telemetry Seed, 16 Achievements with Blender-baked Mission Patches, and 7-Day Daily Rewards.
 */

import type { AchievementDef, BossRelicDef, GridSlotDef, OrbitRouteDef, OrbitRouteId, ShipFrameDef } from '../types';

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
// ORBIT SECTOR ROUTE MODIFIERS (CHOOSE BETWEEN WAVES)
// ==============================================================================

export const ORBIT_ROUTES: Record<OrbitRouteId, OrbitRouteDef> = {
  standard: {
    id: 'standard',
    title: 'Low-Orbit Patrol',
    tag: 'BALANCED',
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
    color: '#EA580C',
    description: 'High-threat armored drone squadron guaranteeing elevated Rare/Epic chips next wave.',
    scrapBonusPct: 15,
    rareDraftBoost: true,
    solarBoost: false,
  },
  solar_flare: {
    id: 'solar_flare',
    title: 'High-Altitude Solar Flare',
    tag: '2x SOLAR/SHD',
    color: '#0891B2',
    description: 'Intense orbital daylight surge doubling Solar-Beam damage & Shield recharge cadence.',
    scrapBonusPct: 20,
    rareDraftBoost: false,
    solarBoost: true,
  },
};
