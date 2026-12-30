/**
 * Orbital Foundry: Starship Circuit — AAA v4 Tactile Drag-and-Wire Avionics Bay
 *
 * v4 Flagship Upgrades:
 *  - PCB Node Pulse Recoil & Solder-Pin Spark Flash synchronized at 60 FPS with live pulses
 *  - Mechanical Snap-In Spring Overshoot + Gold Pin Weld Sparks on drop / rotate / drill
 *  - Dramatic Chip Fusion & Overclock Lab Convergence Ring VFX (`+45% POWER` gold burst)
 *  - Staggered Fabrication Card Deal Animation (`0ms / 65ms / 130ms`) on open & Reroll
 *  - Visual Branching Orbital Trajectory Map (`LEO -> MEO -> GEO`) showing Wave milestones & next nodes
 *  - Mid-Run Chassis Socket Drilling (`#` blocked tiles unlocked via Free Drill or 34 Scrap!)
 *  - Overclock Lab Free Upgrade (`LAB LV+1`) + Healthy Economy Discount & Free First Reroll
 */

import { ITEMS_BY_ID, SYNERGY_INFO } from '../data/itemsCatalog';
import { BOSS_RELICS_BY_ID, ORBIT_ROUTES, SHIPS_BY_ID, getWaveBalanceProfile } from '../data/shipsAndModes';
import { CircuitSimulator, getWorldOutPorts } from '../engine/circuitEngine';
import { foleyAudio } from '../services/audioEngine';
import { nativeBridge } from '../services/nativeBridge';
import type { ActiveRunState, Direction, ItemDef, OrbitRouteId, PlacedChip, SynergyTag, TechBonuses } from '../types';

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

interface PcbSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FusionRingEffect {
  gx: number;
  gy: number;
  label: string;
  color: string;
  ttl: number;
  maxTtl: number;
}

export class CircuitBayController {
  private host: HTMLElement;
  private run: ActiveRunState;
  private tech?: TechBonuses;
  private sim: CircuitSimulator;
  private onRunChanged: () => void;
  private onLaunchWave: () => void;
  private onRequestExtraDraftAd: () => Promise<string | null>;
  private onRerollDraft: () => void;
  private onBuyOffer: (index: number) => void;
  private onToast: (msg: string) => void;
  private showGuide: boolean;
  private onDismissGuide?: () => void;

  private selectedCell: { x: number; y: number } | null = null;
  private selectedCargoIdx: number | null = null;
  private inspectMode = false;
  private lastSnappedCell: string | null = null;
  private dealAnimGen = 1;
  private drag: DragState | null = null;
  private rafId = 0;
  private lastTs = 0;
  private simSec = 0;
  private traceCanvas: HTMLCanvasElement | null = null;
  private miniTestCanvas: HTMLCanvasElement | null = null;
  private gridEl: HTMLElement | null = null;

  private sparks: PcbSpark[] = [];
  private fusionRings: FusionRingEffect[] = [];
  private miniShots: Array<{ x: number; y: number; vy: number; color: string; beam?: boolean; ttl: number }> = [];
  private undoStack: Array<{ placed: PlacedChip[]; cargo: string[] }> = [];

  private boundPtrMove: (e: PointerEvent) => void;
  private boundPtrUp: (e: PointerEvent) => void;

  constructor(opts: {
    host: HTMLElement;
    run: ActiveRunState;
    hangarReactorLevel: number;
    techBonuses?: TechBonuses;
    showGuide?: boolean;
    onDismissGuide?: () => void;
    onRunChanged: () => void;
    onLaunchWave: () => void;
    onRequestExtraDraftAd: () => Promise<string | null>;
    onRerollDraft: () => void;
    onBuyOffer: (index: number) => void;
    onToast: (msg: string) => void;
  }) {
    this.host = opts.host;
    this.run = opts.run;
    this.tech = opts.techBonuses;
    this.showGuide = Boolean(opts.showGuide);
    this.onDismissGuide = opts.onDismissGuide;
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
      opts.run.bossRelicIds || [],
      opts.run.unlockedSlots || [],
      opts.techBonuses
    );

    this.boundPtrMove = (e) => this.handleDragMove(e);
    this.boundPtrUp = (e) => this.handleDragEnd(e);
    window.addEventListener('pointermove', this.boundPtrMove);
    window.addEventListener('pointerup', this.boundPtrUp);
    window.addEventListener('pointercancel', this.boundPtrUp);

    this.render(true);
    this.startLoop();
  }

  destroy() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('pointermove', this.boundPtrMove);
    window.removeEventListener('pointerup', this.boundPtrUp);
    window.removeEventListener('pointercancel', this.boundPtrUp);
    if (this.drag?.ghostEl) this.drag.ghostEl.remove();
  }

  refresh(triggerDealAnim = false, fusedCell?: { x: number; y: number; label: string }) {
    this.sim.syncLoadout(
      this.run.placedChips,
      this.run.relicIds,
      this.run.bossRelicIds || [],
      this.run.unlockedSlots || []
    );
    if (fusedCell) {
      this.triggerFusionVfx(fusedCell.x, fusedCell.y, fusedCell.label, '#FACC15');
    }
    this.render(triggerDealAnim);
  }

  getChipCost(item: ItemDef): number {
    const disc = this.tech?.benchDiscountPct || 0;
    return Math.max(8, Math.round(item.cost * (1 - disc / 100)));
  }

  isFreeRerollAvailable(): boolean {
    return !!this.tech?.freeFirstReroll && this.run.freeRerollUsedWave !== this.run.wave;
  }

  private getSelectedPlaced(): PlacedChip | null {
    if (!this.selectedCell) return null;
    return this.run.placedChips.find((c) => c.x === this.selectedCell!.x && c.y === this.selectedCell!.y) || null;
  }

  private spawnPinWeldSparks(gx: number, gy: number, count = 12, color = '#FACC15') {
    const cv = this.traceCanvas;
    if (!cv) return;
    const cellW = cv.width / 5;
    const cellH = cv.height / 5;
    const cx = (gx + 0.5) * cellW;
    const cy = (gy + 0.5) * cellH;
    const corners = [
      [-0.36, -0.36],
      [0.36, -0.36],
      [-0.36, 0.36],
      [0.36, 0.36],
    ];
    for (let i = 0; i < count; i++) {
      const c = corners[i % 4];
      const ang = Math.atan2(c[1], c[0]) + (Math.random() - 0.5) * 1.1;
      const spd = 45 + Math.random() * 95;
      this.sparks.push({
        x: cx + c[0] * cellW,
        y: cy + c[1] * cellH,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color: i % 3 === 0 ? '#38BDF8' : color,
        life: 0.24 + Math.random() * 0.18,
        maxLife: 0.42,
      });
    }
  }

  private triggerFusionVfx(gx: number, gy: number, label: string, color = '#FACC15') {
    this.fusionRings.push({ gx, gy, label, color, ttl: 0.65, maxTtl: 0.65 });
    this.spawnPinWeldSparks(gx, gy, 22, color);
    this.lastSnappedCell = `${gx},${gy}`;
  }

  private startLoop() {
    this.lastTs = performance.now();
    const loop = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      this.simSec += dt;
      const stepRes = this.sim.step(dt, this.simSec, true);

      // Feed live weapon fires straight into the Mini Live Weapon Test Canvas!
      for (const ev of stepRes.weaponFires) {
        if (this.miniShots.length < 28) {
          const sx = 32 + (ev.chip.x - 2) * 8;
          const isBeam = ev.item.weaponType === 'solar_mirror' || ev.item.weaponType === 'arc_emitter';
          const color = ev.isMega ? '#F59E0B' : ev.isCryo ? '#22D3EE' : isBeam ? '#FDE047' : '#38BDF8';
          this.miniShots.push({ x: sx, y: 29, vy: isBeam ? 0 : -115, color, beam: isBeam, ttl: isBeam ? 0.16 : 0.32 });
        }
      }
      for (let i = this.miniShots.length - 1; i >= 0; i--) {
        const ms = this.miniShots[i];
        ms.ttl -= dt;
        ms.y += ms.vy * dt;
        if (ms.ttl <= 0 || ms.y < -4) this.miniShots.splice(i, 1);
      }

      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const sp = this.sparks[i];
        sp.life -= dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= 0.92;
        sp.vy *= 0.92;
        if (sp.life <= 0) this.sparks.splice(i, 1);
      }
      for (let i = this.fusionRings.length - 1; i >= 0; i--) {
        this.fusionRings[i].ttl -= dt;
        if (this.fusionRings[i].ttl <= 0) this.fusionRings.splice(i, 1);
      }

      this.drawTraceCanvas();
      this.drawMiniTestCanvas();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private drawMiniTestCanvas() {
    const cv = this.miniTestCanvas;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const w = cv.width;
    const h = cv.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle orbital grid backdrop
    ctx.fillStyle = '#081224';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 0);
    ctx.lineTo(w * 0.5, h);
    ctx.stroke();

    // Live weapon test fire synchronized with real PCB pulses!
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const ms of this.miniShots) {
      ctx.strokeStyle = ms.color;
      if (ms.beam) {
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(ms.x, 30);
        ctx.lineTo(ms.x + (Math.random() - 0.5) * 4, 2);
        ctx.stroke();
      } else {
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(ms.x, ms.y);
        ctx.lineTo(ms.x, ms.y + 6);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Crisp ceramic delta spacecraft silhouette at base of test bay
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 25);
    ctx.lineTo(w * 0.5 + 10, 35);
    ctx.lineTo(w * 0.5, 32);
    ctx.lineTo(w * 0.5 - 10, 35);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(w * 0.5 - 2, 33, 4, 3);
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
    if (!d.started) return;

    if (d.hoverCell) {
      const { x, y } = d.hoverCell;
      if (this.sim.getSlotKind(x, y) !== 'blocked') {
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

  private pushUndoSnapshot() {
    if (this.undoStack.length >= 12) this.undoStack.shift();
    this.undoStack.push({
      placed: this.run.placedChips.map((c) => ({ ...c })),
      cargo: [...this.run.cargoChips],
    });
  }

  private performUndo() {
    const snap = this.undoStack.pop();
    if (!snap) return;
    this.run.placedChips = snap.placed;
    this.run.cargoChips = snap.cargo;
    this.selectedCell = null;
    this.selectedCargoIdx = null;
    this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || [], this.run.unlockedSlots || []);
    foleyAudio.playSwitchClick(false);
    nativeBridge.haptic('light');
    this.onRunChanged();
    this.onToast('Reverted previous circuit layout.');
    this.render(false);
  }

  /** 1-Tap AUTO ALL: Optimizes output orientations across EVERY chip to maximize live powered DPS! */
  private autoOrientAll() {
    this.pushUndoSnapshot();
    const placed = this.run.placedChips;
    // Multi-pass greedy optimization: test each chip's 4 orientations and pick highest live powered weapons + estimated DPS!
    for (let pass = 0; pass < 2; pass++) {
      for (const chip of placed) {
        const def = ITEMS_BY_ID[chip.itemId];
        if (!def) continue;
        let bestRot: Direction = chip.rot;
        let bestScore = -1;
        for (let r = 0; r < 4; r++) {
          chip.rot = r as Direction;
          this.sim.syncLoadout(placed, this.run.relicIds, this.run.bossRelicIds || [], this.run.unlockedSlots || []);
          const s = this.sim.summary;
          // Prioritize 100% connected weapons first, then live DPS, then adjacent active edges
          let edgeBonus = 0;
          for (const d of getWorldOutPorts(def, chip.rot)) {
            const nb = this.sim.getChipAt(chip.x + DIR_DX[d], chip.y + DIR_DY[d]);
            if (nb && ITEMS_BY_ID[nb.itemId]?.category !== 'reactor') edgeBonus += 3;
          }
          const score = s.connectedWeaponCount * 10000 + s.estimatedDps * 10 + edgeBonus;
          if (score > bestScore) {
            bestScore = score;
            bestRot = chip.rot;
          }
        }
        chip.rot = bestRot;
        this.spawnPinWeldSparks(chip.x, chip.y, 6, '#38BDF8');
      }
    }
    this.sim.syncLoadout(placed, this.run.relicIds, this.run.bossRelicIds || [], this.run.unlockedSlots || []);
    foleyAudio.playFusionLock();
    nativeBridge.haptic('medium');
    this.onRunChanged();
    const sum = this.sim.summary;
    this.onToast(`AUTO-WIRED BOARD: ${sum.connectedWeaponCount}/${sum.totalWeaponCount} Weapons Online (DPS ${sum.estimatedDps})!`);
    this.render(false);
  }

  private smartAutoOrient(chip: PlacedChip) {
    this.pushUndoSnapshot();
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
    this.lastSnappedCell = `${chip.x},${chip.y}`;
    this.spawnPinWeldSparks(chip.x, chip.y, 12, '#38BDF8');
    foleyAudio.playChipSnap();
    nativeBridge.haptic('light');
    this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || [], this.run.unlockedSlots || []);
    this.onRunChanged();
    this.render(false);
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

    // 1. Sleek Dual-Rail Gold PCB Traces (or INSPECT Signal-Flow Heat Map showing live power multipliers!)
    const fluxMap = this.sim.summary.nodeFluxMap;
    for (const chip of this.run.placedChips) {
      const def = ITEMS_BY_ID[chip.itemId];
      if (!def) continue;
      const sx = (chip.x + 0.5) * cellW;
      const sy = (chip.y + 0.5) * cellH;
      const flux = fluxMap.get(chip.uid) || 1.0;
      for (const dir of getWorldOutPorts(def, chip.rot)) {
        const tx = chip.x + DIR_DX[dir];
        const ty = chip.y + DIR_DY[dir];
        if (!this.sim.getChipAt(tx, ty)) continue;
        const ex = (tx + 0.5) * cellW;
        const ey = (ty + 0.5) * cellH;

        if (this.inspectMode) {
          const heavy = flux >= 3.5;
          const mid = flux >= 1.8;
          ctx.strokeStyle = heavy ? 'rgba(255,255,255,0.45)' : mid ? 'rgba(249,115,22,0.45)' : 'rgba(250,204,21,0.34)';
          ctx.lineWidth = Math.min(13, 5.5 + flux * 1.9);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          ctx.strokeStyle = heavy ? '#FFFFFF' : mid ? '#FB923C' : '#FDE047';
          ctx.lineWidth = Math.min(5.5, 2.2 + flux * 0.75);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          const mx = (sx + ex) * 0.5;
          const my = (sy + ey) * 0.5;
          ctx.fillStyle = '#09111F';
          ctx.fillRect(mx - 13, my - 6, 26, 12);
          ctx.font = '800 8px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = heavy ? '#FFFFFF' : mid ? '#FDBA74' : '#FDE047';
          ctx.fillText(`${flux.toFixed(1)}x`, mx, my + 3);
        } else {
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
    }

    // 2. LIVE NODE RECOIL & SOLDER-PIN FLASH WHEN PULSES TRAVERSE CHIPS!
    for (const chip of this.run.placedChips) {
      const age = this.simSec - (chip.lastPulseAt || -9);
      if (age >= 0 && age < 0.17) {
        const t = 1 - age / 0.17;
        const x0 = chip.x * cellW + 3;
        const y0 = chip.y * cellH + 3;
        const bw = cellW - 6;
        const bh = cellH - 6;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(253, 224, 71, ${t * 0.82})`;
        ctx.lineWidth = 1.5 + t * 1.6;
        ctx.strokeRect(x0 - t * 1.8, y0 - t * 1.8, bw + t * 3.6, bh + t * 3.6);
        // 4 glowing gold corner solder pins!
        ctx.fillStyle = `rgba(255, 251, 210, ${t * 0.95})`;
        for (const [px, py] of [
          [x0 + 2, y0 + 2],
          [x0 + bw - 2, y0 + 2],
          [x0 + 2, y0 + bh - 2],
          [x0 + bw - 2, y0 + bh - 2],
        ]) {
          ctx.beginPath();
          ctx.arc(px, py, 2.0 + t * 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // 3. LIVE GHOST WIRE PREVIEW WHILE DRAGGING A CHIP OVER A SOCKET
    if (this.drag?.started && this.drag.hoverCell) {
      const { x, y } = this.drag.hoverCell;
      const def = ITEMS_BY_ID[this.drag.itemId];
      if (def && this.sim.getSlotKind(x, y) !== 'blocked') {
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

    // 4. Sleek Elongated Fiber-Optic Laser Light Packets
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.sim.pulses) {
      const x1 = (p.fromX + 0.5) * cellW;
      const y1 = (p.fromY + 0.5) * cellH;
      const x2 = (p.toX + 0.5) * cellW;
      const y2 = (p.toY + 0.5) * cellH;
      const headT = p.progress;
      const tailT = Math.max(0, p.progress - (p.isMega ? 0.44 : 0.30));
      const hx = x1 + (x2 - x1) * headT;
      const hy = y1 + (y2 - y1) * headT;
      const tx = x1 + (x2 - x1) * tailT;
      const ty = y1 + (y2 - y1) * tailT;

      const grad = ctx.createLinearGradient(tx, ty, hx, hy);
      grad.addColorStop(0, 'rgba(250, 204, 21, 0)');
      grad.addColorStop(0.55, p.color);
      grad.addColorStop(1, '#FFFFFF');
      ctx.strokeStyle = grad;
      ctx.lineWidth = p.isMega ? 6.2 : 3.6;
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

    // 5. GOLD PIN WELD SPARKS ON SNAP / ROTATE / DRILL
    for (const sp of this.sparks) {
      const a = Math.max(0, sp.life / sp.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 1.8 + a * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. DRAMATIC CHIP FUSION / OVERCLOCK CONVERGENCE RING VFX!
    for (const fr of this.fusionRings) {
      const p = 1 - Math.max(0, fr.ttl / fr.maxTtl);
      const cx = (fr.gx + 0.5) * cellW;
      const cy = (fr.gy + 0.5) * cellH;
      // Converging inner gold ring + expanding shockwave
      const rIn = cellW * (0.72 * (1 - Math.min(1, p * 2.2)));
      const rOut = cellW * (0.18 + p * 0.72);
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = fr.color;
      ctx.lineWidth = 3.5;
      if (rIn > 4) {
        ctx.beginPath();
        ctx.arc(cx, cy, rIn, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, rOut, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalCompositeOperation = 'source-over';
      ctx.font = '800 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(7, 13, 24, 0.92)';
      ctx.lineWidth = 3;
      ctx.strokeText(fr.label, cx, cy - 10 - p * 26);
      ctx.fillStyle = fr.color;
      ctx.fillText(fr.label, cx, cy - 10 - p * 26);
      ctx.globalCompositeOperation = 'lighter';
    }

    ctx.restore();
  }

  private handleCellTap(x: number, y: number) {
    const slotKind = this.sim.getSlotKind(x, y);

    // SOCKET DRILLING: Tap a `#` blocked chassis slot to unlock it permanently for this run!
    if (slotKind === 'blocked') {
      const drillCost = (this.run.freeSocketDrills || 0) > 0 ? 0 : 34;
      if (drillCost > 0 && this.run.scrap < drillCost) {
        this.onToast(`Blocked Chassis Bay — need ${drillCost} Scrap or Free Socket Drill to unlock!`);
        return;
      }
      if (drillCost === 0) {
        this.run.freeSocketDrills = Math.max(0, (this.run.freeSocketDrills || 0) - 1);
      } else {
        this.run.scrap -= drillCost;
      }
      this.run.unlockedSlots = this.run.unlockedSlots || [];
      this.run.unlockedSlots.push(`${x},${y}`);
      this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || [], this.run.unlockedSlots);
      this.triggerFusionVfx(x, y, 'SOCKET OPEN!', '#38BDF8');
      foleyAudio.playFusionLock();
      nativeBridge.haptic('heavy');
      this.onRunChanged();
      this.onToast(`Chassis Socket (${x},${y}) drilled open & ready for avionics!`);
      this.render(false);
      return;
    }

    const existing = this.run.placedChips.find((c) => c.x === x && c.y === y);

    // Case 1: Placing a Cargo chip onto socket (or Fusing if identical & < Lv.3!)
    if (this.selectedCargoIdx !== null) {
      const cargoId = this.run.cargoChips[this.selectedCargoIdx];
      const def = cargoId ? ITEMS_BY_ID[cargoId] : null;
      if (def) {
        if (def.category === 'relic') {
          this.onToast('Telemetry Relics activate automatically in your Relic Tray!');
          this.selectedCargoIdx = null;
          this.render(false);
          return;
        }
        if (existing && existing.itemId === def.id && (existing.level || 1) < 3) {
          this.pushUndoSnapshot();
          existing.level = (existing.level || 1) + 1;
          this.run.cargoChips.splice(this.selectedCargoIdx, 1);
          this.selectedCargoIdx = null;
          this.selectedCell = { x, y };
          foleyAudio.playFusionLock();
          nativeBridge.haptic('heavy');
          this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || [], this.run.unlockedSlots || []);
          this.triggerFusionVfx(x, y, `LV.${existing.level} +45%`, '#FACC15');
          this.onRunChanged();
          this.onToast(`FUSED ${def.name} → LV.${existing.level} (+45% Power)!`);
          this.render(false);
          return;
        }
        this.pushUndoSnapshot();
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
        this.lastSnappedCell = `${x},${y}`;
        if (this.showGuide) {
          this.showGuide = false;
          this.onDismissGuide?.();
        }
        this.spawnPinWeldSparks(x, y, 14, '#FACC15');
        foleyAudio.playChipSnap();
        nativeBridge.haptic('light');
        this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || [], this.run.unlockedSlots || []);
        this.onRunChanged();
        this.render(false);
        return;
      }
    }

    // Case 2: Move / Swap / Fuse / Rotate placed chip
    const selPlaced = this.getSelectedPlaced();
    if (selPlaced) {
      this.pushUndoSnapshot();
      if (selPlaced.x === x && selPlaced.y === y) {
        selPlaced.rot = ((selPlaced.rot + 1) & 3) as Direction;
        this.lastSnappedCell = `${x},${y}`;
        this.spawnPinWeldSparks(x, y, 8, '#38BDF8');
        foleyAudio.playSwitchClick(false);
        nativeBridge.haptic('light');
        this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || [], this.run.unlockedSlots || []);
        this.onRunChanged();
        this.render(false);
        return;
      }
      if (!existing) {
        selPlaced.x = x;
        selPlaced.y = y;
        this.selectedCell = { x, y };
        this.lastSnappedCell = `${x},${y}`;
        this.spawnPinWeldSparks(x, y, 12, '#FACC15');
        foleyAudio.playChipSnap();
      } else if (existing.itemId === selPlaced.itemId && (existing.level || 1) < 3) {
        existing.level = Math.min(3, (existing.level || 1) + (selPlaced.level || 1));
        this.run.placedChips = this.run.placedChips.filter((c) => c.uid !== selPlaced.uid);
        this.selectedCell = { x, y };
        this.triggerFusionVfx(x, y, `LV.${existing.level} FUSED!`, '#FACC15');
        foleyAudio.playFusionLock();
        nativeBridge.haptic('heavy');
        this.onToast(`FUSED ${ITEMS_BY_ID[existing.itemId]?.code || 'CHIP'} → LV.${existing.level}!`);
      } else {
        const ox = selPlaced.x;
        const oy = selPlaced.y;
        selPlaced.x = existing.x;
        selPlaced.y = existing.y;
        existing.x = ox;
        existing.y = oy;
        this.selectedCell = { x, y };
        this.lastSnappedCell = `${x},${y}`;
        this.spawnPinWeldSparks(x, y, 10, '#FACC15');
        foleyAudio.playChipSnap();
      }
      nativeBridge.haptic('light');
      this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || [], this.run.unlockedSlots || []);
      this.onRunChanged();
      this.render(false);
      return;
    }

    if (existing) {
      this.selectedCell = { x, y };
      foleyAudio.playSwitchClick(false);
      this.render(false);
    } else {
      this.selectedCell = null;
      this.render(false);
    }
  }

  private renderTrajectoryStrip(): string {
    const curW = this.run.wave;
    if (this.run.mode === 'boss_rush') {
      const nodes = [1, 2, 3, 4].map((w) => {
        const done = w < curW;
        const cur = w === curW;
        const cls = ['traj-node', 'boss', done ? 'done' : cur ? 'current' : 'future'].join(' ');
        return `<span class="${cls}" title="Boss Rush ${w}/4">B${w}</span>`;
      });
      return `
        <div class="traj-strip">
          <span class="traj-zone">RUSH</span>
          <div class="traj-line">${nodes.join('')}</div>
          <span class="traj-zone">APEX</span>
        </div>
      `;
    }
    const windowStart = Math.max(1, curW <= 10 ? 1 : curW - 4);
    const windowEnd = curW <= 10 ? 10 : windowStart + 9;
    const nodes: string[] = [];
    for (let w = windowStart; w <= windowEnd; w++) {
      const prof = getWaveBalanceProfile(w, this.run.mode);
      const done = w < curW;
      const cur = w === curW;
      const cls = [
        'traj-node',
        done ? 'done' : cur ? 'current' : 'future',
        prof.bossKind ? (prof.isMiniBoss ? 'mini-boss' : 'boss') : '',
      ]
        .filter(Boolean)
        .join(' ');
      const lbl = prof.bossKind ? (prof.isMiniBoss ? 'M' : 'B') : `${w}`;
      nodes.push(`<span class="${cls}" title="Wave ${w}${prof.bossTitle ? `: ${prof.bossTitle}` : ''}">${lbl}</span>`);
    }
    return `
      <div class="traj-strip">
        <span class="traj-zone">LEO</span>
        <div class="traj-line">${nodes.join('')}</div>
        <span class="traj-zone">${curW > 10 ? 'DEEP' : 'GEO'}</span>
      </div>
    `;
  }

  private openSynergyModal(tag: SynergyTag) {
    const info = SYNERGY_INFO[tag];
    if (!info) return;
    const count = this.sim.summary.synergyCounts[tag] || 0;
    const backdrop = document.createElement('div');
    backdrop.className = 'f7-modal-backdrop';
    backdrop.innerHTML = `
      <div class="f7-modal-card hw-panel">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
          <span class="tag-pill" style="background:${info.color};font-size:10px;padding:3px 7px;">${info.shortCode} • ${info.tag.toUpperCase()}</span>
          <span style="font-family:var(--font-mono);font-size:11px;font-weight:800;">INSTALLED: ${count}</span>
        </div>
        <p class="justified-copy" style="font-size:11.5px;margin-bottom:10px;">${info.description}</p>
        <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:12px;">
          ${info.tiers
            .map((t, i) => {
              const active = count >= t.count;
              return `
              <div style="padding:7px 9px;border-radius:6px;border:1.5px solid ${active ? info.color : 'var(--border-subtle)'};background:${active ? 'rgba(245,158,11,0.12)' : 'var(--bg-recess)'};opacity:${active ? 1 : 0.65};">
                <div style="font-family:var(--font-mono);font-size:9.5px;font-weight:800;color:${active ? 'var(--accent-orange)' : 'var(--ink-muted)'};">
                  TIER ${i + 1} (${t.count} PCS) ${active ? '• ACTIVE ★' : ''}
                </div>
                <div style="font-size:11px;font-weight:600;margin-top:2px;">${t.summary}</div>
              </div>
            `;
            })
            .join('')}
        </div>
        <button class="hw-btn primary" id="syn-close" style="width:100%;">CLOSE</button>
      </div>
    `;
    document.body.appendChild(backdrop);
    (backdrop.querySelector('#syn-close') as HTMLButtonElement).onclick = () => backdrop.remove();
    backdrop.onclick = (e) => {
      if (e.target === backdrop) backdrop.remove();
    };
  }

  private render(triggerDealAnim = false) {
    if (triggerDealAnim) this.dealAnimGen++;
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
    const waveProf = getWaveBalanceProfile(this.run.wave, this.run.mode);
    const isBossNext = waveProf.bossKind !== null;
    const freeReroll = this.isFreeRerollAvailable();
    const labCharges = this.run.overclockLabCharges || 0;
    const freeDrills = this.run.freeSocketDrills || 0;
    const snapCell = this.lastSnappedCell;
    this.lastSnappedCell = null;

    this.host.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:5px;height:100%;min-height:0;">
        <!-- TOP HEADER WITH LIVE SIMULATED DPS + MINI WEAPON TEST + INSPECT TOGGLE -->
        <div class="hw-panel compact" style="display:flex;align-items:center;justify-content:space-between;gap:5px;">
          <div style="min-width:0;flex:1;">
            <div class="hw-kicker">AVIONICS BAY // WAVE ${this.run.wave}${labCharges > 0 ? ` • <span style="color:#a855f7;">LAB LV+1 (${labCharges})</span>` : ''}</div>
            <div style="font-size:10.5px;font-weight:800;display:flex;gap:7px;font-family:var(--font-mono);flex-wrap:wrap;">
              <span>WPN <strong style="color:${sum.connectedWeaponCount === sum.totalWeaponCount ? '#16a34a' : '#dc2626'}">${sum.connectedWeaponCount}/${sum.totalWeaponCount}</strong></span>
              <span>DPS <strong style="color:var(--accent-cobalt);">${sum.estimatedDps}</strong></span>
              <span>HEAT <strong style="color:${heatColor}">${sum.netHeatPerSec >= 0 ? '+' : ''}${sum.netHeatPerSec}</strong></span>
            </div>
          </div>
          <canvas id="cb-mini-test" width="64" height="38" class="mini-weapon-test-cv" title="Live Circuit Firing Preview"></canvas>
          <button class="hw-btn sm ${this.inspectMode ? 'primary' : ''}" id="cb-inspect" title="Signal-Flow & Thermal Heat Map" style="min-height:30px;padding:0 6px;font-size:9px;">
            ${this.inspectMode ? 'HEAT✓' : 'INSPECT'}
          </button>
          <div class="currency-pill">
            <img src="./assets/sprites/pickup_titanium.png" alt="Scrap" />
            <span>${this.run.scrap}</span>
          </div>
        </div>

        <!-- CLICKABLE SYNERGY BREAKDOWN PILLS & BOSS RELICS STRIP -->
        <div style="display:flex;gap:4px;flex-wrap:wrap;padding:0 2px;align-items:center;">
          ${sum.activeSynergies
            .slice(0, 5)
            .map((syn) => {
              const info = SYNERGY_INFO[syn.tag];
              return `<button class="tag-pill tag-pill-btn" data-syn-tag="${syn.tag}" title="Tap for ${syn.tag} synergy tiers" style="background:${info.color};opacity:${syn.tier > 0 ? 1 : 0.72};">${info.shortCode} ${syn.count}${syn.tier > 0 ? ` ★${syn.tier}` : ''}</button>`;
            })
            .join('')}
          ${(this.run.bossRelicIds || [])
            .map((id) => `<span class="tag-pill" style="background:#b45309;border:1px solid #fde047;">★ ${BOSS_RELICS_BY_ID[id]?.code || id}</span>`)
            .join('')}
        </div>

        <!-- LIVE 5x5 MACHINED ALUMINUM CIRCUIT GRID (DRAG-WIRE + SOCKET DRILL + SPARKS!) -->
        <div class="hw-panel compact" style="padding:5px;">
          <div class="circuit-stage-wrap">
            <div class="circuit-grid" id="cb-grid">
              ${ship.layout
                .map((slot) => {
                  const effKind = this.sim.getSlotKind(slot.x, slot.y);
                  const chip = this.run.placedChips.find((c) => c.x === slot.x && c.y === slot.y);
                  const def = chip ? ITEMS_BY_ID[chip.itemId] : null;
                  const isSel = this.selectedCell?.x === slot.x && this.selectedCell?.y === slot.y;
                  const isValidDrop =
                    effKind !== 'blocked' && (this.selectedCargoIdx !== null || (selPlaced && !isSel));
                  const isUnpowered =
                    chip && def && (def.category === 'weapon' || def.category === 'satellite') && !sum.poweredUids.has(chip.uid);
                  const justSnapped = snapCell === `${slot.x},${slot.y}`;

                  const cls = [
                    'circuit-cell',
                    effKind === 'blocked' ? 'blocked drillable' : '',
                    effKind === 'reactor_bay' ? 'reactor-bay' : '',
                    effKind === 'weapon_hardpoint' ? 'weapon-hp' : '',
                    isSel ? 'selected' : '',
                    isValidDrop && !chip ? 'valid-drop' : '',
                    justSnapped ? 'chip-snap-pop' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');

                  let inner = '';
                  if (effKind === 'blocked') {
                    inner = `<span class="slot-hint drill-hint">${freeDrills > 0 ? 'DRILL<br/>FREE' : 'DRILL<br/>34 Ti'}</span>`;
                  } else if (chip && def) {
                    const outDirs = getWorldOutPorts(def, chip.rot);
                    const pips = outDirs.map((d) => `<span class="port-pip dir-${d}"></span>`).join('');
                    const capBadge =
                      def.logicType === 'capacitor_bank'
                        ? `<span class="cap-charge-badge">${chip.storedCharge}/${this.sim.hasBossRelic('br_rapid_cap') ? 2 : def.stats.chargeNeeded || 3}</span>`
                        : '';
                    const lvBadge = (chip.level || 1) > 1 ? `<span class="lv-badge">L${chip.level}</span>` : '';
                    const noPwrBadge = isUnpowered ? `<span class="nopwr-led">NO PWR</span>` : '';
                    const heatVal = def.stats.heatDelta || 0;
                    const inspectBadge =
                      this.inspectMode && heatVal !== 0
                        ? `<span class="inspect-heat-tag ${heatVal > 0 ? 'hot' : 'cool'}">${heatVal > 0 ? `+${heatVal}H` : `${heatVal}C`}</span>`
                        : '';
                    const synColor = SYNERGY_INFO[def.tags[0]]?.color || '#38bdf8';
                    inner = `
                      <div class="chip-art-icon" style="background-position:${chipAtlasBgPos(def.iconIndex)};border-top:2px solid ${synColor};"></div>
                      ${pips}
                      ${capBadge}
                      ${lvBadge}
                      ${inspectBadge}
                      ${noPwrBadge}
                    `;
                  } else if (effKind === 'reactor_bay') {
                    inner = `<span class="slot-hint">CORE<br/>+25%</span>`;
                  } else if (effKind === 'weapon_hardpoint') {
                    inner = `<span class="slot-hint">POD<br/>+35%</span>`;
                  }
                  return `<div class="${cls}" data-x="${slot.x}" data-y="${slot.y}">${inner}</div>`;
                })
                .join('')}
              <canvas class="circuit-trace-canvas" id="cb-trace-cv"></canvas>
            </div>
          </div>

          <!-- SELECTED MODULE TELEMETRY & UNDO / AUTO ALL / ROTATE / AUTO / LAB LV+1 / BOX / SELL -->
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
              <div style="display:flex;gap:3px;flex-shrink:0;flex-wrap:wrap;justify-content:flex-end;">
                ${
                  selPlaced
                    ? `
                  ${labCharges > 0 && (selPlaced.level || 1) < 3 ? `<button class="hw-btn sm primary" id="cb-lab-up" style="background:#7c3aed;border-color:#c4b5fd;">LAB LV+1</button>` : ''}
                  <button class="hw-btn sm" id="cb-rotate" title="Rotate 90°">ROT</button>
                  <button class="hw-btn sm" id="cb-auto" title="Smart auto-orient outputs">AUTO</button>
                  <button class="hw-btn sm" id="cb-store">BOX</button>
                  <button class="hw-btn sm" id="cb-sell">+${Math.round(selDef.cost * 0.5 * (selPlaced.level || 1))}</button>
                `
                    : `<button class="hw-btn sm" id="cb-cancel-cargo">CANCEL</button>`
                }
              </div>
            `
                : `
              <div style="flex:1;min-width:0;font-size:9.8px;color:var(--ink-muted);line-height:1.25;">
                <strong>Drag or tap</strong> chips to wire live. Tap dark <strong>DRILL</strong> tiles to unlock extra slots!
              </div>
              <div style="display:flex;gap:3px;flex-shrink:0;">
                <button class="hw-btn sm" id="cb-undo" ${this.undoStack.length === 0 ? 'disabled' : ''} title="Undo previous layout change">UNDO</button>
                <button class="hw-btn sm" id="cb-auto-all" title="Auto-optimize all chip rotations for max live DPS">AUTO ALL</button>
              </div>
            `
            }
          </div>
        </div>

        <!-- GUIDED 10-SECOND CIRCUIT MICRO-TUTORIAL (FIRST RUN ONLY) -->
        ${
          this.showGuide && this.run.cargoChips.length > 0
            ? `
          <div class="guided-circuit-banner">
            <div style="flex:1;min-width:0;">
              <strong>QUICK CIRCUIT GUIDE:</strong> Drag or tap <strong>[LG-17 Capacitor]</strong> in Cargo Bay onto any socket to store 3 pulses for a <strong>Mega-Discharge</strong>!
            </div>
            <button class="hw-btn sm" id="cb-dismiss-guide" style="flex-shrink:0;">GOT IT</button>
          </div>
        `
            : ''
        }

        <!-- CARGO BAY + FOUNDRY BENCH + VISUAL ORBITAL TRAJECTORY MAP -->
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
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;gap:4px;">
              <div class="hw-kicker">FOUNDRY BENCH${this.tech?.benchDiscountPct ? ` (−${this.tech.benchDiscountPct}%)` : ''}</div>
              <div style="display:flex;gap:3px;flex-shrink:0;">
                <button class="hw-btn sm ${this.run.benchLocked ? 'primary' : ''}" id="cb-lock-bench" title="Freeze these 3 cards across next wave">
                  ${this.run.benchLocked ? 'LOCKED ★' : 'LOCK'}
                </button>
                <button class="hw-btn sm" id="cb-reroll" ${!freeReroll && this.run.scrap < this.run.rerollCost ? 'disabled' : ''}>
                  ${freeReroll ? 'FREE ROLL' : `ROLL (${this.run.rerollCost})`}
                </button>
                ${extraDraftAvailable ? `<button class="hw-btn sm primary" id="cb-ad-draft">+1 AD</button>` : ''}
              </div>
            </div>
            <div class="draft-row" data-gen="${this.dealAnimGen}">
              ${this.run.draftOffers
                .map((id, idx) => {
                  const item = ITEMS_BY_ID[id];
                  if (!item) return `<div style="opacity:0.35;text-align:center;font-size:10px;padding:18px 0;">ACQUIRED</div>`;
                  const price = this.getChipCost(item);
                  const canAfford = this.run.scrap >= price;
                  const existingMatch = this.run.placedChips.find((c) => c.itemId === item.id && (c.level || 1) < 3);
                  const primaryColor = SYNERGY_INFO[item.tags[0]]?.color || '#0284c7';
                  const dealCls = triggerDealAnim ? 'pcb-card-deal' : '';
                  return `
                  <div class="pcb-card rarity-${item.rarity} ${dealCls}" data-buy="${idx}" style="opacity:${canAfford ? 1 : 0.62};animation-delay:${idx * 65}ms;">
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
                      ${existingMatch ? `FUSE ${price}` : `${price} SCRAP`}
                    </div>
                  </div>
                `;
                })
                .join('')}
            </div>
          </div>

          <!-- VISUAL BRANCHING ORBITAL TRAJECTORY MAP (LEO -> MEO -> GEO) -->
          <div class="hw-panel compact">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:3px;">
              <div class="hw-kicker">ORBITAL TRAJECTORY MAP // WAVE ${this.run.wave}</div>
              <span style="font-family:var(--font-mono);font-size:8.5px;color:var(--accent-cobalt);font-weight:700;">
                ${isBossNext ? (waveProf.isMiniBoss ? 'MINI-BOSS SECTOR' : 'BOSS STATION') : 'BRANCHING SECTOR'}
              </span>
            </div>
            ${this.renderTrajectoryStrip()}
            ${
              !isBossNext
                ? `
              <div class="route-pick-row" style="margin-top:5px;">
                ${routes
                  .map((rid) => {
                    const r = ORBIT_ROUTES[rid] || ORBIT_ROUTES.asteroid_belt;
                    const active = this.run.selectedRoute === rid;
                    return `
                    <button class="route-pill-btn ${active ? 'active' : ''}" data-route="${rid}">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
                        <strong style="font-size:9.8px;">${r.title}</strong>
                        <span class="tag-pill" style="background:${r.color};font-size:7.2px;">${r.tag}</span>
                      </div>
                      <div style="font-size:8.8px;opacity:0.82;text-align:left;line-height:1.18;">${r.description}</div>
                    </button>
                  `;
                  })
                  .join('')}
              </div>
            `
                : `
              <div style="margin-top:4px;padding:5px 7px;border-radius:5px;background:rgba(220,38,38,0.12);border:1px solid rgba(220,38,38,0.35);font-size:9.5px;color:var(--ink-primary);">
                <strong style="color:#dc2626;">INCOMING: ${waveProf.bossTitle}</strong> — Destroy active rim pylons first to weaken core armor and unlock a Boss Telemetry Relic!
              </div>
            `
            }
          </div>
        </div>

        <button class="hw-btn primary" id="cb-launch" style="width:100%;min-height:44px;font-size:13.5px;">
          LAUNCH WAVE ${this.run.wave}${isBossNext ? ` — ${waveProf.isMiniBoss ? 'MINI-BOSS' : 'BOSS STATION'}` : ''} ▶
        </button>
      </div>
    `;

    this.gridEl = this.host.querySelector('#cb-grid');
    this.traceCanvas = this.host.querySelector('#cb-trace-cv');
    this.miniTestCanvas = this.host.querySelector('#cb-mini-test');

    const inspBtn = this.host.querySelector('#cb-inspect') as HTMLButtonElement | null;
    if (inspBtn) {
      inspBtn.onclick = () => {
        this.inspectMode = !this.inspectMode;
        foleyAudio.playSwitchClick(this.inspectMode);
        this.render(false);
      };
    }

    const undoBtn = this.host.querySelector('#cb-undo') as HTMLButtonElement | null;
    if (undoBtn) {
      undoBtn.onclick = () => this.performUndo();
    }

    const autoAllBtn = this.host.querySelector('#cb-auto-all') as HTMLButtonElement | null;
    if (autoAllBtn) {
      autoAllBtn.onclick = () => this.autoOrientAll();
    }

    const lockBtn = this.host.querySelector('#cb-lock-bench') as HTMLButtonElement | null;
    if (lockBtn) {
      lockBtn.onclick = () => {
        this.run.benchLocked = !this.run.benchLocked;
        foleyAudio.playSwitchClick(this.run.benchLocked);
        this.onRunChanged();
        this.onToast(this.run.benchLocked ? 'Foundry Bench LOCKED — offers preserved after next wave!' : 'Foundry Bench unlocked.');
        this.render(false);
      };
    }

    const dismissGuideBtn = this.host.querySelector('#cb-dismiss-guide') as HTMLButtonElement | null;
    if (dismissGuideBtn) {
      dismissGuideBtn.onclick = () => {
        this.showGuide = false;
        this.onDismissGuide?.();
        foleyAudio.playSwitchClick(false);
        this.render(false);
      };
    }

    this.host.querySelectorAll<HTMLElement>('[data-syn-tag]').forEach((btn) => {
      btn.onclick = () => {
        foleyAudio.playSwitchClick(false);
        this.openSynergyModal(btn.dataset.synTag as SynergyTag);
      };
    });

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
        this.render(false);
      };
    });

    this.host.querySelectorAll<HTMLElement>('[data-buy]').forEach((card) => {
      card.onclick = () => this.onBuyOffer(Number(card.dataset.buy));
    });

    this.host.querySelectorAll<HTMLElement>('[data-route]').forEach((btn) => {
      btn.onclick = () => {
        const rid = btn.dataset.route as OrbitRouteId;
        this.run.selectedRoute = rid;
        foleyAudio.playSwitchClick(false);
        this.onRunChanged();
        this.render(false);
      };
    });

    const labBtn = this.host.querySelector('#cb-lab-up') as HTMLButtonElement | null;
    if (labBtn && selPlaced && (this.run.overclockLabCharges || 0) > 0 && (selPlaced.level || 1) < 3) {
      labBtn.onclick = () => {
        this.run.overclockLabCharges = Math.max(0, (this.run.overclockLabCharges || 0) - 1);
        selPlaced.level = Math.min(3, (selPlaced.level || 1) + 1);
        this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || [], this.run.unlockedSlots || []);
        this.triggerFusionVfx(selPlaced.x, selPlaced.y, `LAB LV.${selPlaced.level}!`, '#A855F7');
        foleyAudio.playFusionLock();
        nativeBridge.haptic('heavy');
        this.onRunChanged();
        this.onToast(`Overclock Lab upgraded ${ITEMS_BY_ID[selPlaced.itemId]?.name || 'Chip'} → LV.${selPlaced.level}!`);
        this.render(false);
      };
    }

    const rotBtn = this.host.querySelector('#cb-rotate') as HTMLButtonElement | null;
    if (rotBtn && selPlaced) {
      rotBtn.onclick = () => {
        this.pushUndoSnapshot();
        selPlaced.rot = ((selPlaced.rot + 1) & 3) as Direction;
        this.lastSnappedCell = `${selPlaced.x},${selPlaced.y}`;
        this.spawnPinWeldSparks(selPlaced.x, selPlaced.y, 10, '#38BDF8');
        foleyAudio.playSwitchClick(false);
        nativeBridge.haptic('light');
        this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || [], this.run.unlockedSlots || []);
        this.onRunChanged();
        this.render(false);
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
        this.pushUndoSnapshot();
        this.run.placedChips = this.run.placedChips.filter((c) => c.uid !== selPlaced.uid);
        this.run.cargoChips.push(selPlaced.itemId);
        this.selectedCell = null;
        foleyAudio.playSwitchClick(false);
        this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || [], this.run.unlockedSlots || []);
        this.onRunChanged();
        this.render(false);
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
        this.sim.syncLoadout(this.run.placedChips, this.run.relicIds, this.run.bossRelicIds || [], this.run.unlockedSlots || []);
        this.onRunChanged();
        this.render(false);
      };
    }

    const cancelCargo = this.host.querySelector('#cb-cancel-cargo') as HTMLButtonElement | null;
    if (cancelCargo) {
      cancelCargo.onclick = () => {
        this.selectedCargoIdx = null;
        this.render(false);
      };
    }

    const rerollBtn = this.host.querySelector('#cb-reroll') as HTMLButtonElement | null;
    if (rerollBtn) {
      rerollBtn.onclick = () => this.onRerollDraft();
    }

    const adDraftBtn = this.host.querySelector('#cb-ad-draft') as HTMLButtonElement | null;
    if (adDraftBtn) {
      adDraftBtn.onclick = async () => {
        const addedId = await this.onRequestExtraDraftAd();
        if (addedId) this.refresh(true);
      };
    }

    const launchBtn = this.host.querySelector('#cb-launch') as HTMLButtonElement | null;
    if (launchBtn) {
      launchBtn.onclick = () => {
        if (this.sim.summary.connectedWeaponCount === 0) {
          this.onToast('Warning: 0 weapons connected! Route a gold trace from your Reactor to a Weapon.');
        }
        foleyAudio.playSwitchClick(true);
        nativeBridge.haptic('medium');
        this.onLaunchWave();
      };
    }
  }
}
