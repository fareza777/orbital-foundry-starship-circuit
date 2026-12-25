/**
 * Shareable "Starship Blueprint Card" PNG Generator (720x960 NASA-Punk Telemetry Schematic)
 * Renders an authentic aerospace mission schematic featuring the player's spacecraft sprite,
 * 5x5 internal circuit wiring grid with gold bus traces, active Synergy badges, DPS,
 * Wave Reached, Boss Relics, and F7 Developer badge — ready for Android Share Sheet / Download!
 */

import { ITEMS_BY_ID, SYNERGY_INFO } from '../data/itemsCatalog';
import { BOSS_RELICS_BY_ID, SHIPS_BY_ID } from '../data/shipsAndModes';
import { CircuitSimulator, getWorldOutPorts } from '../engine/circuitEngine';
import { pbrRenderer } from '../engine/webglRenderer';
import type { PlacedChip } from '../types';

const DIR_DX = [0, 1, 0, -1];
const DIR_DY = [-1, 0, 1, 0];

export interface BlueprintSnapshot {
  shipId: string;
  outcome: 'victory' | 'defeat';
  waveReached: number;
  ascension: number;
  pulsesRouted: number;
  megaDischarges: number;
  placedChips: PlacedChip[];
  relicIds: string[];
  bossRelicIds: string[];
}

export async function generateBlueprintCardBlob(snap: BlueprintSnapshot): Promise<Blob | null> {
  const w = 720;
  const h = 960;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;

  const ship = SHIPS_BY_ID[snap.shipId] || SHIPS_BY_ID.delta_interceptor;
  const sim = new CircuitSimulator(snap.shipId, snap.placedChips, snap.relicIds, 0, snap.bossRelicIds);

  // 1. Deep Aerospace Blueprint Background
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#091529');
  grad.addColorStop(0.55, '#0F2240');
  grad.addColorStop(1, '#08111F');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Precision blueprint engineering grid lines
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 36; x < w; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 36; y < h; y += 36) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Outer machined gold/titanium frame border
  ctx.strokeStyle = '#F5BA36';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, w - 40, h - 40);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(30, 30, w - 60, h - 60);

  // 2. Header Telemetry Banner
  ctx.fillStyle = '#F5BA36';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillText(`ORBITAL FOUNDRY // STARSHIP BLUEPRINT // ASCENSION A-${snap.ascension}`, 48, 72);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 40px "Chakra Petch", sans-serif';
  ctx.fillText(ship.name.toUpperCase(), 48, 120);

  ctx.fillStyle = snap.outcome === 'victory' ? '#38BDF8' : '#FB923C';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillText(
    `${snap.outcome === 'victory' ? '★ ORBIT SECURED' : 'ORBITAL RECOVERY'}  •  WAVE ${snap.waveReached}  •  EST. ${sim.summary.estimatedDps} DPS`,
    48,
    154
  );

  // 3. Ship Sprite + Key Stats Row
  const shipImg = pbrRenderer.getSpriteImage(ship.spriteKey);
  ctx.fillStyle = 'rgba(7, 15, 30, 0.85)';
  ctx.fillRect(48, 178, 196, 196);
  ctx.strokeStyle = 'rgba(245, 186, 54, 0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 178, 196, 196);
  if (shipImg && shipImg.complete && shipImg.naturalWidth > 0) {
    ctx.drawImage(shipImg, 62, 192, 168, 168);
  }

  const statBoxes = [
    ['ESTIMATED DPS', `${sim.summary.estimatedDps}`],
    ['PULSES ROUTED', `${snap.pulsesRouted}`],
    ['MEGA DISCHARGES', `${snap.megaDischarges}`],
    ['WEAPONS ONLINE', `${sim.summary.connectedWeaponCount}/${sim.summary.totalWeaponCount}`],
  ];
  statBoxes.forEach(([label, val], idx) => {
    const bx = 264 + (idx % 2) * 210;
    const by = 178 + Math.floor(idx / 2) * 102;
    ctx.fillStyle = 'rgba(16, 32, 56, 0.9)';
    ctx.fillRect(bx, by, 196, 90);
    ctx.strokeStyle = 'rgba(148, 197, 255, 0.28)';
    ctx.strokeRect(bx, by, 196, 90);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText(label, bx + 14, by + 30);
    ctx.fillStyle = idx === 0 || idx === 2 ? '#FDE047' : '#FFFFFF';
    ctx.font = '700 30px "Chakra Petch", sans-serif';
    ctx.fillText(val, bx + 14, by + 70);
  });

  // 4. 5x5 Internal Circuit Wiring Schematic Diagram!
  const gridSize = 370;
  const gx = (w - gridSize) * 0.5;
  const gy = 402;
  const cell = gridSize / 5;

  ctx.fillStyle = '#081120';
  ctx.fillRect(gx - 12, gy - 12, gridSize + 24, gridSize + 24);
  ctx.strokeStyle = 'rgba(245, 186, 54, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(gx - 12, gy - 12, gridSize + 24, gridSize + 24);

  for (const slot of ship.layout) {
    if (slot.kind === 'blocked') continue;
    const sx = gx + slot.x * cell + 4;
    const sy = gy + slot.y * cell + 4;
    ctx.fillStyle = slot.kind === 'reactor_bay' ? '#2C220D' : slot.kind === 'weapon_hardpoint' ? '#2B170F' : '#11263B';
    ctx.fillRect(sx, sy, cell - 8, cell - 8);
    ctx.strokeStyle = slot.kind === 'reactor_bay' ? '#F59E0B' : slot.kind === 'weapon_hardpoint' ? '#EA580C' : '#334E68';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sx, sy, cell - 8, cell - 8);

    const chip = snap.placedChips.find((c) => c.x === slot.x && c.y === slot.y);
    if (chip) {
      const def = ITEMS_BY_ID[chip.itemId];
      ctx.fillStyle =
        def?.category === 'reactor'
          ? '#F59E0B'
          : def?.category === 'weapon'
            ? '#EA580C'
            : def?.category === 'capacitor'
              ? '#06B6D4'
              : '#38BDF8';
      ctx.fillRect(sx + 8, sy + 8, cell - 24, cell - 24);
      ctx.fillStyle = '#09111F';
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(def?.code || '', sx + (cell - 8) * 0.5, sy + (cell - 8) * 0.52);
      if ((chip.level || 1) > 1) {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.fillText(`LV.${chip.level}`, sx + (cell - 8) * 0.5, sy + cell - 16);
      }
      ctx.textAlign = 'left';
    }
  }

  // Draw golden conductive bus trace connections
  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = 4;
  for (const chip of snap.placedChips) {
    const def = ITEMS_BY_ID[chip.itemId];
    if (!def) continue;
    const x1 = gx + (chip.x + 0.5) * cell;
    const y1 = gy + (chip.y + 0.5) * cell;
    for (const dir of getWorldOutPorts(def, chip.rot)) {
      const tx = chip.x + DIR_DX[dir];
      const ty = chip.y + DIR_DY[dir];
      if (snap.placedChips.some((c) => c.x === tx && c.y === ty)) {
        const x2 = gx + (tx + 0.5) * cell;
        const y2 = gy + (ty + 0.5) * cell;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }
  }

  // 5. Synergies & Boss Relics Strip
  let sxCursor = 48;
  for (const syn of sim.summary.activeSynergies.slice(0, 5)) {
    const info = SYNERGY_INFO[syn.tag];
    const label = `${info.shortCode} ${syn.count}${syn.tier > 0 ? ` ★${syn.tier}` : ''}`;
    ctx.fillStyle = info.color;
    ctx.fillRect(sxCursor, 804, 118, 32);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText(label, sxCursor + 12, 825);
    sxCursor += 126;
  }

  if (snap.bossRelicIds.length > 0) {
    const names = snap.bossRelicIds.map((id) => BOSS_RELICS_BY_ID[id]?.name || id).join('  •  ');
    ctx.fillStyle = '#FDE047';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText(`BOSS RELICS: ${names}`, 48, 868);
  }

  // 6. Footer Brand Line
  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.fillText('ORBITAL FOUNDRY: STARSHIP CIRCUIT  —  ENGINEERED BY F7 DEVELOPER', 48, 916);

  return new Promise((resolve) => cv.toBlob((blob) => resolve(blob), 'image/png'));
}
