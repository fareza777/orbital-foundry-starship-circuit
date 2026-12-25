/**
 * Orbital Foundry: Starship Circuit — Master Avionics & Hardware Catalog (252 Unique Items)
 * Exact 7 Category Breakdown:
 *   1. Reactor Cores (14)               — rc_01 .. rc_14
 *   2. Weapon Pods (46)                 — wp_01 .. wp_46
 *   3. Circuit Logic / Routing Nodes (64) — lg_01 .. lg_64
 *   4. Cooling & Shield Capacitors (38) — cp_01 .. cp_38
 *   5. Escort Micro-Satellites (30)     — st_01 .. st_30
 *   6. Hull Plating & Thrusters (28)    — hl_01 .. hl_28
 *   7. Orbital Telemetry Relics (32)    — rl_01 .. rl_32
 * Total = 252 distinct NASA-punk aerospace modules across 8 Synergy Tags.
 */

import type {
  Direction,
  ItemCategory,
  ItemDef,
  ItemRarity,
  ItemStats,
  LogicBehavior,
  SynergyTag,
  WeaponArchetype,
} from '../types';

export interface SynergyTier {
  count: number;
  summary: string;
}

export interface SynergyInfo {
  tag: SynergyTag;
  color: string;
  shortCode: string;
  description: string;
  tiers: SynergyTier[];
}

export const SYNERGY_INFO: Record<SynergyTag, SynergyInfo> = {
  'Rail-Kinetic': {
    tag: 'Rail-Kinetic',
    color: '#0284C7',
    shortCode: 'RLK',
    description: 'Hyper-velocity electromagnetic slugs and kinetic autocannons with armor penetration.',
    tiers: [
      { count: 2, summary: '+18% kinetic damage & +1 pierce' },
      { count: 4, summary: '+40% kinetic damage & shock-ring splash on pierce' },
      { count: 6, summary: '+75% kinetic damage & every 4th slug triggers hyper-rail burst' },
    ],
  },
  'Solar-Beam': {
    tag: 'Solar-Beam',
    color: '#D97706',
    shortCode: 'SLR',
    description: 'Focused parabolic mirror beams and thermal plasma lances powered by orbital sunlight.',
    tiers: [
      { count: 2, summary: '+22% beam width & thermal burn damage' },
      { count: 4, summary: '+48% solar damage & beams refract to nearby targets' },
      { count: 6, summary: '+85% solar damage & Mega-Pulses ignite orbital flare arcs' },
    ],
  },
  'Arc-Capacitor': {
    tag: 'Arc-Capacitor',
    color: '#EAB308',
    shortCode: 'ARC',
    description: 'High-voltage capacitor banks storing consecutive pulses for devastating chain discharges.',
    tiers: [
      { count: 2, summary: 'Capacitor mega-discharges gain +35% power' },
      { count: 4, summary: 'Mega-discharges chain lightning across 3 additional probes' },
      { count: 6, summary: 'Capacitors need 1 fewer pulse (min 2) & +90% arc power' },
    ],
  },
  'Drone-Swarm': {
    tag: 'Drone-Swarm',
    color: '#0D9488',
    shortCode: 'DRN',
    description: 'Autonomous gold-foil escort micro-satellites orbiting the vessel and intercepting threats.',
    tiers: [
      { count: 2, summary: '+25% escort satellite fire cadence' },
      { count: 4, summary: 'All satellites fire synchronized twin laser bolts on Mega-Pulse' },
      { count: 6, summary: '+1 bonus orbital escort satellite & +65% satellite damage' },
    ],
  },
  'Cryo-Cool': {
    tag: 'Cryo-Cool',
    color: '#06B6D4',
    shortCode: 'CRY',
    description: 'Radiator heat-sinks and cryo coolant loops suppressing thermal buildup while slowing foes.',
    tiers: [
      { count: 2, summary: '-30% circuit heat & cryo hits chill rogue drones 20%' },
      { count: 4, summary: 'Chilled targets take +25% bonus kinetic & arc damage' },
      { count: 6, summary: 'Zero thermal throttling & cryo pulses shatter fragile projectiles' },
    ],
  },
  Overclock: {
    tag: 'Overclock',
    color: '#EA580C',
    shortCode: 'OVC',
    description: 'High-frequency voltage amplifiers accelerating bus pulse velocity and reactor cadence.',
    tiers: [
      { count: 2, summary: '+16% reactor pulse rate & bus trace velocity' },
      { count: 4, summary: '+35% pulse rate & +20% critical strike chance' },
      { count: 6, summary: '+60% pulse rate & critical hits echo an auxiliary pulse' },
    ],
  },
  Ricochet: {
    tag: 'Ricochet',
    color: '#4F46E5',
    shortCode: 'RIC',
    description: 'Deflection buses and gyro-stabilized munitions bouncing across asteroid clusters.',
    tiers: [
      { count: 2, summary: 'All projectiles gain +1 orbital ricochet bounce' },
      { count: 4, summary: '+2 ricochets & each bounce gains +18% kinetic velocity' },
      { count: 6, summary: '+4 ricochets & final bounce splits into 2 flak shards' },
    ],
  },
  'Shield-Pulse': {
    tag: 'Shield-Pulse',
    color: '#2563EB',
    shortCode: 'SHD',
    description: 'Sapphire capacitor domes converting routed power pulses into active thermal shielding.',
    tiers: [
      { count: 2, summary: '+25 max thermal shield & +30% pulse shield recharge' },
      { count: 4, summary: 'Full shields vent excess recharge as an orbital shockwave' },
      { count: 6, summary: '+70 max shield & shield break triggers 2.5s cryo invulnerability' },
    ],
  },
};

export const CATEGORY_LABELS: Record<ItemCategory, string> = {
  reactor: 'Reactor Cores',
  weapon: 'Weapon Pods',
  logic: 'Circuit Logic',
  capacitor: 'Cooling & Shield',
  satellite: 'Escort Satellites',
  hull: 'Hull & Thrusters',
  relic: 'Telemetry Relics',
};

// ==============================================================================
// PROCEDURAL-CURATED CATALOG BUILDER (252 DISTINCT HAND-SPECIFIED MODULES)
// ==============================================================================

const ALL_ITEMS: ItemDef[] = [];

function add(item: ItemDef) {
  ALL_ITEMS.push(item);
}

// ------------------------------------------------------------------------------
// 1. REACTOR CORES (14 Items: rc_01 .. rc_14) — Icon Indices 0..9
// ------------------------------------------------------------------------------
const REACTOR_SPECS: Array<[
  string, ItemRarity, SynergyTag[], Direction[], number, number, number, number, string
]> = [
  ['RTG Mk-I Ceramic Core', 'common', ['Overclock'], [0, 1], 1.15, 1.0, 2, 0, 'Standard plutonium-free orbital solar-thermal core emitting steady dual-axis power pulses.'],
  ['Helios-2 Quad Bus Core', 'rare', ['Solar-Beam', 'Overclock'], [0, 1, 2, 3], 0.95, 1.05, 4, 1, 'Four-way radial gold-foil generator feeding all cardinal avionics rails simultaneously.'],
  ['Capacitive Surge Core', 'rare', ['Arc-Capacitor'], [0, 3], 0.85, 1.45, 3, 2, 'High-voltage pulsed alternator tuned for rapid capacitor bank charging.'],
  ['Cryo-Stabilized Pile', 'common', ['Cryo-Cool', 'Shield-Pulse'], [0, 1, 3], 1.05, 0.95, -4, 3, 'Closed-loop liquid helium radiator core that chills adjacent circuit bus traces.'],
  ['Dual-Rail Accelerator Core', 'rare', ['Rail-Kinetic'], [0], 1.45, 1.25, 4, 4, 'Focused single-channel forward discharge reactor built for linear railgun buses.'],
  ['Swarm Telemetry Dynamo', 'rare', ['Drone-Swarm'], [1, 3], 1.25, 1.05, 2, 5, 'Lateral twin-bus power source synchronized to autonomous satellite transponders.'],
  ['Vanguard Overdrive Cell', 'epic', ['Overclock', 'Arc-Capacitor'], [0, 1, 3], 1.55, 1.20, 7, 6, 'High-cadence ceramic induction core pushing rapid pulses at elevated thermal load.'],
  ['Ricochet Phase Alternator', 'epic', ['Ricochet', 'Rail-Kinetic'], [0, 2], 1.30, 1.35, 3, 7, 'Bi-directional spine core emitting alternating fore and aft deflected waveforms.'],
  ['Sapphire Aegis Core', 'epic', ['Shield-Pulse', 'Cryo-Cool'], [0, 1, 2, 3], 1.05, 1.10, -6, 8, 'Reinforced sapphire containment reactor that vents surplus current directly into hull shields.'],
  ['Apogee Solar Concentrator', 'epic', ['Solar-Beam'], [0, 1], 1.25, 1.55, 5, 9, 'Direct orbital sunlight collector channeling intense high-wattage golden pulses.'],
  ['Foundry Master Dynamo', 'legendary', ['Overclock', 'Arc-Capacitor'], [0, 1, 2, 3], 1.50, 1.45, 6, 0, 'Flagship four-channel aerospace super-reactor machined from solid gold-plated titanium.'],
  ['Zero-Kelvin Quantum Cell', 'legendary', ['Cryo-Cool', 'Rail-Kinetic'], [0, 1, 3], 1.40, 1.40, -10, 3, 'Superconducting cryo-bus core operating with zero electrical resistance or heat loss.'],
  ['Orbit-Ring Resonator', 'legendary', ['Drone-Swarm', 'Shield-Pulse'], [0, 1, 2, 3], 1.35, 1.35, -2, 5, 'Harmonic ring-bus emitter amplifying every escort satellite and shield capacitor on board.'],
  ['Hyper-Helios Zenith Core', 'legendary', ['Solar-Beam', 'Ricochet'], [0, 1, 3], 1.45, 1.65, 8, 9, 'Peak-altitude solar collector radiating ultra-dense amber pulses across three bus rails.'],
];

REACTOR_SPECS.forEach((s, i) => {
  const n = String(i + 1).padStart(2, '0');
  const costMap: Record<ItemRarity, number> = { common: 26, rare: 42, epic: 64, legendary: 92 };
  add({
    id: `rc_${n}`,
    code: `RC-${n}`,
    name: s[0],
    category: 'reactor',
    rarity: s[1],
    tags: s[2],
    iconIndex: s[7],
    cost: costMap[s[1]],
    description: s[8],
    outPorts: s[3],
    stats: {
      pulseRate: s[4],
      pulsePower: s[5],
      heatDelta: s[6],
      shieldRestore: s[2].includes('Shield-Pulse') ? 3 : 0,
    },
  });
});

// ------------------------------------------------------------------------------
// 2. WEAPON PODS (46 Items: wp_01 .. wp_46) — Icon Indices 10..29
// ------------------------------------------------------------------------------
interface WeaponTemplate {
  name: string;
  rarity: ItemRarity;
  wtype: WeaponArchetype;
  tags: SynergyTag[];
  dmg: number;
  proj: number;
  pierce: number;
  rico: number;
  heat: number;
  icon: number;
  desc: string;
}

const WEAPON_SPECS: WeaponTemplate[] = [
  // Railguns (12)
  { name: 'EM-10 Linear Railgun', rarity: 'common', wtype: 'railgun', tags: ['Rail-Kinetic'], dmg: 22, proj: 1, pierce: 2, rico: 0, heat: 2, icon: 10, desc: 'Twin brushed-titanium rails accelerating tungsten darts at hyper-velocity on every received pulse.' },
  { name: 'Sabot Needle Launcher', rarity: 'common', wtype: 'railgun', tags: ['Rail-Kinetic', 'Ricochet'], dmg: 18, proj: 1, pierce: 1, rico: 2, heat: 1, icon: 14, desc: 'Lightweight tungsten flechette pod that caroms crisply off iron asteroid facets.' },
  { name: 'Twin-Coil Gauss Pod', rarity: 'rare', wtype: 'railgun', tags: ['Rail-Kinetic', 'Arc-Capacitor'], dmg: 30, proj: 2, pierce: 2, rico: 0, heat: 4, icon: 18, desc: 'Dual copper-wound rails firing parallel hyper-velocity slugs with electromagnetic shock-rings.' },
  { name: 'Cryo-Jacketed Railgun', rarity: 'rare', wtype: 'railgun', tags: ['Rail-Kinetic', 'Cryo-Cool'], dmg: 26, proj: 1, pierce: 3, rico: 0, heat: -2, icon: 22, desc: 'Supercooled barrel rails that vent circuit heat while chilling pierced rogue satellites.' },
  { name: 'Long-Barrel Mass Driver', rarity: 'epic', wtype: 'railgun', tags: ['Rail-Kinetic', 'Overclock'], dmg: 46, proj: 1, pierce: 5, rico: 0, heat: 6, icon: 26, desc: 'Extended orbital breech firing armor-shearing penetrators clear through entire probe columns.' },
  { name: 'Deflector Slug Array', rarity: 'rare', wtype: 'railgun', tags: ['Rail-Kinetic', 'Ricochet'], dmg: 24, proj: 2, pierce: 1, rico: 3, heat: 3, icon: 10, desc: 'Gyro-angled kinetic slugs engineered to ricochet between tightly clustered defense drones.' },
  { name: 'Aegis Counter-Rail', rarity: 'epic', wtype: 'railgun', tags: ['Rail-Kinetic', 'Shield-Pulse'], dmg: 34, proj: 1, pierce: 3, rico: 0, heat: 2, icon: 14, desc: 'Recovers inductive recoil energy into spacecraft thermal shields on every slug fired.' },
  { name: 'Overvolted Tandem Rail', rarity: 'epic', wtype: 'railgun', tags: ['Rail-Kinetic', 'Arc-Capacitor'], dmg: 38, proj: 2, pierce: 3, rico: 1, heat: 7, icon: 18, desc: 'Draws extra charge from Capacitor Mega-Pulses to double muzzle velocity and shock radius.' },
  { name: 'Foundry Siege Lance', rarity: 'legendary', wtype: 'railgun', tags: ['Rail-Kinetic', 'Overclock'], dmg: 72, proj: 1, pierce: 8, rico: 1, heat: 9, icon: 22, desc: 'Capital-grade magnetic slug accelerator capable of cracking Station-Core armor pylons.' },
  { name: 'Tri-Rail Kinetic Volley', rarity: 'legendary', wtype: 'railgun', tags: ['Rail-Kinetic', 'Ricochet'], dmg: 34, proj: 3, pierce: 3, rico: 2, heat: 8, icon: 26, desc: 'Triple parallel titanium rails launching a synchronized fan of ricocheting darts.' },
  { name: 'Micro-Gauss Autocycler', rarity: 'common', wtype: 'railgun', tags: ['Rail-Kinetic', 'Overclock'], dmg: 15, proj: 2, pierce: 1, rico: 0, heat: 2, icon: 10, desc: 'Compact twin-bore pulse railgun optimized for rapid low-power reactor signals.' },
  { name: 'Polarized Slag Cannon', rarity: 'rare', wtype: 'railgun', tags: ['Rail-Kinetic', 'Solar-Beam'], dmg: 32, proj: 1, pierce: 2, rico: 1, heat: 4, icon: 14, desc: 'Superheated titanium dart accelerator leaving glowing thermal trails across vacuum.' },

  // Focused Solar Mirrors & Beams (12)
  { name: 'Helios-1 Mirror Pod', rarity: 'common', wtype: 'solar_mirror', tags: ['Solar-Beam'], dmg: 20, proj: 1, pierce: 4, rico: 0, heat: 2, icon: 11, desc: 'Gold-coated hexagonal mirror concentrating orbital daylight into a crisp coherent beam.' },
  { name: 'Sapphire Prism Emitter', rarity: 'common', wtype: 'solar_mirror', tags: ['Solar-Beam', 'Ricochet'], dmg: 17, proj: 1, pierce: 2, rico: 2, heat: 2, icon: 15, desc: 'Faceted sapphire aperture refracting focused sunbeams across neighboring targets.' },
  { name: 'Twin-Focus Heliostat', rarity: 'rare', wtype: 'solar_mirror', tags: ['Solar-Beam', 'Overclock'], dmg: 22, proj: 2, pierce: 4, rico: 0, heat: 4, icon: 19, desc: 'Articulated twin mirror vanes sweeping dual golden beams along forward vectors.' },
  { name: 'Cryo-Optic Laser Pod', rarity: 'rare', wtype: 'solar_mirror', tags: ['Solar-Beam', 'Cryo-Cool'], dmg: 25, proj: 1, pierce: 5, rico: 0, heat: -3, icon: 23, desc: 'Liquid-cooled optical cavity discharging frigid blue-gold coherent cutting pulses.' },
  { name: 'Capacitive Sun-Lance', rarity: 'epic', wtype: 'solar_mirror', tags: ['Solar-Beam', 'Arc-Capacitor'], dmg: 48, proj: 1, pierce: 7, rico: 0, heat: 6, icon: 27, desc: 'Amplifies capacitor mega-discharges into an incandescent orbital thermal lance.' },
  { name: 'Aegis Photonic Mirror', rarity: 'rare', wtype: 'solar_mirror', tags: ['Solar-Beam', 'Shield-Pulse'], dmg: 24, proj: 1, pierce: 3, rico: 0, heat: 1, icon: 11, desc: 'Photovoltaic collar harvests beam backscatter to reinforce ship thermal shielding.' },
  { name: 'Refractive Tri-Beam', rarity: 'epic', wtype: 'solar_mirror', tags: ['Solar-Beam', 'Ricochet'], dmg: 24, proj: 3, pierce: 3, rico: 2, heat: 5, icon: 15, desc: 'Three-way optical crystal splitting each circuit pulse into a sweeping golden fan.' },
  { name: 'Swarm Relay Beacon', rarity: 'rare', wtype: 'solar_mirror', tags: ['Solar-Beam', 'Drone-Swarm'], dmg: 21, proj: 1, pierce: 4, rico: 0, heat: 2, icon: 19, desc: 'Paints rogue craft with coherent telemetry light, guiding nearby escort satellites.' },
  { name: 'Zenith Parabolic Array', rarity: 'legendary', wtype: 'solar_mirror', tags: ['Solar-Beam', 'Overclock'], dmg: 64, proj: 2, pierce: 9, rico: 1, heat: 8, icon: 23, desc: 'Colossal unfolded gold-foil mirror dish focusing blinding daylight cuts across the arena.' },
  { name: 'Apex Corona Projector', rarity: 'legendary', wtype: 'solar_mirror', tags: ['Solar-Beam', 'Arc-Capacitor'], dmg: 58, proj: 3, pierce: 6, rico: 1, heat: 9, icon: 27, desc: 'Discharges three blazing orbital corona beams with intense mega-pulse scaling.' },
  { name: 'Micro-Heliostat Lens', rarity: 'common', wtype: 'solar_mirror', tags: ['Solar-Beam', 'Cryo-Cool'], dmg: 16, proj: 1, pierce: 3, rico: 0, heat: -1, icon: 11, desc: 'Low-heat sapphire optical pod suitable for tight early-wave wiring chains.' },
  { name: 'Prism Scatter Lens', rarity: 'rare', wtype: 'solar_mirror', tags: ['Solar-Beam', 'Ricochet'], dmg: 19, proj: 2, pierce: 2, rico: 3, heat: 3, icon: 15, desc: 'Deflecting solar beams that rebound cleanly from metallic asteroids into probes.' },

  // Orbital Flak Cannons (11)
  { name: 'Rotary Flak Turret Mk-I', rarity: 'common', wtype: 'flak_cannon', tags: ['Rail-Kinetic', 'Ricochet'], dmg: 11, proj: 3, pierce: 1, rico: 1, heat: 2, icon: 12, desc: 'Triple-barrel ceramic-shrouded autocannon firing wide titanium shrapnel spreads.' },
  { name: 'Asteroid Breaker Flak', rarity: 'common', wtype: 'flak_cannon', tags: ['Rail-Kinetic'], dmg: 14, proj: 3, pierce: 1, rico: 0, heat: 2, icon: 16, desc: 'Heavy kinetic proximity shells calibrated to shatter tumbling iron-nickel rocks.' },
  { name: 'Shrapnel Ricochet Pod', rarity: 'rare', wtype: 'flak_cannon', tags: ['Ricochet'], dmg: 13, proj: 4, pierce: 1, rico: 3, heat: 3, icon: 20, desc: 'Hardened titanium bearings that bounce violently across dense rogue probe formations.' },
  { name: 'Cryo-Pellet Dispenser', rarity: 'rare', wtype: 'flak_cannon', tags: ['Cryo-Cool', 'Ricochet'], dmg: 12, proj: 4, pierce: 1, rico: 2, heat: -3, icon: 24, desc: 'Fires frozen nitrogen kinetic pellets that cool the ship while slowing orbital hazards.' },
  { name: 'Rapid Vulcan Flak-5', rarity: 'epic', wtype: 'flak_cannon', tags: ['Rail-Kinetic', 'Overclock'], dmg: 14, proj: 5, pierce: 2, rico: 1, heat: 6, icon: 28, desc: 'Five-barrel rotary turret saturating the forward flight lane with supersonic flak.' },
  { name: 'Defensive Point-Flak', rarity: 'rare', wtype: 'flak_cannon', tags: ['Shield-Pulse', 'Rail-Kinetic'], dmg: 13, proj: 3, pierce: 1, rico: 1, heat: 1, icon: 12, desc: 'Short-range defensive flak drum that converts muzzle recoil into shield capacitor charge.' },
  { name: 'Capacitor Shrapnel Mortar', rarity: 'epic', wtype: 'flak_cannon', tags: ['Arc-Capacitor', 'Ricochet'], dmg: 19, proj: 5, pierce: 1, rico: 2, heat: 5, icon: 16, desc: 'Electromagnetically accelerated flak burst that explodes into 8 shards on Mega-Pulse.' },
  { name: 'Hive Flak Carrier Pod', rarity: 'rare', wtype: 'flak_cannon', tags: ['Drone-Swarm', 'Ricochet'], dmg: 14, proj: 4, pierce: 1, rico: 2, heat: 3, icon: 20, desc: 'Coordinated proximity shells tuned to strip shields for escort micro-satellites.' },
  { name: 'Orbital Storm Autocannon', rarity: 'legendary', wtype: 'flak_cannon', tags: ['Rail-Kinetic', 'Ricochet'], dmg: 20, proj: 7, pierce: 2, rico: 3, heat: 7, icon: 24, desc: 'Flagship multi-breech aerospace flak battery sweeping seven bouncing tungsten arcs.' },
  { name: 'Supercooled Barrage Pod', rarity: 'epic', wtype: 'flak_cannon', tags: ['Cryo-Cool', 'Overclock'], dmg: 16, proj: 5, pierce: 2, rico: 1, heat: -4, icon: 28, desc: 'High-rate cryo-shrapnel emitter sustaining relentless fire without thermal throttling.' },
  { name: 'Twin-Drum Scrapper', rarity: 'common', wtype: 'flak_cannon', tags: ['Ricochet'], dmg: 12, proj: 3, pierce: 1, rico: 2, heat: 2, icon: 12, desc: 'Compact side-mounted flak pod delivering dependable crowd control in early orbits.' },

  // Plasma Torches & Arc Emitters (11)
  { name: 'Magnetic Plasma Torch', rarity: 'common', wtype: 'plasma_torch', tags: ['Solar-Beam', 'Overclock'], dmg: 24, proj: 1, pierce: 2, rico: 0, heat: 3, icon: 13, desc: 'High-energy magnetic nozzle launching blazing amber plasma bolts across short range.' },
  { name: 'Arc-Capacitor Emitter', rarity: 'common', wtype: 'arc_emitter', tags: ['Arc-Capacitor'], dmg: 21, proj: 1, pierce: 1, rico: 2, heat: 3, icon: 17, desc: 'Discharges crackling electric-gold plasma bolts that jump between adjacent drones.' },
  { name: 'Tesla Coil Projector', rarity: 'rare', wtype: 'arc_emitter', tags: ['Arc-Capacitor', 'Overclock'], dmg: 28, proj: 2, pierce: 2, rico: 2, heat: 5, icon: 21, desc: 'Twin copper-wound arc emitters surging with synchronized golden discharge chains.' },
  { name: 'Cryo-Plasma Lance', rarity: 'rare', wtype: 'plasma_torch', tags: ['Cryo-Cool', 'Arc-Capacitor'], dmg: 27, proj: 1, pierce: 3, rico: 1, heat: -2, icon: 25, desc: 'Magnetic cold-plasma vent chilling enemy guidance circuits while cooling the hull.' },
  { name: 'Shield-Link Arc Pod', rarity: 'rare', wtype: 'arc_emitter', tags: ['Arc-Capacitor', 'Shield-Pulse'], dmg: 25, proj: 2, pierce: 1, rico: 2, heat: 2, icon: 29, desc: 'Routes return current through the hull canopy to restore shield segments on discharge.' },
  { name: 'Foundry Cutter Torch', rarity: 'epic', wtype: 'plasma_torch', tags: ['Solar-Beam', 'Overclock'], dmg: 44, proj: 2, pierce: 4, rico: 0, heat: 6, icon: 13, desc: 'Industrial orbital salvage torch adapted to slice straight through armored mortar barges.' },
  { name: 'High-Voltage Surge Arc', rarity: 'epic', wtype: 'arc_emitter', tags: ['Arc-Capacitor', 'Ricochet'], dmg: 34, proj: 2, pierce: 2, rico: 4, heat: 6, icon: 17, desc: 'Chain-jumping gold lightning projector multiplying damage inside dense orbital swarms.' },
  { name: 'Swarm-Sync Plasma Pod', rarity: 'epic', wtype: 'plasma_torch', tags: ['Drone-Swarm', 'Solar-Beam'], dmg: 32, proj: 2, pierce: 3, rico: 1, heat: 4, icon: 21, desc: 'Transmits thermal lock pulses that cause escort micro-satellites to volley simultaneously.' },
  { name: 'Mega-Arc Railstorm', rarity: 'legendary', wtype: 'arc_emitter', tags: ['Arc-Capacitor', 'Overclock'], dmg: 52, proj: 3, pierce: 3, rico: 4, heat: 8, icon: 25, desc: 'Apex gold-coil discharge array unleashing triple chain-arc bolts on every capacitor burst.' },
  { name: 'Solar-Forge Super Torch', rarity: 'legendary', wtype: 'plasma_torch', tags: ['Solar-Beam', 'Shield-Pulse'], dmg: 60, proj: 2, pierce: 5, rico: 1, heat: 7, icon: 29, desc: 'Blazing twin-nozzle orbital forge lance regenerating thermal shielding with every blast.' },
  { name: 'Pulse-Spark Emitter', rarity: 'common', wtype: 'arc_emitter', tags: ['Arc-Capacitor', 'Shield-Pulse'], dmg: 18, proj: 1, pierce: 1, rico: 1, heat: 2, icon: 17, desc: 'Reliable low-heat electrostatic pod ideal for Capacitor Bank starter wiring.' },
];

WEAPON_SPECS.forEach((w, i) => {
  const n = String(i + 1).padStart(2, '0');
  const costMap: Record<ItemRarity, number> = { common: 24, rare: 40, epic: 62, legendary: 88 };
  add({
    id: `wp_${n}`,
    code: `WP-${n}`,
    name: w.name,
    category: 'weapon',
    rarity: w.rarity,
    tags: w.tags,
    iconIndex: w.icon,
    cost: costMap[w.rarity],
    description: w.desc,
    weaponType: w.wtype,
    outPorts: [0], // passes attenuated signal forward if chained
    stats: {
      damage: w.dmg,
      projectileCount: w.proj,
      pierce: w.pierce,
      ricochet: w.rico,
      heatDelta: w.heat,
      shieldRestore: w.tags.includes('Shield-Pulse') ? 2 : 0,
    },
  });
});

// ------------------------------------------------------------------------------
// 3. CIRCUIT LOGIC & SIGNAL ROUTING NODES (64 Items: lg_01 .. lg_64) — Icons 30..49
// ------------------------------------------------------------------------------
interface LogicSpec {
  name: string;
  rarity: ItemRarity;
  behavior: LogicBehavior;
  ports: Direction[];
  tags: SynergyTag[];
  stats: ItemStats;
  icon: number;
  desc: string;
}

const LOGIC_BASES: Array<{
  prefix: string;
  behavior: LogicBehavior;
  ports: Direction[];
  baseTag: SynergyTag;
  iconBase: number;
  desc: string;
  mkStats: (tier: number) => ItemStats;
}> = [
  {
    prefix: 'Gold Bus Conduit',
    behavior: 'straight',
    ports: [0],
    baseTag: 'Overclock',
    iconBase: 30,
    desc: 'Conductive 24k gold-trace bus bridge accelerating pulses cleanly along the forward axis.',
    mkStats: (t) => ({ pulsePower: 1.08 + t * 0.08, heatDelta: -1 }),
  },
  {
    prefix: 'Twin-Bus T-Splitter',
    behavior: 'splitter_2',
    ports: [3, 1],
    baseTag: 'Arc-Capacitor',
    iconBase: 30,
    desc: 'Forks every incoming power pulse symmetrically into Left and Right conductive rails.',
    mkStats: (t) => ({ pulsePower: 0.72 + t * 0.11, heatDelta: 1 }),
  },
  {
    prefix: 'Forward-Side Splitter',
    behavior: 'splitter_2',
    ports: [0, 1],
    baseTag: 'Rail-Kinetic',
    iconBase: 35,
    desc: 'Splits incoming signal straight ahead and starboard to drive dual weapon wings.',
    mkStats: (t) => ({ pulsePower: 0.74 + t * 0.11, heatDelta: 1 }),
  },
  {
    prefix: 'Tri-Bus Star Splitter',
    behavior: 'splitter_3',
    ports: [0, 1, 3],
    baseTag: 'Drone-Swarm',
    iconBase: 40,
    desc: 'Distributes one reactor pulse across Forward, Port, and Starboard bus lines simultaneously.',
    mkStats: (t) => ({ pulsePower: 0.60 + t * 0.12, heatDelta: 2 }),
  },
  {
    prefix: '3-Pulse Capacitor Bank',
    behavior: 'capacitor_bank',
    ports: [0],
    baseTag: 'Arc-Capacitor',
    iconBase: 31,
    desc: 'Stores 3 consecutive pulses inside stacked gold-foil cells before unleashing 1 Mega-Discharge!',
    mkStats: (t) => ({ chargeNeeded: 3, megaMultiplier: 3.4 + t * 0.55, heatDelta: 2 }),
  },
  {
    prefix: 'Overclock Amplifier',
    behavior: 'overclock_amp',
    ports: [0],
    baseTag: 'Overclock',
    iconBase: 32,
    desc: 'Twin copper induction coils boosting pulse power and critical strike chance at extra heat cost.',
    mkStats: (t) => ({ pulsePower: 1.28 + t * 0.16, critChance: 0.08 + t * 0.05, heatDelta: 3 + t }),
  },
  {
    prefix: 'Cryo Bus Heat-Sink',
    behavior: 'cryo_heatsink',
    ports: [0],
    baseTag: 'Cryo-Cool',
    iconBase: 36,
    desc: 'Machined aluminum radiator chip scrubbing circuit heat and infusing pulses with cryo chill.',
    mkStats: (t) => ({ pulsePower: 1.05 + t * 0.07, heatDelta: -(5 + t * 3) }),
  },
  {
    prefix: 'Loopback Echo Relay',
    behavior: 'loopback_relay',
    ports: [0],
    baseTag: 'Overclock',
    iconBase: 33,
    desc: 'Circular gold relay ring echoing a secondary follow-up pulse down the same trace.',
    mkStats: (t) => ({ pulsePower: 1.0 + t * 0.08, loopChance: 0.30 + t * 0.15, heatDelta: 2 }),
  },
  {
    prefix: 'Frequency Shifter',
    behavior: 'freq_shifter',
    ports: [0, 1],
    baseTag: 'Solar-Beam',
    iconBase: 34,
    desc: 'Sapphire crystal oscillator tuning pulse harmonics to pierce armor and energize shields.',
    mkStats: (t) => ({ pulsePower: 1.15 + t * 0.12, pierce: 1 + Math.floor(t / 2), shieldRestore: 1 + t, heatDelta: 1 }),
  },
  {
    prefix: 'Ricochet Deflector Bus',
    behavior: 'ricochet_bus',
    ports: [0],
    baseTag: 'Ricochet',
    iconBase: 39,
    desc: 'Gyro-coupled routing chip imparting extra orbital ricochet bounces to downstream weapons.',
    mkStats: (t) => ({ pulsePower: 1.08 + t * 0.09, ricochet: 1 + Math.floor(t / 2), heatDelta: 1 }),
  },
  {
    prefix: 'Phase Delay Coupler',
    behavior: 'phase_delay',
    ports: [0, 3],
    baseTag: 'Shield-Pulse',
    iconBase: 44,
    desc: 'Staggers pulse cadence to harmonize capacitor cycles while reinforcing spacecraft shields.',
    mkStats: (t) => ({ pulsePower: 1.18 + t * 0.12, shieldRestore: 2 + t, heatDelta: -1 }),
  },
  {
    prefix: 'Super-Cap 4x Accumulator',
    behavior: 'capacitor_bank',
    ports: [0, 1],
    baseTag: 'Arc-Capacitor',
    iconBase: 41,
    desc: 'Heavy twin-output capacitor bank storing 4 pulses for a colossal twin-lane Mega-Discharge.',
    mkStats: (t) => ({ chargeNeeded: 4, megaMultiplier: 4.5 + t * 0.75, heatDelta: 3 }),
  },
  {
    prefix: 'Corner 90-E Bus Elbow',
    behavior: 'straight',
    ports: [1],
    baseTag: 'Rail-Kinetic',
    iconBase: 45,
    desc: 'Precision 90-degree starboard gold trace elbow turning pulse lines into wing hardpoints.',
    mkStats: (t) => ({ pulsePower: 1.12 + t * 0.10, critChance: 0.05 + t * 0.03, heatDelta: 0 }),
  },
  {
    prefix: 'Corner 90-W Bus Elbow',
    behavior: 'straight',
    ports: [3],
    baseTag: 'Solar-Beam',
    iconBase: 46,
    desc: 'Precision 90-degree port gold trace elbow routing power cleanly across tight chassis bays.',
    mkStats: (t) => ({ pulsePower: 1.12 + t * 0.10, critChance: 0.05 + t * 0.03, heatDelta: 0 }),
  },
  {
    prefix: 'Drone Sync Multiplexer',
    behavior: 'splitter_2',
    ports: [0, 3],
    baseTag: 'Drone-Swarm',
    iconBase: 47,
    desc: 'Splits power forward and port while broadcasting fire-control cues to escort satellites.',
    mkStats: (t) => ({ pulsePower: 0.85 + t * 0.12, droneCount: t >= 2 ? 1 : 0, heatDelta: 1 }),
  },
  {
    prefix: 'Thermal Siphon Relay',
    behavior: 'cryo_heatsink',
    ports: [0, 1],
    baseTag: 'Cryo-Cool',
    iconBase: 48,
    desc: 'Dual-output cryogenic splitter converting excess circuit heat into amplified cold pulses.',
    mkStats: (t) => ({ pulsePower: 0.92 + t * 0.12, heatDelta: -(4 + t * 2) }),
  },
];

const TIER_GRADES: Array<[string, ItemRarity, number, SynergyTag]> = [
  ['Mk-I', 'common', 22, 'Rail-Kinetic'],
  ['Mk-II', 'rare', 38, 'Overclock'],
  ['Mk-III', 'epic', 58, 'Arc-Capacitor'],
  ['Apex', 'legendary', 84, 'Shield-Pulse'],
];

// 16 distinct logic archetypes x 4 engineering grades = EXACTLY 64 Logic/Routing Nodes!
let lgCounter = 0;
LOGIC_BASES.forEach((base, bi) => {
  TIER_GRADES.forEach(([grade, rarity, cost, secondTag], ti) => {
    lgCounter++;
    const n = String(lgCounter).padStart(2, '0');
    const tags: SynergyTag[] = base.baseTag === secondTag ? [base.baseTag] : [base.baseTag, secondTag];
    const spec: LogicSpec = {
      name: `${base.prefix} ${grade}`,
      rarity,
      behavior: base.behavior,
      ports: base.ports,
      tags,
      stats: base.mkStats(ti),
      icon: 30 + ((base.iconBase + ti * 3 + bi) % 20),
      desc: base.desc,
    };
    add({
      id: `lg_${n}`,
      code: `LG-${n}`,
      name: spec.name,
      category: 'logic',
      rarity: spec.rarity,
      tags: spec.tags,
      iconIndex: spec.icon,
      cost,
      description: spec.desc,
      logicType: spec.behavior,
      outPorts: spec.ports,
      stats: spec.stats,
    });
  });
});

// ------------------------------------------------------------------------------
// 4. COOLING & SHIELD CAPACITORS (38 Items: cp_01 .. cp_38) — Icon Indices 50..59
// ------------------------------------------------------------------------------
const CAP_PREFIXES = [
  'Liquid Helium Heat-Sink',
  'Sapphire Aegis Capacitor',
  'Radiator Fin Manifold',
  'Thermal Foil Shield Bank',
  'Cryo-Loop Chiller Pod',
  'Electrostatic Barrier Coil',
  'Zero-G Vapor Heat-Pipe',
  'Pulse-Sync Shield Dome',
  'Sub-Zero Shunt Array',
  'Titanium Radiator Wing',
  'Inductive Shield Buffer',
  'Aero-Gel Thermal Vault',
  'Phase-Change Cryo Cell',
  'Harmonic Barrier Matrix',
  'Deep-Space Radiative Fin',
  'Capacitive Hull Dampener',
  'Nitrogen Coolant Jacket',
  'Aegis Regenerative Core',
  'Foundry Cryo Condenser',
];

const CAP_GRADES: Array<[string, ItemRarity, number, number]> = [
  ['Standard', 'common', 24, 1],
  ['Spec-II', 'rare', 42, 2],
];

// 19 x 2 = 38 distinct Cooling & Shield Capacitors (with epic/legendary promotions on upper indices!)
let cpCounter = 0;
CAP_PREFIXES.forEach((nameBase, idx) => {
  CAP_GRADES.forEach(([suffix, baseRarity, baseCost, tier]) => {
    cpCounter++;
    const n = String(cpCounter).padStart(2, '0');
    const isCryo = idx % 2 === 0;
    const rarity: ItemRarity =
      idx >= 15 && tier === 2 ? 'legendary' : idx >= 11 && tier === 2 ? 'epic' : baseRarity;
    const cost = rarity === 'legendary' ? 82 : rarity === 'epic' ? 58 : baseCost;
    const mult = rarity === 'legendary' ? 2.1 : rarity === 'epic' ? 1.55 : tier === 2 ? 1.25 : 1.0;
    const tags: SynergyTag[] = isCryo
      ? ['Cryo-Cool', idx % 3 === 0 ? 'Shield-Pulse' : 'Overclock']
      : ['Shield-Pulse', idx % 3 === 0 ? 'Arc-Capacitor' : 'Cryo-Cool'];
    add({
      id: `cp_${n}`,
      code: `CP-${n}`,
      name: `${nameBase} ${suffix}`,
      category: 'capacitor',
      rarity,
      tags,
      iconIndex: 50 + ((idx + tier) % 10),
      cost,
      description: isCryo
        ? 'Machined aluminum thermal radiator dissipating bus heat and routing chilled current forward.'
        : 'Sapphire-insulated shield capacitor converting routed circuit pulses into active orbital barrier charge.',
      logicType: isCryo ? 'cryo_heatsink' : 'phase_delay',
      outPorts: [0],
      stats: {
        heatDelta: isCryo ? -Math.round(7 * mult) : -Math.round(2 * mult),
        maxShield: Math.round((isCryo ? 12 : 24) * mult),
        shieldRestore: Math.round((isCryo ? 2 : 5) * mult),
        pulsePower: Number((1.0 + 0.08 * mult).toFixed(2)),
      },
    });
  });
});

// ------------------------------------------------------------------------------
// 5. ESCORT MICRO-SATELLITES (30 Items: st_01 .. st_30) — Icon Indices 60..64
// ------------------------------------------------------------------------------
const SAT_ARCHETYPES: Array<[string, WeaponArchetype, SynergyTag[], string]> = [
  ['Gold-Foil Recon Sat', 'railgun', ['Drone-Swarm', 'Rail-Kinetic'], 'Autonomous orbital micro-satellite firing synchronized kinetic needle bursts.'],
  ['Helio-Wing Escort Sat', 'solar_mirror', ['Drone-Swarm', 'Solar-Beam'], 'Cobalt solar-winged probe projecting precision sunlight beams onto nearby threats.'],
  ['Point-Defense Flak Sat', 'flak_cannon', ['Drone-Swarm', 'Ricochet'], 'Orbiting interceptor cube firing ricocheting tungsten shrapnel at incoming hazards.'],
  ['Arc-Relay Micro-Sat', 'arc_emitter', ['Drone-Swarm', 'Arc-Capacitor'], 'High-voltage relay probe jumping electric-gold arcs across enemy squadrons.'],
  ['Cryo-Chiller Escort Sat', 'plasma_torch', ['Drone-Swarm', 'Cryo-Cool'], 'Sub-zero telemetry satellite chilling rogue defense probes and venting circuit heat.'],
  ['Aegis Picket Satellite', 'railgun', ['Drone-Swarm', 'Shield-Pulse'], 'Defensive escort craft projecting localized shield pulses while suppressing probes.'],
  ['Overclock Swarm Beacon', 'arc_emitter', ['Drone-Swarm', 'Overclock'], 'High-frequency transponder satellite accelerating swarm fire cadence on every pulse.'],
  ['Titanium Salvage Drone', 'flak_cannon', ['Drone-Swarm', 'Ricochet'], 'Autonomous utility satellite extending magnetic titanium scrap capture radius.'],
  ['Orbital Mirror Picket', 'solar_mirror', ['Drone-Swarm', 'Solar-Beam'], 'Twin-sail reflector drone focusing coherent rays along the player flight corridor.'],
  ['Foundry Twin-Pod Drone', 'railgun', ['Drone-Swarm', 'Overclock'], 'Heavy industrial twin-barrel escort satellite engineered for station-core sieges.'],
];

const SAT_TIERS: Array<[string, ItemRarity, number, number]> = [
  ['Mk-I', 'common', 28, 1.0],
  ['Mk-II', 'rare', 48, 1.45],
  ['Prime', 'epic', 72, 2.05],
];

// 10 x 3 = 30 Escort Micro-Satellites (top 4 Prime promoted to Legendary)
let stCounter = 0;
SAT_ARCHETYPES.forEach(([baseName, wtype, tags, desc], idx) => {
  SAT_TIERS.forEach(([tierLabel, baseRarity, baseCost, mult], ti) => {
    stCounter++;
    const n = String(stCounter).padStart(2, '0');
    const rarity: ItemRarity = ti === 2 && idx >= 6 ? 'legendary' : baseRarity;
    const cost = rarity === 'legendary' ? 90 : baseCost;
    add({
      id: `st_${n}`,
      code: `ST-${n}`,
      name: `${baseName} ${tierLabel}`,
      category: 'satellite',
      rarity,
      tags,
      iconIndex: 60 + (idx % 5),
      cost,
      description: desc,
      weaponType: wtype,
      outPorts: [0],
      stats: {
        droneCount: rarity === 'legendary' ? 2 : 1,
        damage: Math.round(14 * mult),
        shieldRestore: tags.includes('Shield-Pulse') ? Math.round(2 * mult) : 0,
        pickupRange: idx === 7 ? Math.round(20 * mult) : 0,
        heatDelta: tags.includes('Cryo-Cool') ? -4 : 1,
      },
    });
  });
});

// ------------------------------------------------------------------------------
// 6. HULL PLATING & RCS THRUSTERS (28 Items: hl_01 .. hl_28) — Icon Indices 65..69
// ------------------------------------------------------------------------------
const HULL_SPECS: Array<[string, boolean, SynergyTag[], string]> = [
  ['Ceramic Thermal Tile Plate', true, ['Shield-Pulse'], 'Matte white heat-shield tile array reinforcing maximum hull integrity.'],
  ['Cold-Gas RCS Thruster Quad', false, ['Overclock'], 'Precision pneumatic maneuvering nozzles sharpening 1-thumb orbital agility.'],
  ['Crinkled Gold MLI Blanket', true, ['Solar-Beam', 'Shield-Pulse'], 'Multi-layer gold Kapton insulation deflecting solar heat and reinforcing hull.'],
  ['Ion Vernier Stabilizer', false, ['Ricochet', 'Overclock'], 'Micro-thrust attitude control boosting evasion speed and magnetic scrap capture.'],
  ['Titanium Honeycomb Bulkhead', true, ['Rail-Kinetic'], 'Machined hexagonal aerospace frame absorbing heavy asteroid impacts.'],
  ['Cryo-Vented RCS Pack', false, ['Cryo-Cool'], 'Chilled nitrogen maneuvering jets reducing shipwide thermal circuit buildup.'],
  ['Composite Sapphire Canopy', true, ['Shield-Pulse', 'Arc-Capacitor'], 'Reinforced optical hull plating increasing both hull armor and thermal shields.'],
  ['Magnetic Salvage Scoop', false, ['Drone-Swarm'], 'Electromagnetic hull collar pulling orbital titanium scrap from greater range.'],
  ['Ablative Re-Entry Shroud', true, ['Solar-Beam', 'Cryo-Cool'], 'High-altitude ceramic shielding built to survive intense boss beam sweeps.'],
  ['Vector-Thrust Bell Nozzle', false, ['Overclock', 'Rail-Kinetic'], 'Gimbaled main engine bell elevating flight speed and critical targeting steadiness.'],
  ['Capacitive Armor Skin', true, ['Arc-Capacitor', 'Shield-Pulse'], 'Conductive outer plating channeling stray electrical charge into shield banks.'],
  ['Gyro-Balanced Wing Spar', false, ['Ricochet'], 'Brushed titanium structural spar sharpening bank response and weapon deflection.'],
  ['Foundry Heavy Keel', true, ['Rail-Kinetic', 'Shield-Pulse'], 'Industrial orbital girder providing massive structural durability for siege craft.'],
  ['Super-Cold RCS Manifold', false, ['Cryo-Cool', 'Overclock'], 'Twin-valve cryogenic thruster array combining peak speed with active heat sinking.'],
];

// 14 x 2 = 28 Hull Plating & Thrusters
let hlCounter = 0;
HULL_SPECS.forEach(([baseName, isArmor, tags, desc], idx) => {
  (['Mk-I', 'Spec-II'] as const).forEach((grade, ti) => {
    hlCounter++;
    const n = String(hlCounter).padStart(2, '0');
    const rarity: ItemRarity =
      ti === 1 && idx >= 11 ? 'legendary' : ti === 1 && idx >= 7 ? 'epic' : ti === 1 ? 'rare' : 'common';
    const cost = rarity === 'legendary' ? 84 : rarity === 'epic' ? 58 : rarity === 'rare' ? 38 : 22;
    const mult = rarity === 'legendary' ? 2.1 : rarity === 'epic' ? 1.55 : rarity === 'rare' ? 1.25 : 1.0;
    add({
      id: `hl_${n}`,
      code: `HL-${n}`,
      name: `${baseName} ${grade}`,
      category: 'hull',
      rarity,
      tags,
      iconIndex: 65 + (idx % 5),
      cost,
      description: desc,
      outPorts: [0],
      stats: {
        maxHull: isArmor ? Math.round(28 * mult) : Math.round(10 * mult),
        maxShield: tags.includes('Shield-Pulse') ? Math.round(16 * mult) : 0,
        moveSpeed: isArmor ? 0 : Math.round(9 * mult),
        pickupRange: idx === 7 || idx === 3 ? Math.round(22 * mult) : 0,
        heatDelta: tags.includes('Cryo-Cool') ? -Math.round(5 * mult) : 0,
        pulsePower: Number((1.0 + 0.05 * mult).toFixed(2)),
      },
    });
  });
});

// ------------------------------------------------------------------------------
// 7. ORBITAL TELEMETRY RELICS (32 Items: rl_01 .. rl_32) — Icon Indices 70..79
// ------------------------------------------------------------------------------
const RELIC_SPECS: Array<[string, ItemRarity, SynergyTag[], ItemStats, string]> = [
  ['Precision Gyro Flywheel', 'common', ['Ricochet'], { ricochet: 1, moveSpeed: 6 }, 'Spin-stabilized titanium flywheel granting +1 projectile ricochet and steadier steering.'],
  ['Star-Tracker Sapphire Prism', 'common', ['Solar-Beam'], { critChance: 0.08, pulsePower: 1.08 }, 'Optical celestial navigation prism aligning weapon pods for higher critical accuracy.'],
  ['Atomic Clock Cavity', 'rare', ['Overclock'], { pulseRate: 0.18, critChance: 0.06 }, 'Rubidium-stabilized timing reference accelerating every reactor pulse cycle by 18%.'],
  ['Deep-Space Telemetry Dish', 'common', ['Drone-Swarm'], { pickupRange: 28, scrapBonus: 12 }, 'Parabolic salvage scanner locating extra titanium scrap across orbital debris fields.'],
  ['Gold Magnetometer Boom', 'common', ['Arc-Capacitor'], { megaMultiplier: 0.45, maxShield: 12 }, 'Magnetic field probe intensifying capacitor mega-discharges and shield containment.'],
  ['Cryo-Dewar Reference Cell', 'rare', ['Cryo-Cool'], { heatDelta: -10, maxShield: 16 }, 'Vacuum-insulated cryogenic flask permanently lowering shipwide circuit thermal load.'],
  ['Apogee Flight Recorder', 'common', ['Rail-Kinetic'], { damage: 6, pierce: 1 }, 'Hardened black-box telemetry unit calibrating electromagnetic rails for +1 pierce.'],
  ['Solar Albedo Photometer', 'rare', ['Solar-Beam'], { damage: 10, scrapBonus: 14 }, 'Measures sunlit cloud reflection to boost solar beam potency and scrap yield.'],
  ['Harmonic Bus Calibrator', 'epic', ['Overclock', 'Arc-Capacitor'], { pulseRate: 0.25, megaMultiplier: 0.65 }, 'Eliminates bus phase drift across every installed capacitor and overclock chip.'],
  ['Orbital Horizon Sextant', 'common', ['Rail-Kinetic', 'Ricochet'], { critChance: 0.09, ricochet: 1 }, 'Mechanical optical sextant elevating long-range precision and deflection trajectories.'],
  ['Foundry Salvage Charter', 'rare', ['Drone-Swarm'], { scrapBonus: 25, pickupRange: 30 }, 'Automated refinery manifest awarding +25% bonus Titanium Scrap from every wreck.'],
  ['Kapton Heat Blanket Roll', 'common', ['Shield-Pulse'], { maxHull: 22, maxShield: 18 }, 'Spare aerospace gold thermal wrap reinforcing hull and thermal barrier reserves.'],
  ['Superconducting Bus Pin', 'epic', ['Arc-Capacitor', 'Cryo-Cool'], { heatDelta: -12, pulsePower: 1.18 }, 'Zero-loss gold contact pin amplifying every signal transiting the internal avionics grid.'],
  ['Autonomous Docking Beacon', 'rare', ['Drone-Swarm', 'Shield-Pulse'], { droneCount: 1, shieldRestore: 3 }, 'Deploys an extra autonomous picket satellite and synchronizes shield recharge pulses.'],
  ['Tungsten Penetrator Gauge', 'rare', ['Rail-Kinetic'], { pierce: 2, damage: 9 }, 'Precision bore gauge upgrading all kinetic slugs with +2 target penetration.'],
  ['Ceramic Kiln Sealant', 'common', ['Shield-Pulse'], { maxHull: 30, shieldRestore: 2 }, 'High-temperature adhesive reinforcing hull plates between escalating orbital waves.'],
  ['Lagrange Relay Transponder', 'epic', ['Drone-Swarm', 'Overclock'], { pulseRate: 0.22, droneCount: 1 }, 'High-orbit timing relay deploying a bonus micro-satellite and boosting pulse cadence.'],
  ['Refractive Quartz Lens', 'rare', ['Solar-Beam', 'Ricochet'], { ricochet: 2, critChance: 0.08 }, 'Splits grazing impacts into two high-angle orbital ricochets.'],
  ['Electromagnetic Flux Ring', 'epic', ['Arc-Capacitor', 'Rail-Kinetic'], { damage: 14, megaMultiplier: 0.80 }, 'External field collar magnifying kinetic and mega-capacitor discharges alike.'],
  ['Cryo-Radiator Louver Set', 'rare', ['Cryo-Cool', 'Shield-Pulse'], { heatDelta: -14, maxShield: 24 }, 'Automated radiator vanes opening under load to keep shields and circuits frosty.'],
  ['Micro-Gravity Ballast Core', 'common', ['Overclock'], { moveSpeed: 12, pickupRange: 18 }, 'Balanced center-of-mass core making 1-thumb orbital dodging crisp and effortless.'],
  ['Gold-Plated Bus Backplane', 'legendary', ['Overclock', 'Arc-Capacitor'], { pulseRate: 0.30, pulsePower: 1.25, megaMultiplier: 0.90 }, 'Master-grade aerospace backplane supercharging every circuit pulse shipwide.'],
  ['Helios Corona Filter', 'epic', ['Solar-Beam', 'Cryo-Cool'], { damage: 16, heatDelta: -8, pierce: 2 }, 'Sapphire optical bandpass filter sharpening solar beams while shedding waste heat.'],
  ['Kinetic Recoil Damper', 'rare', ['Rail-Kinetic', 'Overclock'], { pulseRate: 0.14, damage: 10 }, 'Hydraulic titanium recoil buffer letting railguns cycle significantly faster.'],
  ['Aegis Capacitor Overdrive', 'epic', ['Shield-Pulse', 'Arc-Capacitor'], { maxShield: 42, shieldRestore: 5 }, 'Converts every orbital wave transition into fortified sapphire thermal barriers.'],
  ['Swarm Formation Matrix', 'epic', ['Drone-Swarm', 'Ricochet'], { droneCount: 1, ricochet: 1, damage: 10 }, 'Coordinates orbiting satellites into interlocking crossfire arcs.'],
  ['Zero-Drag RCS Regulating Valve', 'rare', ['Overclock', 'Cryo-Cool'], { moveSpeed: 15, heatDelta: -6 }, 'Precision manifold delivering instant lateral thrust response in dense bullet lanes.'],
  ['Titanium Assay Spectrometer', 'common', ['Solar-Beam'], { scrapBonus: 18, maxHull: 16 }, 'Identifies rich iron-nickel meteorite cores for +18% bonus Titanium salvage.'],
  ['Foundry Director Master Key', 'legendary', ['Rail-Kinetic', 'Solar-Beam'], { damage: 22, pierce: 2, critChance: 0.15 }, 'Ceremonial machined titanium engineering key unlocking maximum orbital weapon tolerances.'],
  ['Sub-Zero Superconductor Coil', 'legendary', ['Cryo-Cool', 'Shield-Pulse'], { heatDelta: -20, maxShield: 50, shieldRestore: 6 }, 'Liquid-cryo loop guaranteeing ice-cold circuit operation and rapid shield regeneration.'],
  ['Perpetual Loop Resonator', 'legendary', ['Overclock', 'Ricochet'], { loopChance: 0.25, ricochet: 2, pulseRate: 0.22 }, 'Induces self-sustaining resonant echoes across all internal circuit traces.'],
  ['Apex Orbital Telemetry Core', 'legendary', ['Drone-Swarm', 'Arc-Capacitor'], { droneCount: 2, megaMultiplier: 1.10, scrapBonus: 30 }, 'Flagship deep-orbit computer deploying two escort satellites and doubling salvage yield.'],
];

RELIC_SPECS.forEach((r, i) => {
  const n = String(i + 1).padStart(2, '0');
  const costMap: Record<ItemRarity, number> = { common: 30, rare: 48, epic: 72, legendary: 98 };
  add({
    id: `rl_${n}`,
    code: `RL-${n}`,
    name: r[0],
    category: 'relic',
    rarity: r[1],
    tags: r[2],
    iconIndex: 70 + (i % 10),
    cost: costMap[r[1]],
    description: r[4],
    stats: r[3],
  });
});

export const ITEMS_CATALOG: readonly ItemDef[] = ALL_ITEMS;

export const ITEMS_BY_ID: Record<string, ItemDef> = Object.fromEntries(
  ITEMS_CATALOG.map((item) => [item.id, item])
);

export function getItemsByCategory(cat: ItemCategory): ItemDef[] {
  return ITEMS_CATALOG.filter((i) => i.category === cat);
}

export function getCatalogCounts(): Record<ItemCategory | 'total', number> {
  const counts: Record<ItemCategory | 'total', number> = {
    reactor: 0,
    weapon: 0,
    logic: 0,
    capacitor: 0,
    satellite: 0,
    hull: 0,
    relic: 0,
    total: ITEMS_CATALOG.length,
  };
  for (const item of ITEMS_CATALOG) {
    counts[item.category]++;
  }
  return counts;
}
