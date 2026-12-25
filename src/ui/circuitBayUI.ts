/**
 * Interactive Internal Avionics Circuit-Wiring Bay (Between Orbital Waves)
 * Features:
 *  - Machined aluminum 5x5 socket grid with Blender-baked gold contact pins
 *  - Live animated fiber-optic & electric-gold pulse canvas preview showing exact
 *    signal routing through Splitters, 3-Pulse Capacitor Banks, Overclock Amplifiers,
 *    Cryo Heat-Sinks, Loopback Relays, Frequency Shifters, and Weapon Pods!
 *  - Tap-to-place, tap-to-rotate 90°, swap/move, store in cargo, sell scrap,
 *    Foundry 3-Chip Draft + Re-roll + opt-in Rewarded Ad Extra Chip Draft!
 */

import { ITEMS_BY_ID, SYNERGY_INFO } from '../data/itemsCatalog';
import { SHIPS_BY_ID } from '../data/shipsAndModes';
import { CircuitSimulator, getWorldOutPorts } from '../engine/circuitEngine';
import { foleyAudio } from '../services/audioEngine';
import { nativeBridge } from '../services/nativeBridge';
import type { ActiveRunState, Direction, ItemDef, PlacedChip } from '../types';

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
  private rafId = 0;
  private lastTs = 0;
  private simSec = 0;
  private traceCanvas: HTMLCanvasElement | null = null;
  private gridEl: HTMLElement | null = null;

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
      opts.hangarReactorLevel
    );
    this.render();
    this.startLoop();
  }

  destroy() {
    cancelAnimationFrame(this.rafId);
  }

  refresh() {
    this.sim.syncLoadout(this.run.placedChips, this.run.relicIds);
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

    // 1. Draw sleek dual-rail copper/gold PCB conductive bus traces between linked adjacent nodes
    ctx.save();
    for (const chip of this.run.placedChips) {
      const def = ITEMS_BY_ID[chip.itemId];
      if (!def) continue;
      const sx = (chip.x + 0.5) * cellW;
      const sy = (chip.y + 0.5) * cellH;
      const outDirs = getWorldOutPorts(def, chip.rot);
      for (const dir of outDirs) {
        const tx = chip.x + DIR_DX[dir];
        const ty = chip.y + DIR_DY[dir];
        const target = this.sim.getChipAt(tx, ty);
        if (!target) continue;
        const ex = (tx + 0.5) * cellW;
        const ey = (ty + 0.5) * cellH;
        // Soft outer fiber-optic copper glow rail
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.28)';
        ctx.lineWidth = 7.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        // Precision 24k gold PCB center trace
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.92)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        // Sleek directional chevron arrow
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

    // 2. Draw sleek elongated glowing fiber-optic laser light packets zipping along traces!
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

      // Tiny crisp incandescent leading spark
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(hx, hy, p.isMega ? 3.2 : 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Draw crisp arrival trigger halos on active weapons & capacitor banks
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

    // Case 1: Placing a selected Cargo Chip onto this socket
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
        // Swap existing chip back to cargo if occupied
        if (existing) {
          this.run.cargoChips.splice(this.selectedCargoIdx, 1, existing.itemId);
          existing.itemId = def.id;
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
        this.sim.syncLoadout(this.run.placedChips, this.run.relicIds);
        this.onRunChanged();
        this.render();
        return;
      }
    }

    // Case 2: Moving a previously selected placed chip to an empty or occupied cell (or rotating if tapped again!)
    const selPlaced = this.getSelectedPlaced();
    if (selPlaced) {
      if (selPlaced.x === x && selPlaced.y === y) {
        // Second tap on same chip rotates signal outputs 90 degrees clockwise!
        selPlaced.rot = ((selPlaced.rot + 1) & 3) as Direction;
        foleyAudio.playSwitchClick(false);
        nativeBridge.haptic('light');
        this.sim.syncLoadout(this.run.placedChips, this.run.relicIds);
        this.onRunChanged();
        this.render();
        return;
      }
      if (!existing) {
        selPlaced.x = x;
        selPlaced.y = y;
        this.selectedCell = { x, y };
        foleyAudio.playChipSnap();
        nativeBridge.haptic('light');
        this.sim.syncLoadout(this.run.placedChips, this.run.relicIds);
        this.onRunChanged();
        this.render();
        return;
      } else {
        // Swap two placed chips cleanly
        const ox = selPlaced.x;
        const oy = selPlaced.y;
        selPlaced.x = existing.x;
        selPlaced.y = existing.y;
        existing.x = ox;
        existing.y = oy;
        this.selectedCell = { x, y };
        foleyAudio.playChipSnap();
        nativeBridge.haptic('light');
        this.sim.syncLoadout(this.run.placedChips, this.run.relicIds);
        this.onRunChanged();
        this.render();
        return;
      }
    }

    // Case 3: Select tapped chip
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

    const heatColor = sum.netHeatPerSec > 10 ? '#DC2626' : sum.netHeatPerSec > 4 ? '#D97706' : '#0891B2';
    const extraDraftAvailable = this.run.extraDraftUsedWave !== this.run.wave;

    this.host.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:6px;height:100%;min-height:0;">
        <!-- TOP HEADER STRIP -->
        <div class="hw-panel compact" style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
          <div>
            <div class="hw-kicker">AVIONICS BAY // WAVE ${this.run.wave} READY</div>
            <div style="font-size:12px;font-weight:800;display:flex;gap:10px;font-family:var(--font-mono);">
              <span>WEAPONS: <strong style="color:${sum.connectedWeaponCount === sum.totalWeaponCount ? '#16a34a' : '#ea580c'}">${sum.connectedWeaponCount}/${sum.totalWeaponCount}</strong></span>
              <span>THERMAL: <strong style="color:${heatColor}">${sum.netHeatPerSec >= 0 ? '+' : ''}${sum.netHeatPerSec}</strong></span>
            </div>
          </div>
          <div class="currency-pill">
            <img src="./assets/sprites/pickup_titanium.png" alt="Scrap" />
            <span>${this.run.scrap}</span>
          </div>
        </div>

        <!-- SYNERGY TAGS BAR -->
        <div style="display:flex;gap:4px;flex-wrap:wrap;padding:0 2px;">
          ${sum.activeSynergies
            .slice(0, 5)
            .map((syn) => {
              const info = SYNERGY_INFO[syn.tag];
              return `<span class="tag-pill" style="background:${info.color};opacity:${syn.tier > 0 ? 1 : 0.65};">${info.shortCode} ${syn.count}${syn.tier > 0 ? ` ★${syn.tier}` : ''}</span>`;
            })
            .join('')}
        </div>

        <!-- LIVE 5x5 MACHINED ALUMINUM CIRCUIT GRID -->
        <div class="hw-panel compact" style="padding:6px;">
          <div class="circuit-stage-wrap">
            <div class="circuit-grid" id="cb-grid">
              ${ship.layout
                .map((slot) => {
                  const chip = this.run.placedChips.find((c) => c.x === slot.x && c.y === slot.y);
                  const def = chip ? ITEMS_BY_ID[chip.itemId] : null;
                  const isSel = this.selectedCell?.x === slot.x && this.selectedCell?.y === slot.y;
                  const isValidDrop =
                    slot.kind !== 'blocked' && (this.selectedCargoIdx !== null || (selPlaced && !isSel));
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
                        ? `<span class="cap-charge-badge">${chip.storedCharge}/${def.stats.chargeNeeded || 3}</span>`
                        : '';
                    inner = `
                      <div class="chip-art-icon" style="background-position:${chipAtlasBgPos(def.iconIndex)};"></div>
                      ${pips}
                      ${capBadge}
                    `;
                  } else if (slot.kind === 'reactor_bay') {
                    inner = `<span style="font-family:var(--font-mono);font-size:9px;font-weight:800;opacity:0.55;">CORE</span>`;
                  } else if (slot.kind === 'weapon_hardpoint') {
                    inner = `<span style="font-family:var(--font-mono);font-size:9px;font-weight:800;opacity:0.55;">POD</span>`;
                  }
                  return `<div class="${cls}" data-x="${slot.x}" data-y="${slot.y}">${inner}</div>`;
                })
                .join('')}
              <canvas class="circuit-trace-canvas" id="cb-trace-cv"></canvas>
            </div>
          </div>

          <!-- SELECTED MODULE TELEMETRY & ROTATE / CARGO / SELL CONTROLS -->
          <div style="margin-top:5px;padding-top:5px;border-top:1px solid var(--border-subtle);min-height:46px;display:flex;align-items:center;justify-content:space-between;gap:6px;">
            ${
              selDef
                ? `
              <div style="flex:1;min-width:0;">
                <div style="font-size:11px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  [${selDef.code}] ${selDef.name}
                </div>
                <div style="font-size:10px;color:var(--ink-secondary);line-height:1.25;">${selDef.description}</div>
              </div>
              <div style="display:flex;gap:4px;flex-shrink:0;">
                ${
                  selPlaced
                    ? `
                  <button class="hw-btn sm" id="cb-rotate" title="Rotate output pins 90°">ROT 90°</button>
                  <button class="hw-btn sm" id="cb-store">CARGO</button>
                  <button class="hw-btn sm" id="cb-sell">+${Math.round(selDef.cost * 0.5)}</button>
                `
                    : `<button class="hw-btn sm" id="cb-cancel-cargo">CANCEL</button>`
                }
              </div>
            `
                : `
              <div style="font-size:11px;color:var(--ink-muted);line-height:1.3;">
                Tap any installed chip to <strong>rotate 90°</strong> or move it. Tap a Cargo or Foundry chip below, then tap an empty socket to wire it live.
              </div>
            `
            }
          </div>
        </div>

        <!-- CARGO TRAY + FOUNDRY DRAFT BENCH (COMPACT SCROLLABLE SECTION) -->
        <div class="screen-scroll" style="display:flex;flex-direction:column;gap:6px;">
          ${
            this.run.cargoChips.length > 0
              ? `
            <div class="hw-panel compact">
              <div class="hw-kicker" style="margin-bottom:3px;">CARGO BAY (${this.run.cargoChips.length}) — TAP TO MOUNT</div>
              <div class="chip-strip">
                ${this.run.cargoChips
                  .map((id, idx) => {
                    const item = ITEMS_BY_ID[id];
                    if (!item) return '';
                    return `
                    <button class="cargo-chip-btn ${this.selectedCargoIdx === idx ? 'selected' : ''}" data-cargo="${idx}">
                      <div class="pcb-card-icon" style="width:34px;height:34px;margin:0;background-position:${chipAtlasBgPos(item.iconIndex)};"></div>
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
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:5px;">
              <div class="hw-kicker">FOUNDRY AVIONICS BENCH</div>
              <div style="display:flex;gap:4px;">
                <button class="hw-btn sm" id="cb-reroll" ${this.run.scrap < this.run.rerollCost ? 'disabled' : ''}>
                  REROLL (${this.run.rerollCost})
                </button>
                ${
                  extraDraftAvailable
                    ? `<button class="hw-btn sm primary" id="cb-ad-draft">+1 CHIP (AD)</button>`
                    : ''
                }
              </div>
            </div>
            <div class="draft-row">
              ${this.run.draftOffers
                .map((id, idx) => {
                  const item = ITEMS_BY_ID[id];
                  if (!item) return `<div style="opacity:0.35;text-align:center;font-size:10px;padding:18px 0;">ACQUIRED</div>`;
                  const canAfford = this.run.scrap >= item.cost;
                  return `
                  <div class="pcb-card rarity-${item.rarity}" data-buy="${idx}" style="opacity:${canAfford ? 1 : 0.6};">
                    <div class="pcb-card-icon" style="background-position:${chipAtlasBgPos(item.iconIndex)};"></div>
                    <div style="font-size:10px;font-weight:800;line-height:1.15;min-height:24px;">${item.name}</div>
                    <div style="display:flex;gap:2px;flex-wrap:wrap;justify-content:center;margin:3px 0;">
                      ${item.tags
                        .map((t) => `<span class="tag-pill" style="background:${SYNERGY_INFO[t].color};font-size:8px;">${SYNERGY_INFO[t].shortCode}</span>`)
                        .join('')}
                    </div>
                    <div style="font-family:var(--font-mono);font-size:10px;font-weight:800;color:${canAfford ? 'var(--accent-orange)' : 'var(--accent-danger)'};">
                      ${item.cost} SCRAP
                    </div>
                  </div>
                `;
                })
                .join('')}
            </div>
          </div>
        </div>

        <!-- LAUNCH NEXT ORBITAL WAVE BUTTON -->
        <button class="hw-btn primary" id="cb-launch" style="width:100%;min-height:46px;font-size:14px;">
          LAUNCH WAVE ${this.run.wave}${this.run.wave % 5 === 0 ? ' — STATION BOSS' : ''} ▶
        </button>
      </div>
    `;

    this.gridEl = this.host.querySelector('#cb-grid');
    this.traceCanvas = this.host.querySelector('#cb-trace-cv');

    this.host.querySelectorAll<HTMLElement>('.circuit-cell').forEach((cell) => {
      cell.onclick = () => {
        const x = Number(cell.dataset.x);
        const y = Number(cell.dataset.y);
        this.handleCellTap(x, y);
      };
    });

    this.host.querySelectorAll<HTMLElement>('[data-cargo]').forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.cargo);
        this.selectedCargoIdx = this.selectedCargoIdx === idx ? null : idx;
        this.selectedCell = null;
        foleyAudio.playSwitchClick(false);
        this.render();
      };
    });

    this.host.querySelectorAll<HTMLElement>('[data-buy]').forEach((card) => {
      card.onclick = () => {
        const idx = Number(card.dataset.buy);
        this.onBuyOffer(idx);
      };
    });

    const rotBtn = this.host.querySelector('#cb-rotate') as HTMLButtonElement | null;
    if (rotBtn && selPlaced) {
      rotBtn.onclick = () => {
        selPlaced.rot = ((selPlaced.rot + 1) & 3) as Direction;
        foleyAudio.playSwitchClick(false);
        nativeBridge.haptic('light');
        this.sim.syncLoadout(this.run.placedChips, this.run.relicIds);
        this.onRunChanged();
        this.render();
      };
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
        this.sim.syncLoadout(this.run.placedChips, this.run.relicIds);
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
        const refund = Math.round(selDef.cost * 0.5);
        this.run.scrap += refund;
        this.selectedCell = null;
        foleyAudio.playScrapClink();
        this.sim.syncLoadout(this.run.placedChips, this.run.relicIds);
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
    if (rerollBtn) {
      rerollBtn.onclick = () => this.onRerollDraft();
    }

    const adDraftBtn = this.host.querySelector('#cb-ad-draft') as HTMLButtonElement | null;
    if (adDraftBtn) {
      adDraftBtn.onclick = async () => {
        const wonId = await this.onRequestExtraDraftAd();
        if (wonId) {
          this.sim.syncLoadout(this.run.placedChips, this.run.relicIds);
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
