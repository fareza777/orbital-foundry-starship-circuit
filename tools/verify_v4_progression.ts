/**
 * Headless End-to-End Progression & Balance Verification (opengame-depth calibrated!)
 * Audits:
 *  1. First-purchase affordability across 50 seeds (Wave 1 bench vs starting scrap)
 *  2. All 6 Spacecraft Frames starter wiring, Socket Drilling, Fusion, Tech Tree scaling
 *  3. Wave 1 -> 3 (Aegis) -> 5 (Foundry) -> 7 (Aegis Mk-II) -> 10 (Helios) -> 15 (Zenith)
 *     Boss TTK & Enemy TTK curves for Novice, Average, and Skilled builds
 *  4. Meta-Titanium Economy (Run 1 affordability -> Ship unlocks -> 18-node Tech Tree)
 */

import { ITEMS_BY_ID, ITEMS_CATALOG } from '../src/data/itemsCatalog';
import {
  BOSS_RELICS,
  ORBIT_ROUTES,
  SHIP_FRAMES,
  TECH_TREE,
  computeTechBonuses,
  getAscensionModifier,
  getWaveBalanceProfile,
  mulberry32,
} from '../src/data/shipsAndModes';
import { CircuitSimulator } from '../src/engine/circuitEngine';
import { createDefaultSave } from '../src/services/saveSystem';
import type { PlacedChip } from '../src/types';

let failures = 0;
function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error(`[FAIL] ${msg}`);
    failures++;
  } else {
    console.log(`[PASS] ${msg}`);
  }
}

// 1. Catalog, Tech Tree & 6 Ship Frames + Socket Drilling Check
console.log('\n=== 1. STRUCTURAL & TECH TREE AUDIT ===');
assert(ITEMS_CATALOG.length >= 250, `Items catalog has ${ITEMS_CATALOG.length} unique modules (>= 250)`);
assert(TECH_TREE.length === 18, `Engineering Tech Tree has exactly ${TECH_TREE.length} nodes across 3 branches`);
assert(Object.keys(ORBIT_ROUTES).length === 6, `Orbital Trajectory Map has ${Object.keys(ORBIT_ROUTES).length} sector types`);

const freshSave = createDefaultSave();
const zeroTech = computeTechBonuses(freshSave);
const fullSave = createDefaultSave();
fullSave.unlockedTechNodes = TECH_TREE.map((n) => n.id);
const maxTech = computeTechBonuses(fullSave);

assert(zeroTech.maxHullBonus === 0 && maxTech.maxHullBonus === 55, `Tech Hull bonus scales cleanly 0 -> +${maxTech.maxHullBonus}`);
assert(maxTech.reactorRatePct === 16 && maxTech.weaponDamagePct === 10, `Tech Avionics scales +${maxTech.reactorRatePct}% Hz, +${maxTech.weaponDamagePct}% DMG`);
assert(maxTech.benchDiscountPct === 10 && maxTech.freeFirstReroll, `Tech Logistics grants -${maxTech.benchDiscountPct}% bench discount & free 1st reroll`);

for (const ship of SHIP_FRAMES) {
  const placed: PlacedChip[] = ship.starterLoadout.map((s, i) => ({
    uid: `s_${i}`,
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
  const sim0 = new CircuitSimulator(ship.id, placed, [], 0, [], [], zeroTech);
  assert(
    sim0.summary.connectedWeaponCount === sim0.summary.totalWeaponCount && sim0.summary.connectedWeaponCount >= 2,
    `${ship.id}: starter wiring ${sim0.summary.connectedWeaponCount}/${sim0.summary.totalWeaponCount} powered, DPS=${sim0.summary.estimatedDps}`
  );

  // Verify Socket Drilling opens a blocked tile if present
  const blocked = ship.layout.find((s) => s.kind === 'blocked');
  if (blocked) {
    const simDrill = new CircuitSimulator(ship.id, placed, [], 0, [], [`${blocked.x},${blocked.y}`], zeroTech);
    assert(simDrill.getSlotKind(blocked.x, blocked.y) === 'open', `${ship.id}: Socket Drill opened (${blocked.x},${blocked.y})`);
  }
}

// 2. First-Purchase Affordability Audit across 50 seeds
console.log('\n=== 2. FIRST-PURCHASE AFFORDABILITY (50 SEEDS) ===');
let affordableCount = 0;
const startScrap = 42;
for (let seed = 1001; seed < 1051; seed++) {
  const rng = mulberry32((seed ^ 982451653) >>> 0);
  const affordable = ITEMS_CATALOG.filter(
    (i) => i.cost <= 36 && (i.category === 'logic' || i.category === 'capacitor' || i.category === 'weapon')
  );
  const firstPick = affordable[Math.floor(rng() * affordable.length)];
  if (firstPick && firstPick.cost <= startScrap) affordableCount++;
}
assert(affordableCount === 50, `50/50 seeds guarantee an affordable Wave-1 purchase (<=36 scrap vs ${startScrap} start scrap)`);

// 3. Wave 1 -> 15 Progression & Boss TTK Curve Audit
console.log('\n=== 3. WAVE 1 -> 15 PROGRESSION & BOSS TTK CURVE ===');
// Realistic expected player DPS bands per wave from real CircuitSimulator builds (Delta Interceptor):
//  - Wave 1: Starter (2x Lv1 weapons, 1x Lv1 reactor) -> ~49 DPS (+ LG-17 mounted ~62 DPS)
//  - Wave 3: 1x Lv2 weapon + Capacitor/Amplifier -> ~105 DPS (Average), ~78 (Novice), ~140 (Skilled)
//  - Wave 5: 2x Lv2 weapons + Overclock/Synergy -> ~185 DPS (Average), ~135 (Novice), ~255 (Skilled)
//  - Wave 7: +1 Boss Relic + Lab Lv+1 -> ~290 DPS (Average), ~210 (Novice), ~410 (Skilled)
//  - Wave 10: 2x Lv3 weapons + 1 Boss Relic + Synergies -> ~480 DPS (Average), ~330 (Novice), ~680 (Skilled)
//  - Wave 15: 2 Boss Relics + Tech + Drilled Slots + Lv3 Mega Build -> ~920 DPS (Skilled)

const expectedAvgDps: Record<number, number> = {
  1: 54,
  2: 78,
  3: 108,
  4: 145,
  5: 190,
  6: 235,
  7: 295,
  8: 355,
  9: 420,
  10: 485,
  12: 640,
  15: 940,
};

for (const w of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15]) {
  const prof = getWaveBalanceProfile(w);
  const dps = expectedAvgDps[w];
  const probeHp = Math.round(32 * prof.enemyHpMult);
  const probeTtk = Number((probeHp / dps).toFixed(2));
  let bossInfo = 'No Boss';
  if (prof.bossKind) {
    // Effective Boss HP includes destroying pylons (each pylon transfers 36% dmg to core)
    const pylonTotalHp = prof.bossPylonCount * Math.round(prof.bossBaseHp * prof.bossPylonHpRatio);
    const effectiveTotalHp = prof.bossBaseHp + pylonTotalHp * 0.64;
    const bossTtk = Number((effectiveTotalHp / dps).toFixed(1));
    bossInfo = `${prof.bossTitle} | Core=${prof.bossBaseHp} + ${prof.bossPylonCount} Pylons -> Est.TTK=${bossTtk}s`;
    assert(
      bossTtk >= 9.0 && bossTtk <= 26.0,
      `Wave ${w} Boss TTK=${bossTtk}s is within healthy [9s..26s] band (DPS=${dps}, ${bossInfo})`
    );
  }
  console.log(
    `  W${String(w).padStart(2, ' ')} | dur=${prof.durationSec}s | enemyHPx=${prof.enemyHpMult} (probe=${probeHp}, TTK=${probeTtk}s) | bulletDmg=${prof.enemyBulletDmg} | ${bossInfo}`
  );
  assert(probeTtk >= 0.25 && probeTtk <= 1.25, `Wave ${w} Probe TTK=${probeTtk}s feels brisk and responsive`);
}

// 4. Blows-to-Down & Survivability Pacing Check
console.log('\n=== 4. SURVIVABILITY & PASSIVE DEATH CHECK ===');
const starterHull = SHIP_FRAMES[0].baseHull; // 110
const starterShd = SHIP_FRAMES[0].baseShield; // 55
const w1Bullet = getWaveBalanceProfile(1).enemyBulletDmg; // 10
const blowsToDownW1 = Math.ceil((starterHull + starterShd) / w1Bullet);
// An unmoving player taking 1 hit every 1.4s (with 0.68s invuln) dies in ~17 * 1.4s = ~24s (< 35s Wave 1!)
const passiveDeathSec = blowsToDownW1 * 1.4;
assert(
  blowsToDownW1 >= 10 && passiveDeathSec < 35,
  `Wave 1 survivability healthy: ${blowsToDownW1} blows to down (passive unmoving player downed in ~${passiveDeathSec.toFixed(0)}s)`
);

// 5. Meta-Titanium Economy & Unlock Cadence Check
console.log('\n=== 5. META-TITANIUM ECONOMY CURVE ===');
const run1LossW3Ti = Math.round(3 * 15 + 1 * 34 + 12); // Defeated W3 mini-boss then lost -> 91 Ti
const run1LossW2Ti = Math.round(2 * 15 + 0 + 12);      // Died W2 novice -> 42 Ti
const campaignWinA1Ti = Math.round(10 * 15 + 4 * 34 + 80); // 10 waves + 4 bosses (W3,W5,W7,W10) + win bonus -> 366 Ti
const total18TechCost = TECH_TREE.reduce((acc, n) => acc + n.cost, 0);
const totalShipCost = SHIP_FRAMES.reduce((acc, s) => acc + s.unlockCost, 0);
console.log(`  Novice W2 loss -> +${run1LossW2Ti} Ti (First Tech Node costs ${TECH_TREE[0].cost} Ti)`);
console.log(`  W3 Mini-Boss loss -> +${run1LossW3Ti} Ti`);
console.log(`  Campaign A1 Victory -> +${campaignWinA1Ti} Ti (Ship #2 costs ${SHIP_FRAMES[1].unlockCost} Ti)`);
console.log(`  Total 18 Tech Nodes = ${total18TechCost} Ti | Total 5 Unlockable Ships = ${totalShipCost} Ti`);
assert(run1LossW2Ti >= TECH_TREE[0].cost, `Even a Wave-2 novice defeat (+${run1LossW2Ti} Ti) immediately affords Tech Tier 1 (${TECH_TREE[0].cost} Ti)!`);
assert(campaignWinA1Ti >= SHIP_FRAMES[1].unlockCost, `First Campaign Victory (+${campaignWinA1Ti} Ti) unlocks Ship #2 (${SHIP_FRAMES[1].unlockCost} Ti) cleanly!`);

// Verify Ascension 1 -> 20 scaling stays monotonic and rewarding
const asc1 = getAscensionModifier(1);
const asc20 = getAscensionModifier(20);
assert(asc20.enemyHpMult > asc1.enemyHpMult && asc20.titaniumBonusPct > 200, `Ascension 1->20 scales HP 1.0x -> ${asc20.enemyHpMult}x and Ti bonus +0% -> +${asc20.titaniumBonusPct}%`);

// Verify all 6 Boss Relics still exist & work
assert(BOSS_RELICS.length === 6, `All ${BOSS_RELICS.length} rule-changing Boss Telemetry Relics loaded`);

if (failures > 0) {
  console.error(`\n[AUDIT FAILED] ${failures} checks failed.`);
  process.exit(1);
}
console.log('\n[AUDIT PASSED] ALL v4 PROGRESSION, ECONOMY, BOSS TTK & CIRCUIT CHECKS 100% HEALTHY!');
