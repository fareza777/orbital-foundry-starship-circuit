"""
Physically-Based ISS High-Altitude Sunlit Orbital Daylight Photograph Generator
Renders a razor-sharp 1080x1920 sunlit Earth curvature backdrop matching the photographic
realism of bg_orbit_dark.jpg — sunlit bright cumulus storm bands with real directional
cloud shadows on deep cobalt-cerulean oceans, translucent cirrus wisps, authentic Rayleigh
cyan-white luminous atmospheric horizon limb glow, and deep high-altitude orbital sky.
Also exports a 1024x1024 sunlit Earth icon backdrop for the Adaptive App Icon!
"""

import os
import math
import numpy as np
from PIL import Image, ImageFilter

OUT_BG = r"c:\Orbital Foundry\public\assets\bg\bg_orbit_light.jpg"
OUT_ICON_BG = r"c:\Orbital Foundry\public\assets\brand\ic_launcher_background.png"


def _hash2(ix, iy, seed):
    n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFF) / float(0x1000000)


def value_noise_2d(x, y, seed=1):
    ix = np.floor(x).astype(np.int64)
    iy = np.floor(y).astype(np.int64)
    fx = x - ix
    fy = y - iy
    ux = fx * fx * (3.0 - 2.0 * fx)
    uy = fy * fy * (3.0 - 2.0 * fy)
    v00 = _hash2(ix, iy, seed)
    v10 = _hash2(ix + 1, iy, seed)
    v01 = _hash2(ix, iy + 1, seed)
    v11 = _hash2(ix + 1, iy + 1, seed)
    nx0 = v00 * (1.0 - ux) + v10 * ux
    nx1 = v01 * (1.0 - ux) + v11 * ux
    return nx0 * (1.0 - uy) + nx1 * uy


def fbm_2d(x, y, octaves=6, seed=1, lac=2.05, gain=0.52):
    val = np.zeros_like(x, dtype=np.float32)
    amp = 0.5
    freq = 1.0
    for o in range(octaves):
        val += amp * value_noise_2d(x * freq, y * freq, seed + o * 31)
        freq *= lac
        amp *= gain
    return val


def render_iss_daylight_orbit(w=1080, h=1920, is_icon=False):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    # Normalized aspect-preserving coordinates
    u = (xx - w * 0.5) / float(w)
    v = (yy - h * 0.5) / float(w)

    # Planet sphere positioned dramatically so curved bright sunlit limb sweeps across upper-third
    if is_icon:
        cx, cy, R = 0.24, 0.92, 1.18
    else:
        cx, cy, R = 0.52, 1.62, 1.98

    dx = u - cx
    dy = v - cy
    dist = np.sqrt(dx * dx + dy * dy)
    inside = dist < R

    # ---- 1. UPPER ORBITAL SKY (deep high-altitude cobalt-navy transitioning to sunlit azure horizon!) ----
    sky_t = np.clip((yy / float(h)), 0.0, 1.0)
    # Rich NASA high-altitude daylight sky: deep stratospheric cobalt at zenith -> luminous azure above horizon
    if is_icon:
        sky_top = np.array([0.025, 0.075, 0.22], dtype=np.float32)
        sky_mid = np.array([0.07, 0.24, 0.56], dtype=np.float32)
        sky_low = np.array([0.36, 0.68, 0.96], dtype=np.float32)
    else:
        sky_top = np.array([0.04, 0.11, 0.26], dtype=np.float32)
        sky_mid = np.array([0.11, 0.30, 0.60], dtype=np.float32)
        sky_low = np.array([0.46, 0.75, 0.98], dtype=np.float32)

    img = np.zeros((h, w, 3), dtype=np.float32)
    t1 = np.clip(sky_t * 2.2, 0.0, 1.0)[..., None]
    t2 = np.clip((sky_t - 0.35) * 1.8, 0.0, 1.0)[..., None]
    sky = sky_top * (1.0 - t1) + sky_mid * t1
    sky = sky * (1.0 - t2) + sky_low * t2

    # Crisp pinpoint high-altitude stars only in upper dark stratospheric band
    rng = np.random.default_rng(7701)
    n_stars = 90 if is_icon else 160
    sx = rng.integers(0, w, size=n_stars)
    sy = rng.integers(0, int(h * 0.44), size=n_stars)
    sb = rng.uniform(0.35, 0.95, size=n_stars)
    for x0, y0, br in zip(sx, sy, sb):
        if dist[y0, x0] > R + 0.06:
            fade = max(0.0, 1.0 - (y0 / (h * 0.44))) ** 1.6
            sky[y0, x0] += br * fade * np.array([0.92, 0.96, 1.0], dtype=np.float32)

    img[:] = sky

    # ---- 2. OUTER RAYLEIGH + MIE ATMOSPHERIC LIMB GLOW (continuous across horizon — zero 1px seam!) ----
    alt = np.maximum(0.0, dist - R)
    sun_dir_2d = np.array([-0.55, -0.83], dtype=np.float32)
    limb_nx = dx / (dist + 1e-6)
    limb_ny = dy / (dist + 1e-6)
    sun_align = np.clip(limb_nx * sun_dir_2d[0] + limb_ny * sun_dir_2d[1] + 0.45, 0.15, 1.25)

    atmo_tight = np.exp(-alt / 0.016) * sun_align
    atmo_broad = np.exp(-alt / 0.085) * (0.55 + 0.45 * sun_align)
    atmo_wide = np.exp(-alt / 0.24) * 0.42
    atmo_col = (
        atmo_tight[..., None] * np.array([0.96, 0.99, 1.0], dtype=np.float32) * 1.15
        + atmo_broad[..., None] * np.array([0.36, 0.72, 1.0], dtype=np.float32) * 0.88
        + atmo_wide[..., None] * np.array([0.18, 0.50, 0.92], dtype=np.float32) * 0.55
    )
    img += atmo_col

    # ---- 3. SUNLIT PLANETARY SURFACE: DEEP SAPPHIRE OCEAN + METEOROLOGICAL SWIRL CLOUD SYSTEMS ----
    nx = np.zeros_like(dx)
    ny = np.zeros_like(dy)
    nz = np.zeros_like(dx)
    nx[inside] = dx[inside] / R
    ny[inside] = dy[inside] / R
    nz[inside] = np.sqrt(np.maximum(0.0, 1.0 - nx[inside] ** 2 - ny[inside] ** 2))

    # Spherical projection coordinates for genuine planet curvature perspective!
    lon = np.arctan2(nx, nz + 1e-5)
    lat = np.arcsin(np.clip(ny, -0.999, 0.999))

    # Domain-warped meteorological jet-stream bands & cyclone swirls (looks like real ISS photography!)
    px = lon * 4.2 + 1.15
    py = lat * 5.8 - 0.35
    warp_x = fbm_2d(px * 0.95, py * 0.95, octaves=4, seed=17) * 1.15
    warp_y = fbm_2d(px * 0.95 + 4.3, py * 0.95 - 2.1, octaves=4, seed=29) * 1.15

    # Primary swirling cyclone & trade-wind cloud fronts
    c_macro = fbm_2d(px + warp_x, py + warp_y, octaves=6, seed=43)
    # Fine crisp high-altitude cumulus detail + wispy cirrus filaments
    c_detail = fbm_2d((px + warp_x * 0.8) * 2.8, (py + warp_y * 0.8) * 3.4, octaves=5, seed=71)
    cloud_field = c_macro * 0.74 + c_detail * 0.26

    # Cloud density mask with crisp clear ocean windows & bright dense storm fronts
    cloud_thick = np.clip((cloud_field - 0.45) / 0.26, 0.0, 1.0)
    cloud_thick = cloud_thick * cloud_thick * (3.0 - 2.0 * cloud_thick)
    cirrus = np.clip((c_detail - 0.48) / 0.32, 0.0, 1.0) * 0.35
    cloud_alpha = np.clip(cloud_thick + cirrus * (1.0 - cloud_thick), 0.0, 1.0)

    # Real directional cloud-shadow offset cast onto ocean below!
    sun_vec = np.array([-0.52, -0.56, 0.65], dtype=np.float32)
    sun_vec /= np.linalg.norm(sun_vec)
    c_shadow_sample = fbm_2d(px + warp_x - 0.065, py + warp_y - 0.055, octaves=4, seed=43)
    cloud_shadow = np.clip((c_shadow_sample - 0.47) / 0.22, 0.0, 1.0) * 0.42

    # Directional sunlight shading on curved Earth + sunlit specular ocean glint!
    ndl = np.clip(nx * sun_vec[0] + ny * sun_vec[1] + nz * sun_vec[2], 0.0, 1.0)
    # View vector is (0, 0, 1) -> Half vector for dazzling orbital sunlight ocean glint
    half_v = sun_vec + np.array([0.0, 0.0, 1.0], dtype=np.float32)
    half_v /= np.linalg.norm(half_v)
    ocean_glint = np.power(np.clip(nx * half_v[0] + ny * half_v[1] + nz * half_v[2], 0.0, 1.0), 22.0) * 0.42

    # Ocean base: deep royal orbital cobalt-blue to sunlit turquoise shallows
    shallow = np.clip((fbm_2d(px * 0.55 + 2.0, py * 0.55, octaves=3, seed=99) - 0.46) * 2.5, 0.0, 1.0)
    ocean_deep = np.array([0.03, 0.17, 0.42], dtype=np.float32)
    ocean_mid = np.array([0.06, 0.34, 0.64], dtype=np.float32)
    ocean_col = ocean_deep * (1.0 - shallow[..., None]) + ocean_mid * shallow[..., None]
    ocean_col *= (0.42 + 0.78 * ndl[..., None]) * (1.0 - cloud_shadow[..., None])
    ocean_col += ocean_glint[..., None] * np.array([0.85, 0.94, 1.0], dtype=np.float32) * (1.0 - cloud_alpha[..., None])

    # Cloud tops: crisp sunlit alabaster-white highlights with cool cerulean-blue cloud undersides
    cloud_lit_grad = np.clip((c_detail - 0.38) * 1.4, 0.0, 1.0)
    cloud_shade_col = np.array([0.62, 0.74, 0.88], dtype=np.float32)
    cloud_bright_col = np.array([0.99, 0.99, 1.0], dtype=np.float32)
    cloud_col = cloud_shade_col * (1.0 - cloud_lit_grad[..., None]) + cloud_bright_col * cloud_lit_grad[..., None]
    cloud_col *= (0.52 + 0.56 * np.power(ndl, 0.65)[..., None])

    planet_col = ocean_col * (1.0 - cloud_alpha[..., None]) + cloud_col * cloud_alpha[..., None]

    # Fresnel atmospheric haze brightening toward the curved horizon limb (real Rayleigh scatter!)
    fresnel = np.power(np.clip(1.0 - nz, 0.0, 1.0), 2.35)
    horizon_scatter = np.array([0.52, 0.80, 1.0], dtype=np.float32) * (0.68 + 0.42 * ndl[..., None])
    planet_col = planet_col * (1.0 - fresnel[..., None] * 0.78) + horizon_scatter * (fresnel[..., None] * 0.88)

    # Razor-thin luminous sunlight terminator rim right along the horizon crest
    rim_edge = np.exp(-np.maximum(0.0, R - dist) / 0.011) * sun_align
    planet_col += rim_edge[..., None] * np.array([0.95, 0.98, 1.0], dtype=np.float32) * 0.72

    # Silky-smooth 6px atmospheric limb blend (zero dark edge step!)
    t_edge = np.clip((R - dist) / 0.0085, 0.0, 1.0)
    edge_aa = (t_edge * t_edge * (3.0 - 2.0 * t_edge))[..., None]
    final = img * (1.0 - edge_aa) + planet_col * edge_aa
    # Continuous subtle luminous blue-white atmospheric halo straddling the limb crest
    limb_glow = np.exp(-((dist - R) / 0.014) ** 2) * sun_align * 0.48
    final += limb_glow[..., None] * np.array([0.82, 0.94, 1.0], dtype=np.float32)

    # Subtle sunlit upper-left solar flare bloom (crisp photographic atmosphere, never milky)
    flare_d = np.sqrt((u + 0.42) ** 2 + (v + (0.45 if is_icon else 0.72)) ** 2)
    flare = np.exp(-flare_d * 2.8) * 0.24
    final += flare[..., None] * np.array([1.0, 0.96, 0.86], dtype=np.float32)

    # Gentle ACES-like filmic rolloff so whites stay gleaming and blues stay vibrant
    final = np.clip(final, 0.0, 2.5)
    final = (final * (2.51 * final + 0.03)) / (final * (2.43 * final + 0.59) + 0.14)
    final = np.power(np.clip(final, 0.0, 1.0), 1.0 / 1.05)

    rgb8 = (final * 255.0).astype(np.uint8)
    return Image.fromarray(rgb8, mode="RGB")


def main():
    os.makedirs(os.path.dirname(OUT_BG), exist_ok=True)
    os.makedirs(os.path.dirname(OUT_ICON_BG), exist_ok=True)

    print("[ISS EARTH] Rendering 900x1600 physically-based sunlit orbital daylight photograph...")
    bg = render_iss_daylight_orbit(900, 1600, is_icon=False)
    bg.save(OUT_BG, quality=94, optimize=True)
    print(f"[ISS EARTH] Saved {OUT_BG}")

    print("[ISS EARTH] Rendering 1024x1024 sunlit orbital Adaptive Icon background...")
    ib = render_iss_daylight_orbit(1024, 1024, is_icon=True).convert("RGBA")
    ib.save(OUT_ICON_BG, optimize=True)
    print(f"[ISS EARTH] Saved {OUT_ICON_BG}")


if __name__ == "__main__":
    main()
