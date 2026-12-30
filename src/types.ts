export type ThemeMode = 'light' | 'dark';

export type SynergyTag =
  | 'Rail-Kinetic'
  | 'Solar-Beam'
  | 'Arc-Capacitor'
  | 'Drone-Swarm'
  | 'Cryo-Cool'
  | 'Overclock'
  | 'Ricochet'
  | 'Shield-Pulse';

export type ItemCategory =
  | 'reactor'
  | 'weapon'
  | 'logic'
  | 'capacitor'
  | 'satellite'
  | 'hull'
  | 'relic';

export type ItemRarity = 'common' | 'rare' | 'epic' | 'legendary';

export type Direction = 0 | 1 | 2 | 3; // 0=N, 1=E, 2=S, 3=W

export type WeaponArchetype =
  | 'railgun'
  | 'solar_mirror'
  | 'flak_cannon'
  | 'plasma_torch'
  | 'arc_emitter'
  | 'escort_launcher';

export type LogicBehavior =
  | 'straight'
  | 'splitter_2'
  | 'splitter_3'
  | 'capacitor_bank'
  | 'overclock_amp'
  | 'cryo_heatsink'
  | 'loopback_relay'
  | 'freq_shifter'
  | 'phase_delay'
  | 'ricochet_bus';

export type OrbitRouteId =
  | 'standard'
  | 'asteroid_belt'
  | 'drone_convoy'
  | 'solar_flare'
  | 'salvage_depot'
  | 'overclock_lab';

export interface OrbitRouteDef {
  id: OrbitRouteId;
  title: string;
  tag: string;
  iconTag: string;
  color: string;
  description: string;
  scrapBonusPct: number;
  rareDraftBoost: boolean;
  solarBoost: boolean;
  instantHullHealPct?: number;
  instantBonusScrap?: number;
  grantFreeOverclock?: boolean;
}

export type TechBranchId = 'propulsion' | 'avionics' | 'logistics';

export interface TechNodeDef {
  id: string;
  branch: TechBranchId;
  tier: number; // 1..6
  code: string;
  name: string;
  cost: number;
  requires?: string;
  summary: string;
}

export interface TechBonuses {
  maxHullBonus: number;
  maxShieldBonus: number;
  moveSpeedPct: number;
  interWaveHealPct: number;
  startSurgePct: number;
  reactorRatePct: number;
  heatReductionPct: number;
  weaponDamagePct: number;
  startingScrapBonus: number;
  redlineBonusPct: number;
  freeSocketDrills: number;
  pickupRangeBonusPx: number;
  offlineRateBonus: number;
  benchDiscountPct: number;
  scrapYieldPct: number;
  rareOddsBonusPct: number;
  freeFirstReroll: boolean;
  bossMetaTiBonusPct: number;
}

export interface BossRelicDef {
  id: string;
  code: string;
  name: string;
  description: string;
  iconIndex: number;
}

export interface ItemStats {
  damage?: number;
  pulseRate?: number;        // pulses/sec emitted by reactor
  pulsePower?: number;       // multiplier or additive pulse strength
  chargeNeeded?: number;     // pulses stored in capacitor bank before mega-discharge
  megaMultiplier?: number;   // capacitor discharge power multiplier
  heatDelta?: number;        // +heat generated or -cooling applied
  shieldRestore?: number;    // shield restored per pulse
  maxHull?: number;
  maxShield?: number;
  moveSpeed?: number;        // % bonus
  pickupRange?: number;      // % bonus
  critChance?: number;       // 0..1
  pierce?: number;
  ricochet?: number;
  projectileCount?: number;
  droneCount?: number;
  scrapBonus?: number;       // % titanium scrap bonus
  loopChance?: number;       // 0..1 chance to echo pulse
}

export interface ItemDef {
  id: string;
  code: string;              // aerospace part code e.g. "RC-01", "WP-14"
  name: string;
  category: ItemCategory;
  rarity: ItemRarity;
  tags: SynergyTag[];
  iconIndex: number;         // 0..79 index into Blender-baked atlas_chips.png
  cost: number;              // Titanium Scrap cost in foundry bench
  description: string;
  weaponType?: WeaponArchetype;
  logicType?: LogicBehavior;
  /** Output port directions relative to node facing (0=forward/N, 1=right/E, 2=back/S, 3=left/W) */
  outPorts?: Direction[];
  stats: ItemStats;
}

export interface GridSlotDef {
  x: number;
  y: number;
  kind: 'open' | 'reactor_bay' | 'weapon_hardpoint' | 'blocked';
}

export interface ShipFrameDef {
  id: string;
  name: string;
  designation: string;
  spriteKey: string;
  description: string;
  unlockCost: number;        // 0 for starter ship
  baseHull: number;
  baseShield: number;
  baseSpeed: number;
  gridCols: number;
  gridRows: number;
  layout: GridSlotDef[];
  starterLoadout: { x: number; y: number; itemId: string; rot: Direction }[];
  bonusTag: SynergyTag;
  passiveTitle: string;
  passiveDesc: string;
}

export interface PlacedChip {
  uid: string;
  itemId: string;
  x: number;
  y: number;
  rot: Direction;
  level?: number;            // Chip Fusion level: 1 (default), 2 (+45%), 3 (+95%)
  storedCharge: number;      // for capacitor banks (0..chargeNeeded)
  heatLoad: number;
  lastPulseAt: number;
  pulseCount: number;
}

export interface CircuitPulse {
  id: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number;          // 0..1 along gold conductive bus
  speed: number;             // cells per second
  power: number;             // accumulated damage/effect multiplier
  heat: number;
  isMega: boolean;           // discharged from Capacitor Bank
  isCryo: boolean;
  isOverclock: boolean;
  isRicochet: boolean;
  hops: number;
  color: string;
}

export interface GameSettings {
  theme: ThemeMode;
  sfxEnabled: boolean;
  ambientEnabled: boolean;
  hapticsEnabled: boolean;
  reducedFlash: boolean;
  touchSensitivity: number; // 0.8 .. 1.6 (default 1.15)
  thumbOffset: boolean;     // +28px upward offset so thumb never blocks ship hitbox
}

export interface HullCoatingDef {
  id: string;
  name: string;
  swatch: string;
  tint: [number, number, number];
  unlockHint: string;
  statKey?: keyof LifetimeStats;
  target?: number;
}

export interface OrbitalDilemmaChoice {
  id: string;
  label: string;
  tag: string;
  description: string;
  scrapDelta?: number;
  hullPctDelta?: number;
  grantLabCharge?: number;
  grantSocketDrill?: number;
}

export interface OrbitalDilemmaDef {
  id: string;
  code: string;
  title: string;
  narrative: string;
  choices: OrbitalDilemmaChoice[];
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  patchIndex: number;        // 0..15 in Blender-baked atlas_patches.png
  rewardTitanium: number;
  target: number;
  statKey: keyof LifetimeStats;
}

export interface LifetimeStats {
  runsStarted: number;
  runsWon: number;
  wavesCleared: number;
  bossesDestroyed: number;
  enemiesDestroyed: number;
  asteroidsShattered: number;
  pulsesRouted: number;
  megaDischarges: number;
  titaniumCollected: number;
  highestAscension: number;
  highestEndlessWave: number;
  uniqueItemsDiscovered: number;
}

export type BountyMetric =
  | 'wavesCleared'
  | 'megaDischarges'
  | 'asteroidsShattered'
  | 'bossesDestroyed'
  | 'boostRingsPassed'
  | 'enemiesDestroyed';

export interface BountyDef {
  id: string;
  code: string;
  title: string;
  metric: BountyMetric;
  target: number;
  rewardTitanium: number;
}

export interface ActiveBountyState {
  id: string;
  progress: number;
  claimed: boolean;
}

export interface SaveState {
  version: number;
  checksum: string;
  onboardingComplete: boolean;
  circuitGuideComplete: boolean;
  settings: GameSettings;
  titaniumBank: number;
  unlockedShips: string[];
  selectedShipId: string;
  selectedCoatingId: string;
  selectedAscension: number;       // 1..20
  maxUnlockedAscension: number;    // 1..20
  removeAdsOwned: boolean;
  dailyStreakDay: number;          // 0..6
  lastDailyClaimDate: string;      // YYYY-MM-DD
  lastDailySeedDate: string;       // YYYY-MM-DD
  dailySeedBestWave: number;
  lastActiveTimestamp: number;
  discoveredItemIds: string[];
  claimedAchievements: string[];
  bountyDateCode: string;
  activeBounties: ActiveBountyState[];
  stats: LifetimeStats;
  hangarUpgrades: {
    hullPlating: number;
    reactorOutput: number;
    scrapMagnet: number;
    solarCollector: number;
  };
  unlockedTechNodes: string[];
}

export type GameMode = 'orbit_campaign' | 'daily_seed' | 'endless_orbit' | 'boss_rush';

export interface ActiveRunState {
  mode: GameMode;
  shipId: string;
  ascension: number;
  seed: number;
  wave: number;
  maxWaves: number;
  scrap: number;
  solarCells: number;
  hull: number;
  maxHull: number;
  shield: number;
  maxShield: number;
  placedChips: PlacedChip[];
  cargoChips: string[];
  relicIds: string[];
  bossRelicIds: string[];          // Rule-changing relics earned from Station-Core Bosses
  pendingBossRelicDraft: boolean;  // Triggered right after defeating a Boss wave
  selectedRoute: OrbitRouteId;     // Chosen Orbit Sector modifier for upcoming wave
  routeChoices: OrbitRouteId[];    // 2-3 offered sector routes between waves
  routeHistory: OrbitRouteId[];    // Completed orbit nodes for visual Trajectory Map
  unlockedSlots: string[];         // Drilled-open chassis slots e.g. ["0,0", "4,0"]
  freeSocketDrills: number;        // Available free `#` slot drills from Tech/Lab
  overclockLabCharges: number;     // Available free Lv+1 chip upgrades from Overclock Lab
  pityCounter: number;             // Guaranteed Epic/Legendary pity counter for healthy RNG
  freeRerollUsedWave: number;      // Wave index where Tech free first reroll was used
  shieldRebootUsed: boolean;
  extraDraftUsedWave: number;
  enemiesDefeated: number;
  bossesDefeated: number;
  totalDamageDealt: number;
  damageBySource: Record<string, number>; // Per-weapon DPS breakdown telemetry for Debrief chart!
  boostRingsPassed: number;
  pulsesFired: number;
  megaDischarges: number;
  rerollCost: number;
  draftOffers: string[];
  benchLocked: boolean;
  pendingDilemmaId: string | null;
}
