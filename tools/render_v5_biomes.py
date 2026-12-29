"""
Orbital Foundry: Starship Circuit — v5 Dedicated Orbital Biome Photograph Generator
Renders 2 brand-new 1080x1920 ISS physically-based biome backdrops:
  1. bg_orbit_terminator.jpg — High-Altitude Gold-Cobalt Orbital Terminator (Waves 4-6):
     Sweeping golden-amber twilight limb across swirling ocean clouds transitioning into
     sapphire twilight stratosphere with crisp golden Rayleigh atmospheric scattering!
  2. bg_orbit_ring.jpg — Deep-Orbit Megastructure Foundry Ring (Waves 7-15+):
     High-altitude lunar/deep-orbit panorama with distant sunlit titanium orbital collector
     ring arc sweeping behind the combat arena & crisp sunlit blue-gold atmospheric haze!
"""

import os
import math
import numpy as np
from PIL import Image, ImageFilter

OUT_TERM = r"c:\Orbital Foundry\public\assets\bg\bg_orbit_terminator.jpg"
OUT_RING = r"c:\Orbital Foundry\public\assets\bg\bg_orbit_ring.jpg"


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
    return (v00 * (1.0 - ux) + v10 * ux) * (1.0 - uy) + (v01 * (1.0 - ux) + v11 * ux) * uy


def fbm_2d(x, y, octaves=5, seed=1, lac=2.05, gain=0.52):
    val = np.zeros_like(x, dtype=np.float32)
    amp = 0.5
    freq = 1.0
    for o in range(octaves):
        val += amp * value_noise_2d(x * freq, y * freq, seed + o * 31)
        freq *= lac
        amp *= gain
    return val


def tone_map_and_save(img, out_path):
    # Filmic ACES-like gentle S-curve to prevent clipped highlights
    x = np.clip(img, 0.0, None)
    mapped = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)
    mapped = np.clip(mapped, 0.0, 1.0)
    rgb = (np.power(mapped, 1.0 / 2.2) * 255.0).astype(np.uint8)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    im = Image.fromarray(rgb, mode="RGB")
    im.save(out_path, "JPEG", quality=90, optimize=True)
    print(f"[V5 BIOME] Saved {out_path} ({os.path.getsize(out_path) // 1024} KB)")


def render_terminator_biome(w=1080, h=1920):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = (xx - w * 0.5) / float(w)
    v = (yy - h * 0.5) / float(w)

    # Planet limb sweeping diagonally from lower-left to mid-right (classic ISS sunrise/terminator view!)
    cx, cy, R = -0.38, 1.56, 1.92
    dx = u - cx
    dy = v - cy
    dist = np.sqrt(dx * dx + dy * dy)
    inside = dist < R

    # Deep stratospheric indigo-cobalt sky transitioning to warm amber horizon glow
    sky_t = np.clip(yy / float(h), 0.0, 1.0)[..., None]
    sky = np.array([0.025, 0.055, 0.16], dtype=np.float32) * (1.0 - sky_t) + np.array([0.11, 0.21, 0.44], dtype=np.float32) * sky_t

    # Pinpoint stars in deep upper band
    rng = np.random.default_rng(5102)
    for x0, y0, br in zip(rng.integers(0, w, 190), rng.integers(0, int(h * 0.52), 190), rng.uniform(0.3, 0.95, 190)):
        if dist[y0, x0] > R + 0.06:
            fade = max(0.0, 1.0 - y0 / (h * 0.52)) ** 1.4
            sky[y0, x0] += br * fade * np.array([0.96, 0.95, 1.0], dtype=np.float32)

    img = sky.copy()

    # Dramatic golden-amber + cyan Rayleigh orbital terminator limb glow!
    alt = np.maximum(0.0, dist - R)
    limb_nx = dx / (dist + 1e-6)
    limb_ny = dy / (dist + 1e-6)
    # Sun rising over upper-right horizon edge!
    sun_focus = np.clip(limb_nx * 0.72 + limb_ny * -0.68 + 0.48, 0.1, 1.35)
    atmo_gold = np.exp(-alt / 0.022) * (sun_focus ** 1.4)
    atmo_amber = np.exp(-alt / 0.095) * sun_focus
    atmo_blue = np.exp(-alt / 0.26) * 0.52
    img += (
        atmo_gold[..., None] * np.array([1.28, 0.88, 0.36], dtype=np.float32)
        + atmo_amber[..., None] * np.array([0.95, 0.48, 0.16], dtype=np.float32) * 0.72
        + atmo_blue[..., None] * np.array([0.18, 0.46, 0.88], dtype=np.float32) * 0.55
    )

    # Planet surface with warm golden sunlit clouds on right -> cobalt shadow on left!
    nx = np.zeros_like(dx)
    ny = np.zeros_like(dy)
    nz = np.zeros_like(dx)
    nx[inside] = dx[inside] / R
    ny[inside] = dy[inside] / R
    nz[inside] = np.sqrt(np.maximum(0.0, 1.0 - nx[inside] ** 2 - ny[inside] ** 2))

    lon = np.arctan2(nx, nz + 1e-5)
    lat = np.arcsin(np.clip(ny, -0.999, 0.999))
    px = lon * 4.4 + 2.3
    py = lat * 5.6 + 0.7
    wx = fbm_2d(px * 0.9, py * 0.9, octaves=4, seed=91) * 1.1
    wy = fbm_2d(px * 0.9 + 3.1, py * 0.9 - 1.7, octaves=4, seed=103) * 1.1
    cloud_field = fbm_2d(px + wx, py + wy, octaves=5, seed=127)
    cloud_a = np.clip((cloud_field - 0.44) / 0.28, 0.0, 1.0)
    cloud_a = cloud_a * cloud_a * (3.0 - 2.0 * cloud_a)

    # Grazing sunlight vector for dramatic terminator sunset band!
    sun_vec = np.array([0.78, -0.42, 0.46], dtype=np.float32)
    sun_vec /= np.linalg.norm(sun_vec)
    ndl = np.clip(nx * sun_vec[0] + ny * sun_vec[1] + nz * sun_vec[2], 0.0, 1.0)
    twilight_band = np.exp(-((ndl - 0.22) / 0.18) ** 2)

    ocean_col = (
        np.array([0.04, 0.12, 0.28], dtype=np.float32) * (0.35 + ndl[..., None] * 0.95)
        + twilight_band[..., None] * np.array([0.38, 0.20, 0.08], dtype=np.float32) * 0.55
    )
    cloud_col = (
        np.array([0.92, 0.88, 0.82], dtype=np.float32) * (0.22 + ndl[..., None] * 0.92)
        + twilight_band[..., None] * np.array([1.10, 0.56, 0.18], dtype=np.float32) * 0.65
    )
    surf = ocean_col * (1.0 - cloud_a[..., None]) + cloud_col * cloud_a[..., None]

    # Smooth limb transition (zero 1px seam!)
    edge_blend = np.clip((R - dist) / 0.018, 0.0, 1.0)
    edge_blend = edge_blend * edge_blend * (3.0 - 2.0 * edge_blend)
    rim_haze = np.exp(-np.maximum(0.0, R - dist) / 0.045) * edge_blend
    surf = surf * (1.0 - rim_haze[..., None] * 0.55) + np.array([0.95, 0.72, 0.38], dtype=np.float32) * rim_haze[..., None] * 0.65
    img = img * (1.0 - edge_blend[..., None]) + surf * edge_blend[..., None]

    tone_map_and_save(img, OUT_TERM)


def render_foundry_ring_biome(w=1080, h=1920):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = (xx - w * 0.5) / float(w)
    v = (yy - h * 0.5) / float(w)

    # High-altitude deep-orbit sky with sunlit cobalt-slate earth below & sweeping orbital ring megastructure!
    sky_t = np.clip(yy / float(h), 0.0, 1.0)[..., None]
    img = (
        np.array([0.02, 0.05, 0.13], dtype=np.float32) * (1.0 - sky_t)
        + np.array([0.07, 0.17, 0.34], dtype=np.float32) * sky_t
    )

    # Crisp orbital starfield + subtle sunlit solar dust band
    rng = np.random.default_rng(9042)
    for x0, y0, br in zip(rng.integers(0, w, 240), rng.integers(0, h, 240), rng.uniform(0.28, 0.95, 240)):
        img[y0, x0] += br * np.array([0.88, 0.94, 1.0], dtype=np.float32)

    # Subtle diagonal orbital solar haze band
    diag = np.exp(-(((u * 0.72 + v * 0.68) + 0.12) / 0.42) ** 2)
    img += diag[..., None] * np.array([0.06, 0.14, 0.24], dtype=np.float32)

    # Distant curved sunlit planet rim at the very bottom (GEO altitude feels HUGE!)
    cx, cy, R = 0.06, 2.08, 1.68
    dx = u - cx
    dy = v - cy
    dist = np.sqrt(dx * dx + dy * dy)
    alt = np.maximum(0.0, dist - R)
    img += (
        np.exp(-alt / 0.025)[..., None] * np.array([0.52, 0.84, 1.08], dtype=np.float32) * 0.92
        + np.exp(-alt / 0.14)[..., None] * np.array([0.14, 0.44, 0.86], dtype=np.float32) * 0.58
    )
    edge_blend = np.clip((R - dist) / 0.015, 0.0, 1.0)
    edge_blend = edge_blend * edge_blend * (3.0 - 2.0 * edge_blend)
    planet_noise = fbm_2d(u * 6.5 + 1.2, v * 6.5 - 0.8, octaves=4, seed=211)
    p_col = np.array([0.09, 0.26, 0.56], dtype=np.float32) * (0.65 + planet_noise[..., None] * 0.55)
    img = img * (1.0 - edge_blend[..., None]) + p_col * edge_blend[..., None]

    # COLOSSAL DISTANT ORBITAL FOUNDRY MEGASTRUCTURE RING ARC sweeping across upper-middle sky!
    rcx, rcy = -0.62, 0.25
    rd = np.sqrt((u - rcx) ** 2 + ((v - rcy) * 1.42) ** 2)
    ring_main = np.exp(-((rd - 1.08) / 0.024) ** 2)
    ring_inner = np.exp(-((rd - 0.98) / 0.008) ** 2)
    ring_outer = np.exp(-((rd - 1.18) / 0.009) ** 2)
    # Periodic illuminated structural ribs & amber beacon segments along the giant orbital ring!
    ring_ang = np.arctan2((v - rcy) * 1.42, u - rcx)
    ribs = (np.sin(ring_ang * 72.0) * 0.5 + 0.5) ** 2
    beacons = np.power(np.maximum(0.0, np.sin(ring_ang * 18.0)), 14.0)

    ring_col = (
        ring_main[..., None] * (np.array([0.24, 0.34, 0.48], dtype=np.float32) * (0.55 + 0.65 * ribs[..., None]))
        + (ring_inner + ring_outer)[..., None] * np.array([0.46, 0.64, 0.86], dtype=np.float32) * 0.55
        + ring_main[..., None] * beacons[..., None] * np.array([1.15, 0.72, 0.22], dtype=np.float32) * 0.85
    )
    img += ring_col * (1.0 - edge_blend[..., None])

    tone_map_and_save(img, OUT_RING)


if __name__ == "__main__":
    render_terminator_biome()
    render_foundry_ring_biome()
