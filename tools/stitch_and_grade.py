"""
System Python 3.12 Post-Processor:
  1. Packs 80 Blender 3D avionics icons -> public/assets/chips/atlas_chips.png
  2. Packs 16 Blender 3D enameled mission patches -> public/assets/chips/atlas_patches.png
  3. Synthesizes high-precision additive optical VFX sheet -> public/assets/vfx/atlas_vfx.png
  4. Applies studio NASA-Punk micro-contrast & color vibrancy grade to Albedo sprites & UI
     (never touching Normal or ORM maps!) so white ceramic, gold foil, cobalt solar, and safety orange POP!
  5. Generates 192px & 512px icon derivatives.
"""

import os
import glob
import numpy as np
from PIL import Image, ImageEnhance

ROOT = r"c:\Orbital Foundry"
BRAND_DIR = os.path.join(ROOT, "public", "assets", "brand")
SPRITE_DIR = os.path.join(ROOT, "public", "assets", "sprites")
UI_DIR = os.path.join(ROOT, "public", "assets", "ui")
CHIPS_TMP = os.path.join(ROOT, "assets_src", "blender", "chips")
PATCH_TMP = os.path.join(ROOT, "assets_src", "blender", "patches")
OUT_CHIPS = os.path.join(ROOT, "public", "assets", "chips")
OUT_VFX = os.path.join(ROOT, "public", "assets", "vfx")

os.makedirs(OUT_CHIPS, exist_ok=True)
os.makedirs(OUT_VFX, exist_ok=True)


def grade_nasa_punk(img: Image.Image, contrast=1.22, color=1.34, brightness=0.93) -> Image.Image:
    """Crisp aerospace studio grade preserving transparent alpha cleanly."""
    rgba = img.convert("RGBA")
    r, g, b, a = rgba.split()
    rgb = Image.merge("RGB", (r, g, b))
    rgb = ImageEnhance.Brightness(rgb).enhance(brightness)
    rgb = ImageEnhance.Contrast(rgb).enhance(contrast)
    rgb = ImageEnhance.Color(rgb).enhance(color)
    # Apply subtle S-curve gamma to deepen metallic shadows & brighten ceramic speculars
    arr = np.asarray(rgb, dtype=np.float32) / 255.0
    arr = np.power(np.clip(arr, 0.0, 1.0), 1.08)
    rgb = Image.fromarray((arr * 255).astype(np.uint8), mode="RGB")
    nr, ng, nb = rgb.split()
    return Image.merge("RGBA", (nr, ng, nb, a))


def main():
    # 1. Grade all Albedo game sprites (skip _normal.png and _orm.png!)
    graded = 0
    for path in glob.glob(os.path.join(SPRITE_DIR, "*.png")):
        base = os.path.basename(path)
        if base.endswith("_normal.png") or base.endswith("_orm.png"):
            continue
        im = Image.open(path)
        out = grade_nasa_punk(im, contrast=1.26, color=1.38, brightness=0.91)
        out.save(path, optimize=True)
        graded += 1
    print(f"[GRADE] Graded {graded} Albedo sprites (Normal & ORM maps preserved raw)")

    # 2. Grade cockpit UI hardware plates
    ui_graded = 0
    for path in glob.glob(os.path.join(UI_DIR, "*.png")):
        im = Image.open(path)
        out = grade_nasa_punk(im, contrast=1.18, color=1.28, brightness=0.94)
        out.save(path, optimize=True)
        ui_graded += 1
    print(f"[GRADE] Graded {ui_graded} cockpit hardware UI plates")

    # 3. Pack 80 Avionics Chip Icons -> 8 cols x 10 rows @ 128x128 = 1024x1280
    chip_atlas = Image.new("RGBA", (8 * 128, 10 * 128), (0, 0, 0, 0))
    for i in range(80):
        p = os.path.join(CHIPS_TMP, f"chip_{i:02d}.png")
        if os.path.exists(p):
            tile = Image.open(p).convert("RGBA").resize((128, 128), Image.Resampling.LANCZOS)
            tile = grade_nasa_punk(tile, contrast=1.24, color=1.36, brightness=0.92)
            chip_atlas.paste(tile, ((i % 8) * 128, (i // 8) * 128))
    chip_atlas.save(os.path.join(OUT_CHIPS, "atlas_chips.png"), optimize=True)
    print("[ATLAS] atlas_chips.png (1024x1280, 80 modules) OK")

    # 4. Pack 16 Mission Patch Medallions -> 4x4 @ 128x128 = 512x512
    patch_atlas = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    for i in range(16):
        p = os.path.join(PATCH_TMP, f"patch_{i:02d}.png")
        if os.path.exists(p):
            tile = Image.open(p).convert("RGBA").resize((128, 128), Image.Resampling.LANCZOS)
            tile = grade_nasa_punk(tile, contrast=1.22, color=1.34, brightness=0.92)
            patch_atlas.paste(tile, ((i % 4) * 128, (i // 4) * 128))
    patch_atlas.save(os.path.join(OUT_CHIPS, "atlas_patches.png"), optimize=True)
    print("[ATLAS] atlas_patches.png (512x512, 16 patches) OK")

    # 5. Synthesize 512x512 Additive Optical VFX Atlas (4x4 @ 128x128)
    vfx = np.zeros((512, 512, 4), dtype=np.float32)
    yy, xx = np.mgrid[0:128, 0:128].astype(np.float32)
    cx, cy = 63.5, 63.5
    dx, dy = (xx - cx) / 64.0, (yy - cy) / 64.0
    r = np.sqrt(dx * dx + dy * dy) + 1e-6
    ang = np.arctan2(dy, dx)

    def place(col_i, row_i, rgb, alpha):
        a = np.clip(alpha, 0.0, 1.0)
        x0, y0 = col_i * 128, row_i * 128
        vfx[y0:y0 + 128, x0:x0 + 128, 0] = np.clip(rgb[0], 0, 1) * a
        vfx[y0:y0 + 128, x0:x0 + 128, 1] = np.clip(rgb[1], 0, 1) * a
        vfx[y0:y0 + 128, x0:x0 + 128, 2] = np.clip(rgb[2], 0, 1) * a
        vfx[y0:y0 + 128, x0:x0 + 128, 3] = a

    for k in range(4):
        spread = 0.24 + k * 0.07
        plume = np.exp(-((dx / spread) ** 2 + ((dy + 0.1) / 0.55) ** 2)) * np.clip(1.0 - r * 1.15, 0, 1)
        core = np.exp(-(r * (3.5 - k * 0.3)) ** 2)
        place(k, 0, (0.55 + 0.45 * core, 0.88 + 0.12 * core, 1.0), plume * 0.9 + core)

    for k in range(4):
        ring_r = 0.36 + k * 0.12
        ring = np.exp(-((r - ring_r) / 0.055) ** 2) * np.clip(1.0 - r, 0, 1)
        star = np.exp(-(np.abs(dx) * 9.0)) * np.exp(-(r * 2.2)) + np.exp(-(np.abs(dy) * 9.0)) * np.exp(-(r * 2.2))
        core = np.exp(-(r * 4.0) ** 2)
        a = np.clip(ring * 0.95 + star * (0.8 if k < 2 else 0.25) + core * (0.9 if k < 2 else 0.2), 0, 1)
        place(k, 1, (0.72 + 0.28 * core, 0.92 + 0.08 * core, 1.0), a)

    for k in range(4):
        rays = (0.5 + 0.5 * np.cos(ang * (6 + k * 2) + k)) ** 4
        burst = (np.exp(-(r * 2.4) ** 2) + rays * np.exp(-(r * 1.8) ** 2) * 0.85) * np.clip(1.0 - r * 1.05, 0, 1)
        core = np.exp(-(r * 4.5) ** 2)
        place(k, 2, (1.0, 0.80 + 0.20 * core, 0.24 + 0.70 * core), burst)

    for k in range(4):
        ring = np.exp(-((r - (0.50 + k * 0.06)) / 0.075) ** 2) * np.clip(1.0 - r, 0, 1)
        core = np.exp(-(r * 3.0) ** 2) * (0.9 if k < 2 else 0.15)
        if k < 2:
            place(k, 3, (1.0, 0.46 + 0.45 * core, 0.08 + 0.50 * core), ring + core)
        else:
            place(k, 3, (0.28 + 0.6 * core, 0.78 + 0.2 * core, 1.0), ring * 1.1 + core)

    vfx_img = Image.fromarray((np.clip(vfx, 0, 1) * 255).astype(np.uint8), mode="RGBA")
    vfx_img.save(os.path.join(OUT_VFX, "atlas_vfx.png"), optimize=True)
    print("[ATLAS] atlas_vfx.png (512x512, 16 optical VFX) OK")

    # 6. Grade Master Icon + FG + Splash & create derivatives
    for fn in ("app_icon_master.png", "ic_launcher_foreground.png"):
        p = os.path.join(BRAND_DIR, fn)
        if os.path.exists(p):
            im = Image.open(p)
            grade_nasa_punk(im, contrast=1.18, color=1.28, brightness=0.95).save(p, optimize=True)

    master_p = os.path.join(BRAND_DIR, "app_icon_master.png")
    if os.path.exists(master_p):
        im = Image.open(master_p).convert("RGBA")
        im.resize((192, 192), Image.Resampling.LANCZOS).save(os.path.join(BRAND_DIR, "app_icon_192.png"), optimize=True)
        im.resize((512, 512), Image.Resampling.LANCZOS).save(os.path.join(BRAND_DIR, "app_icon_512.png"), optimize=True)
        print("[ICON] Generated graded 192px & 512px icon derivatives OK")


if __name__ == "__main__":
    main()
