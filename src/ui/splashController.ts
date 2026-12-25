/**
 * Dual Sequential Splash Screen Controller (F7 Developer Global Standard)
 *   Splash 1: "Orbital Foundry: Starship Circuit" bespoke sunlit 3D aerospace splash
 *   Splash 2: Official F7 Developer animated portrait ident (`f7_splash_portrait_silent.mp4`,
 *             silent per Prinsip Salaf — ZERO music/instruments) with seamless #07060C handoff,
 *             tap-to-skip, and 5-second safety timeout so the app never blocks.
 */

export async function runDualSplashSequence(
  host: HTMLElement,
  preloadPromise: Promise<void>
): Promise<void> {
  // -------------------------------------------------------------------------
  // SPLASH 1: Orbital Foundry: Starship Circuit (Bespoke 3D Sunlit Aerospace)
  // -------------------------------------------------------------------------
  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      el.classList.add('splash-fade-out');
      window.setTimeout(() => {
        el.remove();
        resolve();
      }, 280);
    };

    const el = document.createElement('div');
    el.className = 'splash-screen splash-orbital';
    el.innerHTML = `
      <img class="splash-bg-img" src="./assets/brand/splash_orbital_hero.jpg" alt="" />
      <div class="splash-orbital-overlay">
        <div class="splash-top-badge">
          <div class="splash-kicker">ORBITAL FOUNDRY TELEMETRY // REV 1.0</div>
          <h1 class="splash-main-title">ORBITAL FOUNDRY</h1>
          <div class="splash-sub-title">STARSHIP CIRCUIT</div>
        </div>
        <div class="splash-bottom-telemetry">
          <div class="splash-bar-frame">
            <div class="splash-bar-fill" id="splash-prog-fill"></div>
          </div>
          <div class="splash-status-row">
            <span id="splash-status-text">CALIBRATING AVIONICS BUS...</span>
            <span>TAP TO CONTINUE</span>
          </div>
        </div>
      </div>
    `;
    host.appendChild(el);

    const fill = el.querySelector('#splash-prog-fill') as HTMLElement;
    const txt = el.querySelector('#splash-status-text') as HTMLElement;
    let pct = 12;
    const tick = window.setInterval(() => {
      pct = Math.min(96, pct + 14);
      if (fill) fill.style.width = `${pct}%`;
    }, 180);

    el.addEventListener('click', () => {
      window.clearInterval(tick);
      finish();
    });

    const minDelay = new Promise<void>((r) => window.setTimeout(r, 1750));
    Promise.all([preloadPromise, minDelay]).then(() => {
      window.clearInterval(tick);
      if (fill) fill.style.width = '100%';
      if (txt) txt.textContent = 'SYSTEMS NOMINAL — LAUNCHING F7 IDENT';
      window.setTimeout(finish, 260);
    });
    // Safety cap
    window.setTimeout(() => {
      window.clearInterval(tick);
      finish();
    }, 3600);
  });

  // -------------------------------------------------------------------------
  // SPLASH 2: Official F7 Developer Brand Splash (Silent Portrait Video + Poster)
  // -------------------------------------------------------------------------
  await new Promise<void>((resolve) => {
    let done = false;
    let timer = 0;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      el.classList.add('splash-fade-out');
      window.setTimeout(() => {
        el.remove();
        resolve();
      }, 300);
    };

    const el = document.createElement('div');
    el.className = 'splash-screen splash-f7';
    el.style.backgroundColor = '#07060C'; // Official F7 end-frame seamless handoff color
    el.innerHTML = `
      <video
        class="splash-f7-video"
        playsinline
        muted
        autoplay
        preload="auto"
        poster="./assets/brand/f7_splash_poster.png"
      >
        <source src="./assets/brand/f7_splash_portrait_silent.mp4" type="video/mp4" />
        <source src="./assets/brand/f7_splash_portrait_silent.webm" type="video/webm" />
      </video>
      <div class="splash-f7-skip">TAP TO SKIP</div>
    `;
    host.appendChild(el);

    const vid = el.querySelector('video') as HTMLVideoElement;
    const mountedAt = performance.now();
    el.addEventListener('click', () => {
      if (performance.now() - mountedAt < 350) return;
      finish();
    });
    vid.addEventListener('ended', finish);
    vid.addEventListener('error', () => {
      // Hold poster briefly if codec unavailable, then finish cleanly
      window.setTimeout(finish, 1200);
    });

    const playAttempt = vid.play();
    if (playAttempt && typeof playAttempt.catch === 'function') {
      playAttempt.catch(() => {
        // Autoplay restricted fallback: show official final-frame poster cleanly for 1.5s
        window.setTimeout(finish, 1500);
      });
    }

    // Official F7 README 5-second safety timeout so app can never hang
    timer = window.setTimeout(finish, 4600);
  });
}
