/**
 * Orbital Foundry: Starship Circuit — AAA v3 Interactive Drag-and-Wire Avionics Bay
 *
 * Upgraded Features (P1 + P2 + P3):
 *  - Live Simulated DPS Readout (`EST. DPS`) + `WEAPONS: X/Y` + Thermal Balance
 *  - Direct 1-Thumb Pointer Drag-and-Drop across the 5x5 grid AND from Cargo Bay with
 *    Live Ghost Wire Preview (shows glowing cyan connections before you drop!)
 *  - Tap-to-Select, Tap-to-Rotate 90°, & Smart Auto-Wire (`AUTO-WIRE`) button
 *  - Real Hardpoint Slot Bonus Badges (`CORE +25%`, `POD +35%`), Chip Fusion (`LV.2`/`LV.3`),
 *    Blinking Red `NO PWR` LED on unpowered weapons, Grade Badges & Synergy Color Strips
 *  - Chip Fusion Upgrade right inside Foundry Bench (`FUSE → LV.2` without using a slot!)
 *  - Between-Wave Orbit Sector Route Selector (`+45% SCRAP`, `EPIC BENCH`, `2x SOLAR/SHD`)
 */

import { ITEMS_BY_ID, SYNERGY_INFO } from '../data/itemsCatalog';
import { BOSS_RELICS_BY_ID, ORBIT_ROUTES, SHIPS_BY_ID } from '../data/shipsAndModes';
import { CircuitSimulator, getWorldOutPorts } from '../engine/circuitEngine';
import { foleyAudio } from '../services/audioEngine';
import { nativeBridge } from '../services/nativeBridge';
import type { ActiveRunState, Direction, ItemDef, OrbitRouteId, PlacedChip } from '../types';

const DIR_DX = [0, 1, 0, -1];
const DIR_DY = [-1, 0, 1, 0];

export function chipAtlasBgPos(iconIndex: number): string {
  const idx = Math.max(0, Math.min(79, iconIndex));
  const col = idx % 8;
  const row = Math.floor(idx / 8);
  const px = (col / 7) * 100;
  const py = (row / 9) * 100;
  return `${px.toFixed(3)}% ${py.toFixed(3)}%`;
}

export function patchAtlasBgPos(patchIndex: number): string {
  const idx = Math.max(0, Math.min(15, patchIndex));
  const col = idx % 4;
  const row = Math.floor(idx / 4);
  const px = (col / 3) * 100;
  const py = (row / 3) * 100;
  return `${px.toFixed(3)}% ${py.toFixed(3)}%`;
}

function getGradeTag(item: ItemDef): string {
  if (item.rarity === 'legendary') return 'APEX';
  if (item.rarity === 'epic') return 'MK-III';
  if (item.rarity === 'rare') return 'MK-II';
  return 'MK-I';
}

interface DragState {
  active: boolean;
  started: boolean;
  startX: number;
  startY: number;
  sourceKind: 'grid' | 'cargo';
  fromCell?: { x: number; y: number };
  cargoIdx?: number;
  itemId: string;
  rot: Direction;
  hoverCell: { x: number; y: number } | null;
  ghostEl: HTMLElement | null;
}

export class CircuitBayController {
  private host: HTMLElement;
  private run: ActiveRunState;
  private hangarReactorLevel: number;
  private sim: CircuitSimulator;
  private onRunChanged: () => void;
  private onLaunchWave: () => void;
  private onRequestExtraDraftAd: () => Promise<string | null>;
  private onRerollDraft: () => void;
  private onBuyOffer: (index: number) => void;
  private onToast: (msg: string) => void;

  private selectedCell: { x: number; y: number } | null = null;
  private selectedCargoIdx: number | null = null;
  private drag: DragState | null = null;
  private rafId = 0;
  private lastTs = 0;
  private simSec = 0;
  private traceCanvas: HTMLCanvasElement | null = null;
  private gridEl: HTMLElement | null = null;

  private boundPtrMove: (e: PointerEvent) => void;
  private boundPtrUp: (e: PointerEvent) => void;

  constructor(opts: {
    host: HTMLElement;
    run: ActiveRunState;
    hangarReactorLevel: number;
    onRunChanged: () => void;
    onLaunchWave: () => void;
    onRequestExtraDraftAd: () => Promise<string | null>;
    onRerollDraft: () => void;
    onBuyOffer: (index: number) => void;
    onToast: (msg: string) => void;
  }) {
    this.host = opts.host;
    this.run = opts.run;
    this.hangarReactorLevel = opts.hangarReactorLevel;
    this.onRunChanged = opts.onRunChanged;
    this.onLaunchWave = opts.onLaunchWave;
    this.onRequestExtraDraftAd = opts.onRequestExtraDraftAd;
    this.onRerollDraft = opts.onRerollDraft;
    this.onBuyOffer = opts.onBuyOffer;
    this.onToast = opts.onToast;
    this.sim = new CircuitSimulator(
      opts.run.shipId,
      opts.run.placedChips,
      opts.run.relicIds,
      opts.hangarReactorLevel,
      opts.run.bossRelicIds || []
    );

    this.boundPtrMove = (e) => this.handleDragMove(e);
    this.boundPtrUp = (e) => this.handleDragEnd(e);
    window.addEventListener('pointermove', this.boundPtrMove);
    window.addEventListener('pointerup', this.boundPtrUp);
    window.addEventListener('pointercancel', this.boundPtrUp);

    this.render();
    this.startLoop();
  }

  destroy() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('pointermove', this.boundPtrMove);
    window.removeEventListener('pointerup', this.boundPtrUp);
    window.removeEventListener('pointercancel', this.boundPtrUp);
    if (this.drag?.ghostEl) this.drag.ghostEl.remove();
  }

  refresh() {
    this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || []);
    this.render();
  }

  private getSelectedPlaced(): PlacedChip | null {
    if (!this.selectedCell) return null;
    return this.run.placedChips.find((c) => c.x === this.selectedCell!.x && c.y === this.selectedCell!.y) || null;
  }

  private startLoop() {
    this.lastTs = performance.now();
    const loop = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      this.simSec += dt;
      this.sim.step(dt, this.simSec, true);
      this.drawTraceCanvas();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private beginDrag(
    e: PointerEvent,
    sourceKind: 'grid' | 'cargo',
    itemId: string,
    rot: Direction,
    fromCell?: { x: number; y: number },
    cargoIdx?: number
  ) {
    this.drag = {
      active: true,
      started: false,
      startX: e.clientX,
      startY: e.clientY,
      sourceKind,
      fromCell,
      cargoIdx,
      itemId,
      rot,
      hoverCell: null,
      ghostEl: null,
    };
  }

  private handleDragMove(e: PointerEvent) {
    if (!this.drag || !this.drag.active) return;
    const dist = Math.hypot(e.clientX - this.drag.startX, e.clientY - this.drag.startY);
    if (!this.drag.started) {
      if (dist < 10) return;
      this.drag.started = true;
      const def = ITEMS_BY_ID[this.drag.itemId];
      if (def) {
        const ghost = document.createElement('div');
        ghost.className = 'drag-ghost-chip';
        ghost.innerHTML = `<div class="chip-art-icon" style="width:100%;height:100%;background-position:${chipAtlasBgPos(def.iconIndex)};"></div>`;
        document.body.appendChild(ghost);
        this.drag.ghostEl = ghost;
      }
    }
    if (this.drag.ghostEl) {
      this.drag.ghostEl.style.left = `${e.clientX}px`;
      this.drag.ghostEl.style.top = `${e.clientY}px`;
    }
    // Locate hovered 5x5 cell for live ghost wire preview!
    if (this.gridEl) {
      const rect = this.gridEl.getBoundingClientRect();
      if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
        const gx = Math.max(0, Math.min(4, Math.floor(((e.clientX - rect.left) / rect.width) * 5)));
        const gy = Math.max(0, Math.min(4, Math.floor(((e.clientY - rect.top) / rect.height) * 5)));
        this.drag.hoverCell = { x: gx, y: gy };
      } else {
        this.drag.hoverCell = null;
      }
    }
  }

  private handleDragEnd(_e: PointerEvent) {
    if (!this.drag || !this.drag.active) return;
    const d = this.drag;
    this.drag = null;
    if (d.ghostEl) d.ghostEl.remove();
    if (!d.started) return; // Let normal click handler handle tap!

    if (d.hoverCell) {
      const { x, y } = d.hoverCell;
      const ship = SHIPS_BY_ID[this.run.shipId] || SHIPS_BY_ID.delta_interceptor;
      const slot = ship.layout.find((s) => s.x === x && s.y === y);
      if (slot && slot.kind !== 'blocked') {
        if (d.sourceKind === 'cargo' && d.cargoIdx !== undefined) {
          this.selectedCargoIdx = d.cargoIdx;
          this.selectedCell = null;
          this.handleCellTap(x, y);
        } else if (d.sourceKind === 'grid' && d.fromCell && (d.fromCell.x !== x || d.fromCell.y !== y)) {
          this.selectedCell = d.fromCell;
          this.selectedCargoIdx = null;
          this.handleCellTap(x, y);
        }
      }
    }
  }

  /** Smart Auto-Orient: rotates selected chip to point outputs toward the most adjacent chips */
  private smartAutoOrient(chip: PlacedChip) {
    const def = ITEMS_BY_ID[chip.itemId];
    if (!def) return;
    let bestRot: Direction = chip.rot;
    let bestScore = -1;
    for (let r = 0; r < 4; r++) {
      const rot = r as Direction;
      let score = 0;
      for (const dir of getWorldOutPorts(def, rot)) {
        const nx = chip.x + DIR_DX[dir];
        const ny = chip.y + DIR_DY[dir];
        const neighbor = this.sim.getChipAt(nx, ny);
        if (neighbor) {
          const ndef = ITEMS_BY_ID[neighbor.itemId];
          score += ndef?.category === 'weapon' || ndef?.category === 'satellite' ? 4 : ndef?.category === 'reactor' ? 0 : 2;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestRot = rot;
      }
    }
    chip.rot = bestRot;
    foleyAudio.playChipSnap();
    nativeBridge.haptic('light');
    this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || []);
    this.onRunChanged();
    this.render();
  }

  private drawTraceCanvas() {
    const cv = this.traceCanvas;
    const grid = this.gridEl;
    if (!cv || !grid) return;
    const rect = grid.getBoundingClientRect();
    const w = Math.max(100, Math.round(rect.width));
    const h = Math.max(100, Math.round(rect.height));
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    const ship = SHIPS_BY_ID[this.run.shipId] || SHIPS_BY_ID.delta_interceptor;
    const cellW = w / ship.gridCols;
    const cellH = h / ship.gridRows;

    ctx.save();

    // 1. Sleek Dual-Rail Gold PCB Traces between linked adjacent nodes
    for (const chip of this.run.placedChips) {
      const def = ITEMS_BY_ID[chip.itemId];
      if (!def) continue;
      const sx = (chip.x + 0.5) * cellW;
      const sy = (chip.y + 0.5) * cellH;
      for (const dir of getWorldOutPorts(def, chip.rot)) {
        const tx = chip.x + DIR_DX[dir];
        const ty = chip.y + DIR_DY[dir];
        if (!this.sim.getChipAt(tx, ty)) continue;
        const ex = (tx + 0.5) * cellW;
        const ey = (ty + 0.5) * cellH;

        ctx.strokeStyle = 'rgba(245, 158, 11, 0.28)';
        ctx.lineWidth = 7.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(253, 224, 71, 0.92)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        const mx = (sx + ex) * 0.5;
        const my = (sy + ey) * 0.5;
        const ang = Math.atan2(ey - sy, ex - sx);
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.moveTo(mx + Math.cos(ang) * 5.2, my + Math.sin(ang) * 5.2);
        ctx.lineTo(mx + Math.cos(ang + 2.35) * 4.2, my + Math.sin(ang + 2.35) * 4.2);
        ctx.lineTo(mx + Math.cos(ang - 2.35) * 4.2, my + Math.sin(ang - 2.35) * 4.2);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 2. LIVE GHOST WIRE PREVIEW WHILE DRAGGING A CHIP OVER A SOCKET!
    if (this.drag?.started && this.drag.hoverCell) {
      const { x, y } = this.drag.hoverCell;
      const def = ITEMS_BY_ID[this.drag.itemId];
      if (def) {
        const sx = (x + 0.5) * cellW;
        const sy = (y + 0.5) * cellH;
        ctx.save();
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([5, 4]);
        for (const dir of getWorldOutPorts(def, this.drag.rot)) {
          const tx = x + DIR_DX[dir];
          const ty = y + DIR_DY[dir];
          if (tx >= 0 && tx < 5 && ty >= 0 && ty < 5 && this.sim.getChipAt(tx, ty)) {
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo((tx + 0.5) * cellW, (ty + 0.5) * cellH);
            ctx.stroke();
          }
        }
        ctx.strokeStyle = '#22D3EE';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([]);
        ctx.strokeRect(x * cellW + 2, y * cellH + 2, cellW - 4, cellH - 4);
        ctx.restore();
      }
    }

    // 3. Sleek Elongated Fiber-Optic Laser Light Packets
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.sim.pulses) {
      const x1 = (p.fromX + 0.5) * cellW;
      const y1 = (p.fromY + 0.5) * cellH;
      const x2 = (p.toX + 0.5) * cellW;
      const y2 = (p.toY + 0.5) * cellH;
      const headT = p.progress;
      const tailT = Math.max(0, p.progress - (p.isMega ? 0.42 : 0.28));
      const hx = x1 + (x2 - x1) * headT;
      const hy = y1 + (y2 - y1) * headT;
      const tx = x1 + (x2 - x1) * tailT;
      const ty = y1 + (y2 - y1) * tailT;

      const grad = ctx.createLinearGradient(tx, ty, hx, hy);
      grad.addColorStop(0, 'rgba(250, 204, 21, 0)');
      grad.addColorStop(0.55, p.color);
      grad.addColorStop(1, '#FFFFFF');
      ctx.strokeStyle = grad;
      ctx.lineWidth = p.isMega ? 6.0 : 3.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(hx, hy, p.isMega ? 3.2 : 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const fl of this.sim.recentFireFlash) {
      const fx = (fl.x + 0.5) * cellW;
      const fy = (fl.y + 0.5) * cellH;
      const t = Math.min(1, fl.ttl * 3);
      ctx.strokeStyle = fl.color;
      ctx.globalAlpha = t * 0.9;
      ctx.lineWidth = fl.mega ? 3.0 : 1.8;
      ctx.beginPath();
      ctx.arc(fx, fy, cellW * (0.28 + (1 - t) * (fl.mega ? 0.24 : 0.14)), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private handleCellTap(x: number, y: number) {
    const ship = SHIPS_BY_ID[this.run.shipId] || SHIPS_BY_ID.delta_interceptor;
    const slot = ship.layout.find((s) => s.x === x && s.y === y);
    if (!slot || slot.kind === 'blocked') return;

    const existing = this.run.placedChips.find((c) => c.x === x && c.y === y);

    // Case 1: Placing a Cargo chip onto socket (or Fusing if identical & < Lv.3!)
    if (this.selectedCargoIdx !== null) {
      const cargoId = this.run.cargoChips[this.selectedCargoIdx];
      const def = cargoId ? ITEMS_BY_ID[cargoId] : null;
      if (def) {
        if (def.category === 'relic') {
          this.onToast('Telemetry Relics activate automatically in your Relic Tray!');
          this.selectedCargoIdx = null;
          this.render();
          return;
        }
        if (existing && existing.itemId === def.id && (existing.level || 1) < 3) {
          existing.level = (existing.level || 1) + 1;
          this.run.cargoChips.splice(this.selectedCargoIdx, 1);
          this.selectedCargoIdx = null;
          this.selectedCell = { x, y };
          foleyAudio.playChipSnap();
          nativeBridge.haptic('heavy');
          this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || []);
          this.onRunChanged();
          this.onToast(`FUSED ${def.name} → LV.${existing.level} (+45% Power)!`);
          this.render();
          return;
        }
        if (existing) {
          this.run.cargoChips.splice(this.selectedCargoIdx, 1, existing.itemId);
          existing.itemId = def.id;
          existing.level = 1;
          existing.storedCharge = 0;
          existing.rot = 0;
        } else {
          this.run.cargoChips.splice(this.selectedCargoIdx, 1);
          this.run.placedChips.push({
            uid: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            itemId: def.id,
            x,
            y,
            rot: 0,
            level: 1,
            storedCharge: 0,
            heatLoad: 0,
            lastPulseAt: 0,
            pulseCount: 0,
          });
        }
        this.selectedCargoIdx = null;
        this.selectedCell = { x, y };
        foleyAudio.playChipSnap();
        nativeBridge.haptic('light');
        this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || []);
        this.onRunChanged();
        this.render();
        return;
      }
    }

    // Case 2: Move / Swap / Fuse / Rotate placed chip
    const selPlaced = this.getSelectedPlaced();
    if (selPlaced) {
      if (selPlaced.x === x && selPlaced.y === y) {
        selPlaced.rot = ((selPlaced.rot + 1) & 3) as Direction;
        foleyAudio.playSwitchClick(false);
        nativeBridge.haptic('light');
        this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || []);
        this.onRunChanged();
        this.render();
        return;
      }
      if (!existing) {
        selPlaced.x = x;
        selPlaced.y = y;
        this.selectedCell = { x, y };
      } else if (existing.itemId === selPlaced.itemId && (existing.level || 1) < 3) {
        // Fuse two identical placed chips right on the board!
        existing.level = Math.min(3, (existing.level || 1) + (selPlaced.level || 1));
        this.run.placedChips = this.run.placedChips.filter((c) => c.uid !== selPlaced.uid);
        this.selectedCell = { x, y };
        this.onToast(`FUSED ${ITEMS_BY_ID[existing.itemId]?.code || 'CHIP'} → LV.${existing.level}!`);
      } else {
        const ox = selPlaced.x;
        const oy = selPlaced.y;
        selPlaced.x = existing.x;
        selPlaced.y = existing.y;
        existing.x = ox;
        existing.y = oy;
        this.selectedCell = { x, y };
      }
      foleyAudio.playChipSnap();
      nativeBridge.haptic('light');
      this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || []);
      this.onRunChanged();
      this.render();
      return;
    }

    if (existing) {
      this.selectedCell = { x, y };
      foleyAudio.playSwitchClick(false);
      this.render();
    } else {
      this.selectedCell = null;
      this.render();
    }
  }

  private render() {
    const ship = SHIPS_BY_ID[this.run.shipId] || SHIPS_BY_ID.delta_interceptor;
    const sum = this.sim.summary;
    const selPlaced = this.getSelectedPlaced();
    const selDef: ItemDef | null = selPlaced
      ? ITEMS_BY_ID[selPlaced.itemId]
      : this.selectedCargoIdx !== null
        ? ITEMS_BY_ID[this.run.cargoChips[this.selectedCargoIdx]] || null
        : null;

    const heatColor = sum.netHeatPerSec > 10 ? '#EA580C' : sum.netHeatPerSec > 4 ? '#D97706' : '#0891B2';
    const extraDraftAvailable = this.run.extraDraftUsedWave !== this.run.wave;
    const routes: OrbitRouteId[] =
      this.run.routeChoices && this.run.routeChoices.length >= 2
        ? this.run.routeChoices
        : ['asteroid_belt', 'drone_convoy'];
    const isBossNext = this.run.wave % 5 === 0;

    this.host.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:5px;height:100%;min-height:0;">
        <!-- TOP HEADER WITH LIVE SIMULATED DPS + WEAPONS ONLINE + THERMAL -->
        <div class="hw-panel compact" style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
          <div>
            <div class="hw-kicker">AVIONICS BAY // WAVE ${this.run.wave}</div>
            <div style="font-size:11px;font-weight:800;display:flex;gap:8px;font-family:var(--font-mono);flex-wrap:wrap;">
              <span>WPN <strong style="color:${sum.connectedWeaponCount === sum.totalWeaponCount ? '#16a34a' : '#dc2626'}">${sum.connectedWeaponCount}/${sum.totalWeaponCount}</strong></span>
              <span>DPS <strong style="color:var(--accent-cobalt);">${sum.estimatedDps}</strong></span>
              <span>HEAT <strong style="color:${heatColor}">${sum.netHeatPerSec >= 0 ? '+' : ''}${sum.netHeatPerSec}</strong></span>
            </div>
          </div>
          <div class="currency-pill">
            <img src="./assets/sprites/pickup_titanium.png" alt="Scrap" />
            <span>${this.run.scrap}</span>
          </div>
        </div>

        <!-- SYNERGY & BOSS RELICS STRIP -->
        <div style="display:flex;gap:4px;flex-wrap:wrap;padding:0 2px;align-items:center;">
          ${sum.activeSynergies
            .slice(0, 5)
            .map((syn) => {
              const info = SYNERGY_INFO[syn.tag];
              return `<span class="tag-pill" style="background:${info.color};opacity:${syn.tier > 0 ? 1 : 0.65};">${info.shortCode} ${syn.count}${syn.tier > 0 ? ` ★${syn.tier}` : ''}</span>`;
            })
            .join('')}
          ${(this.run.bossRelicIds || [])
            .map((id) => `<span class="tag-pill" style="background:#b45309;border:1px solid #fde047;">★ ${BOSS_RELICS_BY_ID[id]?.code || id}</span>`)
            .join('')}
        </div>

        <!-- LIVE 5x5 MACHINED ALUMINUM CIRCUIT GRID (SUPPORTS DRAG-AND-DROP + TAP!) -->
        <div class="hw-panel compact" style="padding:5px;">
          <div class="circuit-stage-wrap">
            <div class="circuit-grid" id="cb-grid">
              ${ship.layout
                .map((slot) => {
                  const chip = this.run.placedChips.find((c) => c.x === slot.x && c.y === slot.y);
                  const def = chip ? ITEMS_BY_ID[chip.itemId] : null;
                  const isSel = this.selectedCell?.x === slot.x && this.selectedCell?.y === slot.y;
                  const isValidDrop =
                    slot.kind !== 'blocked' && (this.selectedCargoIdx !== null || (selPlaced && !isSel));
                  const isUnpowered =
                    chip && def && (def.category === 'weapon' || def.category === 'satellite') && !sum.poweredUids.has(chip.uid);

                  const cls = [
                    'circuit-cell',
                    slot.kind === 'blocked' ? 'blocked' : '',
                    slot.kind === 'reactor_bay' ? 'reactor-bay' : '',
                    slot.kind === 'weapon_hardpoint' ? 'weapon-hp' : '',
                    isSel ? 'selected' : '',
                    isValidDrop && !chip ? 'valid-drop' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');

                  let inner = '';
                  if (chip && def) {
                    const outDirs = getWorldOutPorts(def, chip.rot);
                    const pips = outDirs.map((d) => `<span class="port-pip dir-${d}"></span>`).join('');
                    const capBadge =
                      def.logicType === 'capacitor_bank'
                        ? `<span class="cap-charge-badge">${chip.storedCharge}/${this.sim.hasBossRelic('br_rapid_cap') ? 2 : def.stats.chargeNeeded || 3}</span>`
                        : '';
                    const lvBadge = (chip.level || 1) > 1 ? `<span class="lv-badge">L${chip.level}</span>` : '';
                    const noPwrBadge = isUnpowered ? `<span class="nopwr-led">NO PWR</span>` : '';
                    const synColor = SYNERGY_INFO[def.tags[0]]?.color || '#38bdf8';
                    inner = `
                      <div class="chip-art-icon" style="background-position:${chipAtlasBgPos(def.iconIndex)};border-top:2px solid ${synColor};"></div>
                      ${pips}
                      ${capBadge}
                      ${lvBadge}
                      ${noPwrBadge}
                    `;
                  } else if (slot.kind === 'reactor_bay') {
                    inner = `<span class="slot-hint">CORE<br/>+25%</span>`;
                  } else if (slot.kind === 'weapon_hardpoint') {
                    inner = `<span class="slot-hint">POD<br/>+35%</span>`;
                  }
                  return `<div class="${cls}" data-x="${slot.x}" data-y="${slot.y}">${inner}</div>`;
                })
                .join('')}
              <canvas class="circuit-trace-canvas" id="cb-trace-cv"></canvas>
            </div>
          </div>

          <!-- SELECTED MODULE TELEMETRY & ROTATE / AUTO-WIRE / CARGO / SELL -->
          <div style="margin-top:4px;padding-top:4px;border-top:1px solid var(--border-subtle);min-height:42px;display:flex;align-items:center;justify-content:space-between;gap:5px;">
            ${
              selDef
                ? `
              <div style="flex:1;min-width:0;">
                <div style="font-size:10.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  [${selDef.code}] ${selDef.name}${selPlaced && (selPlaced.level || 1) > 1 ? ` <span style="color:var(--accent-gold);">LV.${selPlaced.level}</span>` : ''}
                </div>
                <div style="font-size:9.5px;color:var(--ink-secondary);line-height:1.22;">${selDef.description}</div>
              </div>
              <div style="display:flex;gap:3px;flex-shrink:0;">
                ${
                  selPlaced
                    ? `
                  <button class="hw-btn sm" id="cb-rotate" title="Rotate 90°">ROT</button>
                  <button class="hw-btn sm" id="cb-auto" title="Smart auto-orient outputs">AUTO</button>
                  <button class="hw-btn sm" id="cb-store">BOX</button>
                  <button class="hw-btn sm" id="cb-sell">+${Math.round(selDef.cost * 0.5)}</button>
                `
                    : `<button class="hw-btn sm" id="cb-cancel-cargo">CANCEL</button>`
                }
              </div>
            `
                : `
              <div style="font-size:10px;color:var(--ink-muted);line-height:1.28;">
                <strong>Drag or tap</strong> any chip to wire live. Place Reactors on <strong>CORE (+25%)</strong> & Weapons on <strong>POD (+35%)</strong>. Identical chips <strong>FUSE to Lv.3</strong>!
              </div>
            `
            }
          </div>
        </div>

        <!-- CARGO BAY + FOUNDRY BENCH + ORBIT SECTOR ROUTE SELECTOR -->
        <div class="screen-scroll" style="display:flex;flex-direction:column;gap:5px;">
          ${
            this.run.cargoChips.length > 0
              ? `
            <div class="hw-panel compact">
              <div class="hw-kicker" style="margin-bottom:3px;">CARGO BAY (${this.run.cargoChips.length}) — DRAG OR TAP TO MOUNT</div>
              <div class="chip-strip">
                ${this.run.cargoChips
                  .map((id, idx) => {
                    const item = ITEMS_BY_ID[id];
                    if (!item) return '';
                    return `
                    <button class="cargo-chip-btn ${this.selectedCargoIdx === idx ? 'selected' : ''}" data-cargo="${idx}">
                      <div class="pcb-card-icon" style="width:32px;height:32px;margin:0;background-position:${chipAtlasBgPos(item.iconIndex)};"></div>
                      <span>${item.code}</span>
                    </button>`;
                  })
                  .join('')}
              </div>
            </div>
          `
              : ''
          }

          <div class="hw-panel compact">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
              <div class="hw-kicker">FOUNDRY AVIONICS BENCH</div>
              <div style="display:flex;gap:4px;">
                <button class="hw-btn sm" id="cb-reroll" ${this.run.scrap < this.run.rerollCost ? 'disabled' : ''}>
                  REROLL (${this.run.rerollCost})
                </button>
                ${extraDraftAvailable ? `<button class="hw-btn sm primary" id="cb-ad-draft">+1 CHIP (AD)</button>` : ''}
              </div>
            </div>
            <div class="draft-row">
              ${this.run.draftOffers
                .map((id, idx) => {
                  const item = ITEMS_BY_ID[id];
                  if (!item) return `<div style="opacity:0.35;text-align:center;font-size:10px;padding:18px 0;">ACQUIRED</div>`;
                  const canAfford = this.run.scrap >= item.cost;
                  const existingMatch = this.run.placedChips.find((c) => c.itemId === item.id && (c.level || 1) < 3);
                  const primaryColor = SYNERGY_INFO[item.tags[0]]?.color || '#0284c7';
                  return `
                  <div class="pcb-card rarity-${item.rarity}" data-buy="${idx}" style="opacity:${canAfford ? 1 : 0.62};">
                    <div class="card-grade-strip" style="background:${primaryColor};">
                      <span>${getGradeTag(item)}</span>
                      ${existingMatch ? `<span class="fuse-pill">FUSE L${(existingMatch.level || 1) + 1}</span>` : `<span>${item.code}</span>`}
                    </div>
                    <div class="pcb-card-icon" style="background-position:${chipAtlasBgPos(item.iconIndex)};"></div>
                    <div style="font-size:9.5px;font-weight:800;line-height:1.15;min-height:22px;">${item.name}</div>
                    <div style="display:flex;gap:2px;flex-wrap:wrap;justify-content:center;margin:2px 0;">
                      ${item.tags
                        .map((t) => `<span class="tag-pill" style="background:${SYNERGY_INFO[t].color};font-size:7.5px;">${SYNERGY_INFO[t].shortCode}</span>`)
                        .join('')}
                    </div>
                    <div style="font-family:var(--font-mono);font-size:9.5px;font-weight:800;color:${canAfford ? 'var(--accent-orange)' : 'var(--accent-danger)'};">
                      ${existingMatch ? `FUSE ${item.cost}` : `${item.cost} SCRAP`}
                    </div>
                  </div>
                `;
                })
                .join('')}
            </div>
          </div>

          <!-- NEXT WAVE ORBIT SECTOR ROUTE SELECTOR (SKIP ON BOSS WAVES) -->
          ${
            !isBossNext
              ? `
            <div class="hw-panel compact">
              <div class="hw-kicker" style="margin-bottom:4px;">SELECT ORBITAL SECTOR ROUTE (WAVE ${this.run.wave})</div>
              <div class="route-pick-row">
                ${routes
                  .map((rid) => {
                    const r = ORBIT_ROUTES[rid];
                    const active = this.run.selectedRoute === rid;
                    return `
                    <button class="route-pill-btn ${active ? 'active' : ''}" data-route="${rid}">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
                        <strong style="font-size:10px;">${r.title}</strong>
                        <span class="tag-pill" style="background:${r.color};font-size:7.5px;">${r.tag}</span>
                      </div>
                      <div style="font-size:9px;opacity:0.8;text-align:left;line-height:1.2;">${r.description}</div>
                    </button>
                  `;
                  })
                  .join('')}
              </div>
            </div>
          `
              : ''
          }
        </div>

        <button class="hw-btn primary" id="cb-launch" style="width:100%;min-height:44px;font-size:13.5px;">
          LAUNCH WAVE ${this.run.wave}${isBossNext ? ' — STATION BOSS' : ''} ▶
        </button>
      </div>
    `;

    this.gridEl = this.host.querySelector('#cb-grid');
    this.traceCanvas = this.host.querySelector('#cb-trace-cv');

    this.host.querySelectorAll<HTMLElement>('.circuit-cell').forEach((cell) => {
      const x = Number(cell.dataset.x);
      const y = Number(cell.dataset.y);
      cell.onpointerdown = (e) => {
        const chip = this.run.placedChips.find((c) => c.x === x && c.y === y);
        if (chip) {
          this.beginDrag(e, 'grid', chip.itemId, chip.rot, { x, y });
        }
      };
      cell.onclick = () => this.handleCellTap(x, y);
    });

    this.host.querySelectorAll<HTMLElement>('[data-cargo]').forEach((btn) => {
      const idx = Number(btn.dataset.cargo);
      btn.onpointerdown = (e) => {
        const id = this.run.cargoChips[idx];
        if (id) this.beginDrag(e, 'cargo', id, 0, undefined, idx);
      };
      btn.onclick = () => {
        this.selectedCargoIdx = this.selectedCargoIdx === idx ? null : idx;
        this.selectedCell = null;
        foleyAudio.playSwitchClick(false);
        this.render();
      };
    });

    this.host.querySelectorAll<HTMLElement>('[data-buy]').forEach((card) => {
      card.onclick = () => this.onBuyOffer(Number(card.dataset.buy));
    });

    this.host.querySelectorAll<HTMLElement>('[data-route]').forEach((btn) => {
      btn.onclick = () => {
        this.run.selectedRoute = btn.dataset.route as OrbitRouteId;
        foleyAudio.playSwitchClick(false);
        this.onRunChanged();
        this.render();
      };
    });

    const rotBtn = this.host.querySelector('#cb-rotate') as HTMLButtonElement | null;
    if (rotBtn && selPlaced) {
      rotBtn.onclick = () => {
        selPlaced.rot = ((selPlaced.rot + 1) & 3) as Direction;
        foleyAudio.playSwitchClick(false);
        nativeBridge.haptic('light');
        this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || []);
        this.onRunChanged();
        this.render();
      };
    }

    const autoBtn = this.host.querySelector('#cb-auto') as HTMLButtonElement | null;
    if (autoBtn && selPlaced) {
      autoBtn.onclick = () => this.smartAutoOrient(selPlaced);
    }

    const storeBtn = this.host.querySelector('#cb-store') as HTMLButtonElement | null;
    if (storeBtn && selPlaced) {
      storeBtn.onclick = () => {
        if (ITEMS_BY_ID[selPlaced.itemId]?.category === 'reactor') {
          const reactorsLeft = this.run.placedChips.filter((c) => ITEMS_BY_ID[c.itemId]?.category === 'reactor').length;
          if (reactorsLeft <= 1) {
            this.onToast('Keep at least one Reactor Core installed to power the ship!');
            return;
          }
        }
        this.run.placedChips = this.run.placedChips.filter((c) => c.uid !== selPlaced.uid);
        this.run.cargoChips.push(selPlaced.itemId);
        this.selectedCell = null;
        foleyAudio.playSwitchClick(false);
        this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || []);
        this.onRunChanged();
        this.render();
      };
    }

    const sellBtn = this.host.querySelector('#cb-sell') as HTMLButtonElement | null;
    if (sellBtn && selPlaced && selDef) {
      sellBtn.onclick = () => {
        if (selDef.category === 'reactor') {
          const reactorsLeft = this.run.placedChips.filter((c) => ITEMS_BY_ID[c.itemId]?.category === 'reactor').length;
          if (reactorsLeft <= 1) {
            this.onToast('Cannot salvage your last active Reactor Core!');
            return;
          }
        }
        this.run.placedChips = this.run.placedChips.filter((c) => c.uid !== selPlaced.uid);
        const refund = Math.round(selDef.cost * 0.5 * (selPlaced.level || 1));
        this.run.scrap += refund;
        this.selectedCell = null;
        foleyAudio.playScrapClink();
        this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || []);
        this.onRunChanged();
        this.onToast(`Salvaged ${selDef.code} for +${refund} Titanium Scrap`);
        this.render();
      };
    }

    const cancelCargo = this.host.querySelector('#cb-cancel-cargo') as HTMLButtonElement | null;
    if (cancelCargo) {
      cancelCargo.onclick = () => {
        this.selectedCargoIdx = null;
        this.render();
      };
    }

    const rerollBtn = this.host.querySelector('#cb-reroll') as HTMLButtonElement | null;
    if (rerollBtn) rerollBtn.onclick = () => this.onRerollDraft();

    const adDraftBtn = this.host.querySelector('#cb-ad-draft') as HTMLButtonElement | null;
    if (adDraftBtn) {
      adDraftBtn.onclick = async () => {
        const wonId = await this.onRequestExtraDraftAd();
        if (wonId) {
          this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || []);
          this.render();
        }
      };
    }

    const launchBtn = this.host.querySelector('#cb-launch') as HTMLButtonElement | null;
    if (launchBtn) {
      launchBtn.onclick = () => {
        foleyAudio.playSwitchClick(true);
        nativeBridge.haptic('medium');
        this.onLaunchWave();
      };
    }
  }
}
