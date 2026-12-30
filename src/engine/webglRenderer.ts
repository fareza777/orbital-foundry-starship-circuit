/**
 * Orbital Foundry: Starship Circuit — AAA v3 WebGL2 2.5D PBR Sprite Renderer
 *
 * Upgraded Features:
 *  - Real-time Normal + ORM (AO/Roughness/Metallic) sampling with rotated world normals
 *  - 3 LIVE DYNAMIC POINT LIGHTS (`u_ptPos[3]`, `u_ptCol[3]`): explosions, railgun flashes,
 *    solar beams, and Capacitor Mega-Discharges cast dynamic colored specular glints onto
 *    spacecraft hulls, iron asteroids, and Station-Core bosses at 60 FPS!
 *  - Interactive `HangarShipPreviewGL`: lightweight real-time WebGL2 PBR preview canvas in the
 *    Hangar where tilting/dragging your finger sweeps directional orbital sunlight across the
 *    spacecraft's crinkled gold foil, sapphire lens, and ceramic bevels!
 */

export interface PBRSpriteBundle {
  key: string;
  albedoTex: WebGLTexture | null;
  normalTex: WebGLTexture | null;
  ormTex: WebGLTexture | null;
  img: HTMLImageElement;
  normalImg?: HTMLImageElement;
  ormImg?: HTMLImageElement;
  ready: boolean;
}

export interface SpriteDrawCmd {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  bankRoll?: number; // -1..1 2.5D roll banking foreshortening + Normal-Map light shift!
  alpha?: number;
  flash?: number;
  heatGlow?: number;
  tintR?: number;
  tintG?: number;
  tintB?: number;
}

export interface DynamicPointLight {
  x: number;      // in canvas pixels (DPR-scaled)
  y: number;
  radius: number; // attenuation radius in pixels
  r: number;
  g: number;
  b: number;
  intensity: number;
}

const SPRITE_KEYS = [
  'ship_delta_interceptor',
  'ship_twin_reactor',
  'ship_ring_carrier',
  'ship_rail_barge',
  'ship_solar_skimmer',
  'ship_drone_hive',
  'pod_railgun',
  'pod_solar_mirror',
  'pod_flak_cannon',
  'pod_plasma_torch',
  'pod_escort_sat',
  'enemy_probe_scout',
  'enemy_drone_interceptor',
  'enemy_shield_relay',
  'enemy_mortar_barge',
  'enemy_cargo_freighter',
  'enemy_emp_jammer',
  'enemy_repair_drone',
  'asteroid_1',
  'asteroid_2',
  'asteroid_3',
  'debris_panel',
  'boss_aegis_carrier',
  'boss_foundry_core',
  'boss_helios_array',
  'boss_zenith_ring',
  'pickup_titanium',
  'pickup_solar_cell',
] as const;

const VS_SRC = `#version 300 es
precision highp float;
in vec2 a_pos;
in vec2 a_uv;

uniform vec2 u_resolution;
uniform vec2 u_center;
uniform vec2 u_size;
uniform float u_rot;
uniform float u_bankRoll;

out vec2 v_uv;
out vec2 v_screenPos;

void main() {
  float c = cos(u_rot);
  float s = sin(u_rot);
  vec2 scaled = a_pos * u_size;
  // True 2.5D Roll/Bank Perspective Illusion: foreshorten lateral wings & subtle 3D wing sweep!
  float absBank = abs(u_bankRoll);
  scaled.x *= (1.0 - absBank * 0.22);
  scaled.y += scaled.x * u_bankRoll * 0.08;
  vec2 rotated = vec2(scaled.x * c - scaled.y * s, scaled.x * s + scaled.y * c);
  vec2 px = u_center + rotated;
  v_screenPos = px;
  vec2 clip = (px / u_resolution) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  v_uv = a_uv;
}
`;

const FS_PBR_SRC = `#version 300 es
precision highp float;
in vec2 v_uv;
in vec2 v_screenPos;

uniform sampler2D u_albedo;
uniform sampler2D u_normal;
uniform sampler2D u_orm;
uniform float u_rot;
uniform float u_bankRoll;
uniform float u_alpha;
uniform float u_flash;
uniform float u_heatGlow;
uniform vec3 u_tint;
uniform float u_darkMode;
uniform vec3 u_sunDir;

// 3 Real-Time Dynamic Combat Point Lights (x, y, radius) + (r, g, b * intensity)
uniform vec3 u_pt0;
uniform vec3 u_ptCol0;
uniform vec3 u_pt1;
uniform vec3 u_ptCol1;
uniform vec3 u_pt2;
uniform vec3 u_ptCol2;

out vec4 outColor;

vec3 evalPointLight(vec3 pt, vec3 col, vec3 N, vec3 baseCol, float metal, float shininess) {
  if (pt.z <= 1.0) return vec3(0.0);
  vec2 d = pt.xy - v_screenPos;
  float dist = length(d);
  float atten = clamp(1.0 - dist / pt.z, 0.0, 1.0);
  atten = atten * atten;
  if (atten <= 0.001) return vec3(0.0);
  vec3 L = normalize(vec3(d.x, -d.y, pt.z * 0.35));
  float ndl = max(dot(N, L), 0.0);
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(N, H), 0.0), shininess * 0.6) * mix(0.35, 1.8, metal);
  return (baseCol * ndl * 0.65 + col * spec * 0.9) * col * atten;
}

void main() {
  vec4 alb = texture(u_albedo, v_uv);
  if (alb.a < 0.02) discard;

  vec3 nSample = texture(u_normal, v_uv).rgb * 2.0 - 1.0;
  vec3 orm = texture(u_orm, v_uv).rgb;
  float ao = mix(0.68, 1.0, orm.r);
  float rough = clamp(orm.g, 0.08, 0.95);
  float metal = clamp(orm.b, 0.0, 1.0);

  float c = cos(-u_rot);
  float s = sin(-u_rot);
  vec3 N = normalize(vec3(
    nSample.x * c - nSample.y * s,
    nSample.x * s + nSample.y * c,
    max(0.15, nSample.z)
  ));
  // Shift surface normal in 3D space during banking rolls so sunlight sweeps realistically across tilted wings!
  if (abs(u_bankRoll) > 0.005) {
    float br = u_bankRoll * 0.44;
    float cb = cos(br);
    float sb = sin(br);
    N = normalize(vec3(N.x * cb + N.z * sb, N.y, max(0.12, -N.x * sb + N.z * cb)));
  }

  vec3 Lsun = normalize(u_sunDir);
  vec3 Learth = normalize(vec3(0.55, -0.45, 0.70));
  vec3 V = vec3(0.0, 0.0, 1.0);

  float ndl = max(dot(N, Lsun), 0.0);
  float earthDiff = max(dot(N, Learth), 0.0);

  vec3 H = normalize(Lsun + V);
  float shininess = mix(122.0, 12.0, rough);
  float spec = pow(max(dot(N, H), 0.0), shininess) * mix(0.34, 1.82, metal);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.34;

  vec3 baseCol = alb.rgb * u_tint;
  vec3 ambient = mix(vec3(0.72, 0.77, 0.84), vec3(0.48, 0.54, 0.64), u_darkMode);
  vec3 sunCol = vec3(1.12, 1.07, 0.97);
  vec3 earthCol = mix(vec3(0.24, 0.52, 0.86), vec3(0.14, 0.32, 0.60), u_darkMode);

  vec3 lit = baseCol * (ambient + sunCol * ndl * 0.52 + earthCol * earthDiff * 0.24) * ao;
  vec3 specTint = mix(vec3(1.0, 0.98, 0.92), baseCol * 1.25 + vec3(0.24), metal);
  lit += specTint * spec * (0.88 + 0.20 * (1.0 - u_darkMode));
  lit += mix(vec3(0.55, 0.82, 1.0), vec3(0.35, 0.68, 1.0), u_darkMode) * rim;

  // Dynamic explosion / muzzle / beam point lights reflecting off normal maps!
  lit += evalPointLight(u_pt0, u_ptCol0, N, baseCol, metal, shininess);
  lit += evalPointLight(u_pt1, u_ptCol1, N, baseCol, metal, shininess);
  lit += evalPointLight(u_pt2, u_ptCol2, N, baseCol, metal, shininess);

  // Thermal radiator heat glow ramp & crisp impact flash
  lit += vec3(1.0, 0.36, 0.06) * u_heatGlow * 0.55;
  lit = mix(lit, vec3(1.0, 0.97, 0.90), u_flash * 0.78);

  outColor = vec4(lit, alb.a * u_alpha);
}
`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.warn('[WebGL2] shader compile error:', gl.getShaderInfoLog(s));
    return null;
  }
  return s;
}

function makeGLTexture(gl: WebGL2RenderingContext, img: HTMLImageElement): WebGLTexture {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.generateMipmap(gl.TEXTURE_2D);
  return tex;
}

export class OrbitalPBRRenderer {
  private gl: WebGL2RenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private sprites = new Map<string, PBRSpriteBundle>();
  public vfxAtlas: HTMLImageElement | null = null;
  public bgLightImg: HTMLImageElement | null = null;
  public bgDarkImg: HTMLImageElement | null = null;
  public bgTerminatorImg: HTMLImageElement | null = null;
  public bgRingImg: HTMLImageElement | null = null;
  public ready = false;
  public isWebGL = false;

  attachCanvas(canvas: HTMLCanvasElement): boolean {
    try {
      const gl = canvas.getContext('webgl2', {
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        powerPreference: 'high-performance',
      });
      if (!gl) return false;
      this.gl = gl;
      const vs = compileShader(gl, gl.VERTEX_SHADER, VS_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FS_PBR_SRC);
      if (!vs || !fs) return false;
      const prog = gl.createProgram()!;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
      this.prog = prog;

      const vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      const quad = new Float32Array([
        -0.5, -0.5, 0, 0,
         0.5, -0.5, 1, 0,
        -0.5,  0.5, 0, 1,
        -0.5,  0.5, 0, 1,
         0.5, -0.5, 1, 0,
         0.5,  0.5, 1, 1,
      ]);
      const buf = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

      const posLoc = gl.getAttribLocation(prog, 'a_pos');
      const uvLoc = gl.getAttribLocation(prog, 'a_uv');
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(uvLoc);
      gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 16, 8);
      gl.bindVertexArray(null);
      this.vao = vao;

      for (const name of [
        'u_resolution',
        'u_center',
        'u_size',
        'u_rot',
        'u_bankRoll',
        'u_albedo',
        'u_normal',
        'u_orm',
        'u_alpha',
        'u_flash',
        'u_heatGlow',
        'u_tint',
        'u_darkMode',
        'u_sunDir',
        'u_pt0',
        'u_ptCol0',
        'u_pt1',
        'u_ptCol1',
        'u_pt2',
        'u_ptCol2',
      ]) {
        this.uniforms[name] = gl.getUniformLocation(prog, name);
      }

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.isWebGL = true;

      // Re-upload textures for the new WebGL context
      this.sprites.forEach((b) => {
        b.albedoTex = null;
        b.normalTex = null;
        b.ormTex = null;
        this.uploadBundleTextures(b);
      });
      return true;
    } catch {
      this.isWebGL = false;
      return false;
    }
  }

  private uploadBundleTextures(b: PBRSpriteBundle) {
    if (!this.gl || !b.ready) return;
    if (!b.albedoTex && b.img.complete && b.img.naturalWidth > 0) {
      b.albedoTex = makeGLTexture(this.gl, b.img);
    }
    if (!b.normalTex && b.normalImg?.complete && b.normalImg.naturalWidth > 0) {
      b.normalTex = makeGLTexture(this.gl, b.normalImg);
    }
    if (!b.ormTex && b.ormImg?.complete && b.ormImg.naturalWidth > 0) {
      b.ormTex = makeGLTexture(this.gl, b.ormImg);
    }
  }

  async preloadAll(): Promise<void> {
    if (this.ready) return;
    const loadImg = (url: string): Promise<HTMLImageElement> =>
      new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(img);
        img.src = url;
      });

    const jobs: Promise<void>[] = [];
    for (const key of SPRITE_KEYS) {
      jobs.push(
        Promise.all([
          loadImg(`./assets/sprites/${key}.png`),
          loadImg(`./assets/sprites/${key}_normal.png`),
          loadImg(`./assets/sprites/${key}_orm.png`),
        ]).then(([alb, norm, orm]) => {
          const bundle: PBRSpriteBundle = {
            key,
            img: alb,
            normalImg: norm,
            ormImg: orm,
            albedoTex: null,
            normalTex: null,
            ormTex: null,
            ready: alb.naturalWidth > 0,
          };
          this.sprites.set(key, bundle);
          this.uploadBundleTextures(bundle);
        })
      );
    }

    jobs.push(
      loadImg('./assets/vfx/atlas_vfx.png').then((i) => {
        this.vfxAtlas = i;
      }),
      loadImg('./assets/bg/bg_orbit_light.jpg').then((i) => {
        this.bgLightImg = i;
      }),
      loadImg('./assets/bg/bg_orbit_dark.jpg').then((i) => {
        this.bgDarkImg = i;
      }),
      loadImg('./assets/bg/bg_orbit_terminator.jpg').then((i) => {
        this.bgTerminatorImg = i;
      }),
      loadImg('./assets/bg/bg_orbit_ring.jpg').then((i) => {
        this.bgRingImg = i;
      })
    );

    await Promise.all(jobs);
    this.ready = true;
  }

  beginFrame(width: number, height: number, darkMode: boolean, pointLights: DynamicPointLight[] = []) {
    if (!this.gl || !this.prog || !this.vao) return;
    const gl = this.gl;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);
    gl.uniform2f(this.uniforms.u_resolution, width, height);
    gl.uniform1f(this.uniforms.u_darkMode, darkMode ? 1.0 : 0.0);
    gl.uniform3f(this.uniforms.u_sunDir, -0.52, 0.58, 0.63);
    gl.uniform1i(this.uniforms.u_albedo, 0);
    gl.uniform1i(this.uniforms.u_normal, 1);
    gl.uniform1i(this.uniforms.u_orm, 2);

    // Upload up to 3 dynamic point lights
    for (let i = 0; i < 3; i++) {
      const pl = pointLights[i];
      if (pl) {
        gl.uniform3f(this.uniforms[`u_pt${i}`], pl.x, pl.y, pl.radius);
        gl.uniform3f(this.uniforms[`u_ptCol${i}`], pl.r * pl.intensity, pl.g * pl.intensity, pl.b * pl.intensity);
      } else {
        gl.uniform3f(this.uniforms[`u_pt${i}`], 0, 0, 0);
        gl.uniform3f(this.uniforms[`u_ptCol${i}`], 0, 0, 0);
      }
    }
  }

  drawSpriteWebGL(cmd: SpriteDrawCmd) {
    if (!this.gl || !this.prog) return;
    const b = this.sprites.get(cmd.key);
    if (!b || !b.albedoTex || !b.normalTex || !b.ormTex) return;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, b.albedoTex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, b.normalTex);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, b.ormTex);

    gl.uniform2f(this.uniforms.u_center, cmd.x, cmd.y);
    gl.uniform2f(this.uniforms.u_size, cmd.w, cmd.h);
    gl.uniform1f(this.uniforms.u_rot, cmd.rot);
    gl.uniform1f(this.uniforms.u_bankRoll, cmd.bankRoll ?? 0.0);
    gl.uniform1f(this.uniforms.u_alpha, cmd.alpha ?? 1.0);
    gl.uniform1f(this.uniforms.u_flash, cmd.flash ?? 0.0);
    gl.uniform1f(this.uniforms.u_heatGlow, cmd.heatGlow ?? 0.0);
    gl.uniform3f(this.uniforms.u_tint, cmd.tintR ?? 1.0, cmd.tintG ?? 1.0, cmd.tintB ?? 1.0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  drawSprite2D(ctx: CanvasRenderingContext2D, cmd: SpriteDrawCmd) {
    const b = this.sprites.get(cmd.key);
    if (!b || !b.ready) return;
    ctx.save();
    ctx.translate(cmd.x, cmd.y);
    ctx.rotate(cmd.rot);
    ctx.globalAlpha = cmd.alpha ?? 1.0;
    ctx.drawImage(b.img, -cmd.w * 0.5, -cmd.h * 0.5, cmd.w, cmd.h);
    ctx.restore();
  }

  getBundle(key: string): PBRSpriteBundle | undefined {
    return this.sprites.get(key);
  }

  getSpriteImage(key: string): HTMLImageElement | null {
    return this.sprites.get(key)?.img || null;
  }
}

export const pbrRenderer = new OrbitalPBRRenderer();

/**
 * Interactive Hangar Mini WebGL2 PBR Tilt Showcase
 * Sweeps real-time directional orbital sunlight across the selected ship's Normal & ORM maps
 * smoothly in idle orbit AND interactively when the user drags/tilts across the showcase!
 */
export class HangarShipPreviewGL {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private texAlb: WebGLTexture | null = null;
  private texNorm: WebGLTexture | null = null;
  private texOrm: WebGLTexture | null = null;
  private spriteKey: string;
  private darkMode: boolean;
  private tint: [number, number, number];
  private rafId = 0;
  private tiltX = 0;
  private tiltY = 0;
  private velX = 0;
  private velY = 0;
  private targetTiltX = 0;
  private targetTiltY = 0;
  private dragging = false;
  private lastPx = 0;
  private lastPy = 0;
  private t0 = performance.now();
  private onMoveBound!: (e: PointerEvent) => void;
  private onUpBound!: () => void;

  constructor(canvas: HTMLCanvasElement, spriteKey: string, darkMode: boolean, tint: [number, number, number] = [1, 1, 1]) {
    this.canvas = canvas;
    this.spriteKey = spriteKey;
    this.darkMode = darkMode;
    this.tint = tint;
    this.initGL();
    this.bindInput();
    this.start();
  }

  setTint(tint: [number, number, number]) {
    this.tint = tint;
  }

  private initGL() {
    const gl = this.canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) return;
    this.gl = gl;
    const vs = compileShader(gl, gl.VERTEX_SHADER, VS_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FS_PBR_SRC);
    if (!vs || !fs) return;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    this.prog = prog;

    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const quad = new Float32Array([
      -0.5, -0.5, 0, 0,
       0.5, -0.5, 1, 0,
      -0.5,  0.5, 0, 1,
      -0.5,  0.5, 0, 1,
       0.5, -0.5, 1, 0,
       0.5,  0.5, 1, 1,
    ]);
    const buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
    const pLoc = gl.getAttribLocation(prog, 'a_pos');
    const uLoc = gl.getAttribLocation(prog, 'a_uv');
    gl.enableVertexAttribArray(pLoc);
    gl.vertexAttribPointer(pLoc, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(uLoc);
    gl.vertexAttribPointer(uLoc, 2, gl.FLOAT, false, 16, 8);
    gl.bindVertexArray(null);
    this.vao = vao;

    for (const n of [
      'u_resolution', 'u_center', 'u_size', 'u_rot', 'u_bankRoll', 'u_albedo', 'u_normal', 'u_orm',
      'u_alpha', 'u_flash', 'u_heatGlow', 'u_tint', 'u_darkMode', 'u_sunDir',
      'u_pt0', 'u_ptCol0', 'u_pt1', 'u_ptCol1', 'u_pt2', 'u_ptCol2',
    ]) {
      this.uniforms[n] = gl.getUniformLocation(prog, n);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.uploadTextures();
  }

  private uploadTextures() {
    if (!this.gl) return;
    const b = pbrRenderer.getBundle(this.spriteKey);
    if (!b || !b.ready || !b.normalImg || !b.ormImg) return;
    if (b.img.complete && b.normalImg.complete && b.ormImg.complete) {
      this.texAlb = makeGLTexture(this.gl, b.img);
      this.texNorm = makeGLTexture(this.gl, b.normalImg);
      this.texOrm = makeGLTexture(this.gl, b.ormImg);
    }
  }

  private bindInput() {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastPx = e.clientX;
      this.lastPy = e.clientY;
    });
    this.onMoveBound = (e: PointerEvent) => {
      if (!this.dragging) return;
      const dx = (e.clientX - this.lastPx) * 0.017;
      const dy = (e.clientY - this.lastPy) * 0.017;
      this.lastPx = e.clientX;
      this.lastPy = e.clientY;
      this.targetTiltX = Math.max(-0.95, Math.min(0.95, this.targetTiltX + dx));
      this.targetTiltY = Math.max(-0.95, Math.min(0.95, this.targetTiltY + dy));
    };
    this.onUpBound = () => {
      this.dragging = false;
    };
    window.addEventListener('pointermove', this.onMoveBound);
    window.addEventListener('pointerup', this.onUpBound);
    window.addEventListener('pointercancel', this.onUpBound);
  }

  private start() {
    let lastTs = performance.now();
    const loop = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) * 0.001));
      lastTs = ts;
      const elapsed = (ts - this.t0) * 0.001;
      if (!this.dragging) {
        this.targetTiltX = 0;
        this.targetTiltY = 0;
      }
      // Crisp underdamped spring inertia so releasing a tilt snaps smoothly back with aerospace weight!
      const k = this.dragging ? 120 : 42;
      const damp = this.dragging ? 16 : 6.8;
      this.velX += ((this.targetTiltX - this.tiltX) * k - this.velX * damp) * dt;
      this.velY += ((this.targetTiltY - this.tiltY) * k - this.velY * damp) * dt;
      this.tiltX += this.velX * dt;
      this.tiltY += this.velY * dt;

      if (this.gl && this.prog && this.vao) {
        if (!this.texAlb) this.uploadTextures();
        if (this.texAlb && this.texNorm && this.texOrm) {
          const gl = this.gl;
          const w = this.canvas.width;
          const h = this.canvas.height;
          gl.viewport(0, 0, w, h);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.useProgram(this.prog);
          gl.bindVertexArray(this.vao);
          gl.uniform2f(this.uniforms.u_resolution, w, h);
          gl.uniform1f(this.uniforms.u_darkMode, this.darkMode ? 0.65 : 0.0);
          // Sweeping orbital sunlight glint + interactive finger tilt!
          const sx = Math.sin(elapsed * 0.95) * 0.62 + this.tiltX;
          const sy = Math.cos(elapsed * 0.72) * 0.46 - this.tiltY;
          gl.uniform3f(this.uniforms.u_sunDir, sx, sy, 0.72);
          gl.uniform1i(this.uniforms.u_albedo, 0);
          gl.uniform1i(this.uniforms.u_normal, 1);
          gl.uniform1i(this.uniforms.u_orm, 2);
          // Warm orbital sun rim light + animated cyan gantry telemetry scanlight!
          gl.uniform3f(this.uniforms.u_pt0, w * 0.5 + sx * 90, h * 0.5 - sy * 70, w * 1.1);
          gl.uniform3f(this.uniforms.u_ptCol0, 0.95, 0.78, 0.36);
          const scanY = ((elapsed * 0.55) % 1.4 - 0.2) * h;
          gl.uniform3f(this.uniforms.u_pt1, w * 0.5, scanY, w * 0.65);
          gl.uniform3f(this.uniforms.u_ptCol1, 0.22, 0.72, 0.98);
          gl.uniform3f(this.uniforms.u_pt2, 0, 0, 0);
          gl.uniform3f(this.uniforms.u_ptCol2, 0, 0, 0);

          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, this.texAlb);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, this.texNorm);
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, this.texOrm);

          const bob = Math.sin(elapsed * 2.1) * 5;
          gl.uniform2f(this.uniforms.u_center, w * 0.5, h * 0.5 + bob);
          gl.uniform2f(this.uniforms.u_size, w * 0.88, h * 0.88);
          gl.uniform1f(this.uniforms.u_rot, this.tiltX * 0.22 + Math.sin(elapsed * 1.1) * 0.045);
          gl.uniform1f(this.uniforms.u_bankRoll, this.tiltX * 0.85);
          gl.uniform1f(this.uniforms.u_alpha, 1.0);
          gl.uniform1f(this.uniforms.u_flash, 0.0);
          gl.uniform1f(this.uniforms.u_heatGlow, 0.0);
          gl.uniform3f(this.uniforms.u_tint, this.tint[0], this.tint[1], this.tint[2]);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }
      }
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  destroy() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('pointermove', this.onMoveBound);
    window.removeEventListener('pointerup', this.onUpBound);
    window.removeEventListener('pointercancel', this.onUpBound);
  }
}
