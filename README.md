# Orbital Foundry: Starship Circuit

**Flagship Android Portrait Aerospace Action & Live Internal Circuit-Wiring Roguelite** engineered by **F7 Developer** in an ultra-clean **NASA-Punk Aerospace Engineering** aesthetic.

---

## Key Highlights

- **Visual Direction (Blender 5.3 PBR Bake + Studio Assets):**
  - Matte white ceramic thermal tiles, crinkled gold MLI thermal foil, machined brushed titanium, cobalt-blue solar arrays, sapphire optics, and aerospace safety-orange accents.
  - **Default Light Mode** (sunlit high-altitude orbital daylight) + **Dark Mode** option (deep-space eclipse telemetry console) in Settings.
  - **Real-Time WebGL2 2.5D PBR Normal-Mapped Lighting:** Every spacecraft frame, swappable weapon pod, rogue defense probe, iron-nickel asteroid, and Station-Core Boss is modeled in Blender 5.3 and baked with **Albedo, Normal Map, and AO/Roughness/Metallic (ORM)** textures for dynamic orbital sunlight glints at 60 FPS.
  - **Zero Generic GUI:** Every panel, sapphire-glass flight-deck bar meter, gold-pin 5×5 circuit socket, aviation rocker switch, and PCB avionics card is custom-baked in Blender.
- **Dual-Layer Gameplay & 252 Unique Avionics Modules:**
  - **Combat Phase:** Smooth 1-thumb relative drag flight steering through escalating 60-second orbital waves and colossal Station-Core Bosses.
  - **Live Internal Circuit-Wiring Phase:** Route power pulses from Reactor Cores through Splitters, 3-Pulse Capacitor Banks (Mega-Discharges), Overclock Amplifiers, Cryo Heat-Sinks, Loopback Relays, and Frequency Shifters into mounted Weapon Pods and Escort Micro-Satellites.
  - **252 Modules across 7 Categories:** Reactor Cores (14), Weapon Pods (46), Circuit Logic & Routing Nodes (64), Cooling & Shield Capacitors (38), Escort Micro-Satellites (30), Hull Plating & Thrusters (28), and Orbital Telemetry Relics (32) across **8 Synergy Tags**.
  - **Meta-Progression:** 6 distinct Spacecraft Frames with unique circuit layouts, Orbit Threat Ascension (1–20), Daily Orbital Telemetry Seed, Endless Deep-Orbit Survival, 16 Mission Patch Achievements, 7-Day Daily Rewards, and Offline Orbital Solar Collector progression.
- **Strict Salaf Principle & Zero-Music Foley Audio:**
  - 100% unmanned aerospace hardware, satellites, and metallic asteroids (zero humans/faces/creatures/magic/gambling).
  - Strictly **ZERO music and ZERO musical instruments** — purely synthesized aerospace mechanical foley (cabin cooling-fan airflow, guarded aviation switch clicks, cold-gas RCS puffs, electromagnetic railgun cracks, capacitor snaps, and metallic scrap clinks).
- **F7 Developer Global Standards (Google Play Ready):**
  - Dual sequential splash screens (Orbital Foundry bespoke 3D splash → Official F7 Developer silent portrait video ident).
  - Interactive Onboarding, Avionics Engineering Manual, Settings, About F7 Developer, Google Play In-App Review (Rate), Native Android Share Sheet, Crash-Safe Versioned Auto-Save, Safe-Area Insets, AdMob Banner/Interstitial/Rewarded (`F7NativePlugin.java`), and **Remove Ads IAP ($4.99)** via Google Play Billing 7.x with Restore Purchases.

---

## Project Structure

```text
├── src/
│   ├── config/adsConfig.ts         # Centralized Test/Production AdMob & IAP config
│   ├── data/itemsCatalog.ts        # 252 unique avionics chips, weapons & relics + 8 synergies
│   ├── data/shipsAndModes.ts       # 6 Spacecraft frames, Ascension 1–20, Daily Seed, 16 Patches
│   ├── engine/circuitEngine.ts     # Real-time internal circuit signal-routing simulation
│   ├── engine/webglRenderer.ts     # 60 FPS WebGL2 2.5D PBR Normal/ORM sprite renderer
│   ├── engine/combatEngine.ts      # Bullet-heaven combat engine, bosses, hitstop & pooled VFX
│   ├── services/audioEngine.ts     # Zero-music procedural aerospace foley synthesizer
│   ├── services/nativeBridge.ts    # Capacitor native Android + web fallback bridge
│   ├── services/saveSystem.ts      # Crash-safe checksummed auto-save + offline Solar Collector
│   └── ui/                         # Dual splash, Hangar, Circuit Bay, Manual, Settings, About
├── android/                        # Capacitor Android project (API 35, F7NativePlugin.java, Adaptive Icons)
└── tools/                          # Deterministic Blender 5.3 PBR bake & Android icon pipelines
```

---

## Build & Release Instructions

### Web Preview
```bash
npm install
npm run dev
```

### Production Build & Android APK + Google Play AAB
```bash
npm run build
npx cap sync android
cd android
./gradlew assembleDebug assembleRelease bundleRelease
```

### Production AdMob & Play Signing Checklist
1. Replace `TEST_IDS` / `PROD_IDS` and set `USE_TEST_ADS = false` in `src/config/adsConfig.ts`.
2. Update `com.google.android.gms.ads.APPLICATION_ID` in `android/app/src/main/AndroidManifest.xml`.
3. Provide your Google Play upload keystore in `android/keystore.properties` (excluded from Git via `.gitignore`).
4. Create non-consumable in-app product `remove_ads_499` ($4.99) in Google Play Console.

---

© 2026 **F7 Developer**. All rights reserved.
