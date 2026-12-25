/**
 * Orbital Foundry: Starship Circuit — 60 FPS WebGL2 2.5D PBR Sprite Renderer
 *
 * Samples Blender-baked 3-map PBR sprite bundles (Albedo + Normal Map + ORM AO/Roughness/Metallic)
 * in real time! Computes:
 *   - Rotated world-space normals per sprite so tumbling metallic asteroids, orbital craft,
 *     and Station-Core bosses catch dazzling directional orbital sunlight glints!
 *   - Sunlit warm orbital directional key light + cool cerulean Earthshine bounce rim light!
 *   - Dynamic Blinn-Phong / metallic specular highlights driven by Blender Roughness & Metallic masks!
 *   - Thermal hit-flash & heat-radiator emissive glow ramp!
 *   - Additive VFX atlas rendering (cold-gas RCS plumes, railgun shock-rings, electric-gold arc-flashes)!
 * Includes automatic seamless Canvas2D fallback if WebGL2 is unavailable on older devices.
 */

export interface PBRSpriteBundle {
  key: string;
  albedoTex: WebGLTexture | null;
  normalTex: WebGLTexture | null;
  ormTex: WebGLTexture | null;
  img: HTMLImageElement;
  ready: boolean;
}

export interface SpriteDrawCmd {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  alpha?: number;
  flash?: number;      // 0..1 white/amber hit flash
  heatGlow?: number;   // 0..1 orange thermal radiator glow
  tintR?: number;
  tintG?: number;
  tintB?: number;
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
  'asteroid_1',
  'asteroid_2',
  'asteroid_3',
  'debris_panel',
  'boss_foundry_core',
  'boss_helios_array',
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

out vec2 v_uv;

void main() {
  float c = cos(u_rot);
  float s = sin(u_rot);
  vec2 scaled = a_pos * u_size;
  vec2 rotated = vec2(scaled.x * c - scaled.y * s, scaled.x * s + scaled.y * c);
  vec2 px = u_center + rotated;
  vec2 clip = (px / u_resolution) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  v_uv = a_uv;
}
`;

const FS_PBR_SRC = `#version 300 es
precision highp float;
in vec2 v_uv;

uniform sampler2D u_albedo;
uniform sampler2D u_normal;
uniform sampler2D u_orm;
uniform float u_rot;
uniform float u_alpha;
uniform float u_flash;
uniform float u_heatGlow;
uniform vec3 u_tint;
uniform float u_darkMode;

out vec4 outColor;

void main() {
  vec4 alb = texture(u_albedo, v_uv);
  if (alb.a < 0.02) discard;

  vec3 nSample = texture(u_normal, v_uv).rgb * 2.0 - 1.0;
  vec3 orm = texture(u_orm, v_uv).rgb;
  float ao = mix(0.68, 1.0, orm.r);
  float rough = clamp(orm.g, 0.08, 0.95);
  float metal = clamp(orm.b, 0.0, 1.0);

  // Rotate sprite tangent normal by entity rotation so orbital sunlight glints sweep dynamically!
  float c = cos(-u_rot);
  float s = sin(-u_rot);
  vec3 N = normalize(vec3(
    nSample.x * c - nSample.y * s,
    nSample.x * s + nSample.y * c,
    max(0.15, nSample.z)
  ));

  // Sunlit orbital directional key (upper-left) & cool cerulean Earthshine bounce (lower-right)
  vec3 Lsun = normalize(vec3(-0.52, 0.58, 0.63));
  vec3 Learth = normalize(vec3(0.55, -0.45, 0.70));
  vec3 V = vec3(0.0, 0.0, 1.0);

  float ndl = max(dot(N, Lsun), 0.0);
  float earthDiff = max(dot(N, Learth), 0.0);

  // Metallic orbital sunlight specular glint + crisp Fresnel rim edge highlight!
  vec3 H = normalize(Lsun + V);
  float shininess = mix(118.0, 12.0, rough);
  float spec = pow(max(dot(N, H), 0.0), shininess) * mix(0.32, 1.75, metal);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.32;

  vec3 baseCol = alb.rgb * u_tint;
  vec3 ambient = mix(vec3(0.72, 0.77, 0.84), vec3(0.48, 0.54, 0.64), u_darkMode);
  vec3 sunCol = vec3(1.12, 1.07, 0.97);
  vec3 earthCol = mix(vec3(0.24, 0.52, 0.86), vec3(0.14, 0.32, 0.60), u_darkMode);

  vec3 lit = baseCol * (ambient + sunCol * ndl * 0.52 + earthCol * earthDiff * 0.24) * ao;
  vec3 specTint = mix(vec3(1.0, 0.98, 0.92), baseCol * 1.25 + vec3(0.24), metal);
  lit += specTint * spec * (0.85 + 0.20 * (1.0 - u_darkMode));
  lit += mix(vec3(0.55, 0.82, 1.0), vec3(0.35, 0.68, 1.0), u_darkMode) * rim;

  // Thermal radiator heat glow ramp & crisp impact flash
  lit += vec3(1.0, 0.36, 0.06) * u_heatGlow * 0.55;
  lit = mix(lit, vec3(1.0, 0.97, 0.90), u_flash * 0.78);

  outColor = vec4(lit, alb.a * u_alpha);
}
`;

export class OrbitalPBRRenderer {
  private gl: WebGL2RenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private sprites = new Map<string, PBRSpriteBundle>();
  public vfxAtlas: HTMLImageElement | null = null;
  public bgLightImg: HTMLImageElement | null = null;
  public bgDarkImg: HTMLImageElement | null = null;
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
      const vs = this.compile(gl, gl.VERTEX_SHADER, VS_SRC);
      const fs = this.compile(gl, gl.FRAGMENT_SHADER, FS_PBR_SRC);
      if (!vs || !fs) return false;
      const prog = gl.createProgram()!;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.warn('[WebGL2] link failed:', gl.getProgramInfoLog(prog));
        return false;
      }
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
        'u_albedo',
        'u_normal',
        'u_orm',
        'u_alpha',
        'u_flash',
        'u_heatGlow',
        'u_tint',
        'u_darkMode',
      ]) {
        this.uniforms[name] = gl.getUniformLocation(prog, name);
      }

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.isWebGL = true;

      // Upload any already-loaded images
      this.sprites.forEach((b) => this.uploadBundleTextures(b));
      return true;
    } catch {
      this.isWebGL = false;
      return false;
    }
  }

  private compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn('[WebGL2] shader compile error:', gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  private makeTexture(gl: WebGL2RenderingContext, img: HTMLImageElement): WebGLTexture {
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

  private uploadBundleTextures(b: PBRSpriteBundle & { normalImg?: HTMLImageElement; ormImg?: HTMLImageElement }) {
    if (!this.gl || !b.ready) return;
    if (!b.albedoTex && b.img.complete && b.img.naturalWidth > 0) {
      b.albedoTex = this.makeTexture(this.gl, b.img);
    }
    if (!b.normalTex && b.normalImg?.complete && b.normalImg.naturalWidth > 0) {
      b.normalTex = this.makeTexture(this.gl, b.normalImg);
    }
    if (!b.ormTex && b.ormImg?.complete && b.ormImg.naturalWidth > 0) {
      b.ormTex = this.makeTexture(this.gl, b.ormImg);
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
          const bundle: PBRSpriteBundle & { normalImg?: HTMLImageElement; ormImg?: HTMLImageElement } = {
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
      })
    );

    await Promise.all(jobs);
    this.ready = true;
  }

  beginFrame(width: number, height: number, darkMode: boolean) {
    if (!this.gl || !this.prog || !this.vao) return;
    const gl = this.gl;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);
    gl.uniform2f(this.uniforms.u_resolution, width, height);
    gl.uniform1f(this.uniforms.u_darkMode, darkMode ? 1.0 : 0.0);
    gl.uniform1i(this.uniforms.u_albedo, 0);
    gl.uniform1i(this.uniforms.u_normal, 1);
    gl.uniform1i(this.uniforms.u_orm, 2);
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
    gl.uniform1f(this.uniforms.u_alpha, cmd.alpha ?? 1.0);
    gl.uniform1f(this.uniforms.u_flash, cmd.flash ?? 0.0);
    gl.uniform1f(this.uniforms.u_heatGlow, cmd.heatGlow ?? 0.0);
    gl.uniform3f(this.uniforms.u_tint, cmd.tintR ?? 1.0, cmd.tintG ?? 1.0, cmd.tintB ?? 1.0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  /** Fallback 2D canvas sprite draw if WebGL2 context isn't bound */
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

  getSpriteImage(key: string): HTMLImageElement | null {
    return this.sprites.get(key)?.img || null;
  }
}

export const pbrRenderer = new OrbitalPBRRenderer();
