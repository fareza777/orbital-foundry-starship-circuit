/**
 * Strict Salaf Principle Aerospace Foley & Mechanical Ambient Engine
 * ZERO Music / ZERO Melodies / ZERO Musical Instruments!
 * Synthesizes pure non-musical aerospace engineering foley via Web Audio API:
 *   - Soft cabin avionics cooling-fan airflow bed (bandpass-filtered white/pink noise)
 *   - Crisp guarded aviation toggle-switch mechanical clicks
 *   - Pneumatic cold-gas RCS thruster puffs
 *   - Electromagnetic railgun crack & high-voltage capacitor discharge snap
 *   - Focused solar beam thermal hiss
 *   - Kinetic flak cannon muffled mechanical thump
 *   - Metallic titanium scrap pickup clink (non-pitched inharmonic metallic transient)
 *   - Muted hull impact vibration & boss core mechanical shatter
 */

class AerospaceFoleyAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambientGain: GainNode | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;
  private sfxEnabled = true;
  private ambientEnabled = true;
  private unlocked = false;
  private lastShotAt = 0;
  private lastPickupAt = 0;

  configure(sfxEnabled: boolean, ambientEnabled: boolean) {
    this.sfxEnabled = sfxEnabled;
    this.ambientEnabled = ambientEnabled;
    this.updateAmbientState();
  }

  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    this.updateAmbientState();
  }

  private buildNoiseBuffer() {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 2.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Soft pink-weighted airflow noise for realistic spacecraft cabin ventilation
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.12) * 0.55;
    }
    this.noiseBuffer = buf;
  }

  private updateAmbientState() {
    if (!this.ctx || !this.unlocked) return;
    if (this.ambientEnabled) {
      if (!this.ambientSource && this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        src.loop = true;

        // Bandpass filter emulating quiet orbital avionics rack cooling fan airflow
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 340;
        lp.Q.value = 0.7;

        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 65;

        const gain = this.ctx.createGain();
        gain.gain.value = 0.045;

        src.connect(hp);
        hp.connect(lp);
        lp.connect(gain);
        gain.connect(this.ctx.destination);
        src.start();

        this.ambientSource = src;
        this.ambientGain = gain;
      } else if (this.ambientGain) {
        this.ambientGain.gain.setTargetAtTime(0.045, this.ctx.currentTime, 0.15);
      }
    } else if (this.ambientGain) {
      this.ambientGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15);
    }
  }

  private playFilteredNoise(
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    volume: number,
    q = 1.2
  ) {
    if (!this.sfxEnabled || !this.ctx || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const offset = Math.random() * 1.2;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freqStart, t);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + duration);
    }

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t, offset, duration + 0.02);
  }

  /** Crisp mechanical aviation guarded rocker toggle click */
  playSwitchClick(heavy = false) {
    if (!this.sfxEnabled || !this.ctx) return;
    this.playFilteredNoise(heavy ? 0.042 : 0.026, 'bandpass', heavy ? 1800 : 2800, 950, heavy ? 0.24 : 0.16, 2.5);
    // Double-detent mechanical latch snap
    window.setTimeout(() => {
      this.playFilteredNoise(0.018, 'highpass', 3200, 1800, heavy ? 0.12 : 0.08, 1.5);
    }, 18);
  }

  /** Gold-pin avionics chip seat / lock click inside circuit chassis */
  playChipSnap() {
    if (!this.sfxEnabled || !this.ctx) return;
    this.playFilteredNoise(0.032, 'bandpass', 2400, 1200, 0.20, 3.2);
    window.setTimeout(() => {
      this.playFilteredNoise(0.024, 'bandpass', 4100, 2600, 0.14, 4.0);
    }, 24);
  }

  /** Cold-gas pneumatic RCS thruster burst */
  playRcsPuff() {
    if (!this.sfxEnabled || !this.ctx) return;
    this.playFilteredNoise(0.095, 'highpass', 2200, 900, 0.08, 0.9);
  }

  /** Electromagnetic Railgun discharge crack */
  playRailgun(mega = false) {
    const now = performance.now();
    if (!mega && now - this.lastShotAt < 55) return;
    this.lastShotAt = now;
    if (!this.sfxEnabled || !this.ctx) return;
    // Sharp electromagnetic snap + low pneumatic punch (pure noise/transient, no musical pitch!)
    this.playFilteredNoise(mega ? 0.22 : 0.11, 'bandpass', mega ? 3400 : 2900, 380, mega ? 0.30 : 0.17, 1.8);
    this.playFilteredNoise(mega ? 0.18 : 0.08, 'lowpass', 260, 75, mega ? 0.28 : 0.14, 1.0);
  }

  /** Focused Solar Mirror thermal plasma hiss */
  playSolarBeam(mega = false) {
    const now = performance.now();
    if (!mega && now - this.lastShotAt < 70) return;
    this.lastShotAt = now;
    this.playFilteredNoise(mega ? 0.24 : 0.13, 'bandpass', 1650, 2400, mega ? 0.20 : 0.11, 2.2);
  }

  /** Rotary Flak / Kinetic mechanical burst */
  playFlak() {
    const now = performance.now();
    if (now - this.lastShotAt < 50) return;
    this.lastShotAt = now;
    this.playFilteredNoise(0.075, 'lowpass', 620, 140, 0.19, 1.1);
    this.playFilteredNoise(0.040, 'bandpass', 1900, 800, 0.12, 2.0);
  }

  /** Capacitor Bank Mega-Discharge high-voltage arc crack */
  playMegaCapacitor() {
    if (!this.sfxEnabled || !this.ctx) return;
    this.playFilteredNoise(0.14, 'bandpass', 1200, 4800, 0.22, 3.0);
    window.setTimeout(() => {
      this.playFilteredNoise(0.24, 'bandpass', 4200, 320, 0.32, 1.6);
      this.playFilteredNoise(0.20, 'lowpass', 220, 60, 0.28, 1.0);
    }, 45);
  }

  /** Crisp non-musical metallic clink for titanium scrap pickup */
  playScrapClink() {
    const now = performance.now();
    if (now - this.lastPickupAt < 65) return;
    this.lastPickupAt = now;
    if (!this.sfxEnabled || !this.ctx) return;
    this.playFilteredNoise(0.038, 'bandpass', 5400, 3600, 0.11, 6.5);
  }

  /** Muted hull vibration thud when taking shield/hull impact */
  playHullHit() {
    if (!this.sfxEnabled || !this.ctx) return;
    this.playFilteredNoise(0.16, 'lowpass', 190, 55, 0.34, 1.4);
  }

  /** Mechanical fragmentation explosion / Boss core shatter */
  playExplosion(boss = false) {
    if (!this.sfxEnabled || !this.ctx) return;
    this.playFilteredNoise(boss ? 0.55 : 0.22, 'lowpass', boss ? 420 : 320, 55, boss ? 0.42 : 0.22, 1.0);
    this.playFilteredNoise(boss ? 0.42 : 0.16, 'bandpass', 1800, 420, boss ? 0.28 : 0.14, 1.3);
  }

  /** Pneumatic ceramic bulkhead hatch slide & latch lock (Combat <-> Circuit Bay transition) */
  playHatchTransition() {
    if (!this.sfxEnabled || !this.ctx) return;
    this.playFilteredNoise(0.18, 'bandpass', 1400, 520, 0.16, 1.4);
    window.setTimeout(() => {
      this.playFilteredNoise(0.055, 'lowpass', 380, 120, 0.24, 1.8);
    }, 155);
  }

  /** High-pressure Cryo EMP Thermal Vent & Capacitor Surge release */
  playCryoVent() {
    if (!this.sfxEnabled || !this.ctx) return;
    this.playFilteredNoise(0.38, 'highpass', 3200, 680, 0.28, 1.1);
    this.playFilteredNoise(0.24, 'lowpass', 260, 60, 0.34, 1.0);
  }

  /** Mechanical pneumatic klaxon telemetry pulse for Boss / Meteor Alert (zero musical melody) */
  playBossAlert() {
    if (!this.sfxEnabled || !this.ctx) return;
    this.playFilteredNoise(0.14, 'bandpass', 920, 480, 0.22, 3.2);
    window.setTimeout(() => {
      this.playFilteredNoise(0.18, 'bandpass', 1080, 420, 0.24, 3.4);
    }, 170);
  }

  /** Heavy electromagnetic gold-pin lock snap for Chip Fusion / Socket Drilling */
  playFusionLock() {
    if (!this.sfxEnabled || !this.ctx) return;
    this.playFilteredNoise(0.06, 'bandpass', 4600, 2200, 0.22, 4.0);
    window.setTimeout(() => {
      this.playFilteredNoise(0.16, 'lowpass', 440, 110, 0.28, 1.6);
      this.playFilteredNoise(0.12, 'bandpass', 2900, 1100, 0.20, 2.5);
    }, 55);
  }

  /** Deep pneumatic main-engine orbital boost whoosh (Launch Drop-In / Wave Warp-Out) */
  playThrusterBoost() {
    if (!this.sfxEnabled || !this.ctx) return;
    this.playFilteredNoise(0.42, 'lowpass', 580, 120, 0.24, 1.1);
    this.playFilteredNoise(0.30, 'bandpass', 1500, 380, 0.14, 1.4);
  }

  /** Crisp magnetic shield-edge static crack when near-missing a hostile bolt (Graze) */
  playGrazeCrack() {
    const now = performance.now();
    if (now - this.lastPickupAt < 55) return;
    this.lastPickupAt = now;
    if (!this.sfxEnabled || !this.ctx) return;
    this.playFilteredNoise(0.032, 'highpass', 5200, 7800, 0.10, 4.2);
  }
}

export const foleyAudio = new AerospaceFoleyAudio();
