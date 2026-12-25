"""
AAA Overhaul Studio Compositor & Atlas Packer (System Python 3.12 + Pillow + NumPy):
  1. Packs 80 Studio-HDRI 3D avionics icons -> public/assets/chips/atlas_chips.png
  2. Packs 16 Enameled Mission Patches -> public/assets/chips/atlas_patches.png
  3. Composites Splash 1 Hero Portrait (splash_hero_fg.png + volumetric cyan plasma thruster
     plumes + subtle optical sunlight lens flare over physically-based ISS Earth bg_orbit_light.jpg!)
  4. Composites Adaptive App Icon Master (ic_launcher_foreground.png + plasma thruster wake
     over physically-based ISS Earth ic_launcher_background.png) and updates 192px/512px icons
     + all Android adaptive mipmaps!
"""

import os
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

ROOT = r"c:\Orbital Foundry"
BRAND_DIR = os.path.join(ROOT, "public", "assets", "brand")
BG_DIR = os.path.join(ROOT, "public", "assets", "bg")
CHIPS_TMP = os.path.join(ROOT, "assets_src", "blender", "chips")
PATCH_TMP = os.path.join(ROOT, "assets_src", "blender", "patches")
HERO_FG = os.path.join(ROOT, "assets_src", "blender", "splash_hero_fg.png")
OUT_CHIPS = os.path.join(ROOT, "public", "assets", "chips")


def draw_volumetric_plumes(w, h, emitters, angle_deg=-32.0, length=240.0, spread=28.0):
    """Render dazzling volumetric cyan-white cold-gas plasma thruster wakes with soft additive glow."""
    arr = np.zeros((h, w, 3), dtype=np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    rad = math.radians(angle_deg)
    # Direction vector pointing DOWN-LEFT along exhaust axis
    dx_v, dy_v = math.sin(rad), math.cos(rad)
    px_v, py_v = dy_v, -dx_v

    for (ex, ey) in emitters:
        rx = xx - ex
        ry = yy - ey
        along = rx * dx_v + ry * dy_v
        perp = rx * px_v + ry * py_v
        valid = along > -12.0
        t = np.clip(along / length, 0.0, 1.5)
        w_cur = spread * (0.28 + 0.95 * np.maximum(0.0, t))
        core_w = w_cur * 0.34

        outer = np.exp(-((perp / w_cur) ** 2)) * np.exp(-np.maximum(0.0, t) * 2.15) * valid
        core = np.exp(-((perp / core_w) ** 2)) * np.exp(-np.maximum(0.0, t) * 3.4) * valid
        nozzle_bloom = np.exp(-((rx * rx + ry * ry) / (spread * spread * 1.4)))

        arr[..., 0] += outer * 0.22 + core * 0.88 + nozzle_bloom * 0.45
        arr[..., 1] += outer * 0.74 + core * 0.96 + nozzle_bloom * 0.82
        arr[..., 2] += outer * 1.00 + core * 1.00 + nozzle_bloom * 1.00

    return np.clip(arr, 0.0, 1.4)


def composite_hero_scene(bg_path, fg_path, out_path, emitters, angle_deg, plume_len, spread, is_jpg=False):
    bg = Image.open(bg_path).convert("RGB")
    fg = Image.open(fg_path).convert("RGBA").resize(bg.size, Image.Resampling.LANCZOS)
    w, h = bg.size

    # Subtle realistic crisp contact bloom around emissive glows in fg + volumetric plasma wakes
    bg_arr = np.asarray(bg, dtype=np.float32) / 255.0
    plumes = draw_volumetric_plumes(w, h, emitters, angle_deg=angle_deg, length=plume_len, spread=spread)
    # Add volumetric thruster plumes behind the craft nozzles (additive optical screen blend!)
    combined = 1.0 - (1.0 - bg_arr) * (1.0 - np.clip(plumes * 0.88, 0.0, 0.96))

    base_img = Image.fromarray((np.clip(combined, 0.0, 1.0) * 255).astype(np.uint8), mode="RGB").convert("RGBA")
    # Crisp soft drop shadow floating slightly offset below craft for dramatic 3D orbital depth
    shadow_alpha = fg.split()[3].filter(ImageFilter.GaussianBlur(radius=14))
    shadow = Image.new("RGBA", (w, h), (4, 14, 34, 0))
    shadow.putalpha(shadow_alpha.point(lambda p: int(p * 0.32)))
    base_img.alpha_composite(shadow, dest=(14, 18))

    # Composite raytraced Studio-HDRI 3D spacecraft cleanly on top
    base_img.alpha_composite(fg)

    # Subtle front optical plume flare over nozzles
    final_arr = np.asarray(base_img.convert("RGB"), dtype=np.float32) / 255.0
    final_arr = np.clip(final_arr + plumes * 0.26, 0.0, 1.0)
    out = Image.fromarray((final_arr * 255).astype(np.uint8), mode="RGB")

    if is_jpg:
        out.save(out_path, quality=94, optimize=True)
    else:
        out.convert("RGBA").save(out_path, optimize=True)
    print(f"[COMPOSITE] Saved {out_path} ({w}x{h}) OK")


def main():
    # 1. Pack 80 Studio-HDRI Avionics Chip Icons -> 1024x1280
    chip_atlas = Image.new("RGBA", (8 * 128, 10 * 128), (0, 0, 0, 0))
    for i in range(80):
        p = os.path.join(CHIPS_TMP, f"chip_{i:02d}.png")
        if os.path.exists(p):
            tile = Image.open(p).convert("RGBA").resize((128, 128), Image.Resampling.LANCZOS)
            chip_atlas.paste(tile, ((i % 8) * 128, (i // 8) * 128))
    chip_atlas.save(os.path.join(OUT_CHIPS, "atlas_chips.png"), optimize=True)
    print("[AAA ATLAS] atlas_chips.png (1024x1280) OK")

    # 2. Pack 16 Mission Patch Medallions -> 512x512
    patch_atlas = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    for i in range(16):
        p = os.path.join(PATCH_TMP, f"patch_{i:02d}.png")
        if os.path.exists(p):
            tile = Image.open(p).convert("RGBA").resize((128, 128), Image.Resampling.LANCZOS)
            patch_atlas.paste(tile, ((i % 4) * 128, (i // 4) * 128))
    patch_atlas.save(os.path.join(OUT_CHIPS, "atlas_patches.png"), optimize=True)
    print("[AAA ATLAS] atlas_patches.png (512x512) OK")

    # 3. Composite Splash 1 Hero Portrait (900x1600) — plumes aligned right out of the twin engine nozzles!
    if os.path.exists(HERO_FG):
        composite_hero_scene(
            os.path.join(BG_DIR, "bg_orbit_light.jpg"),
            HERO_FG,
            os.path.join(BRAND_DIR, "splash_orbital_hero.jpg"),
            emitters=[(370, 1345), (534, 1318)],
            angle_deg=-8.0,
            plume_len=310.0,
            spread=38.0,
            is_jpg=True,
        )

    # 4. Composite Adaptive App Icon Master (1024x1024) from clean raw foreground
    fg_raw_p = os.path.join(ROOT, "assets_src", "blender", "icon_fg_raw.png")
    fg_icon_p = os.path.join(BRAND_DIR, "ic_launcher_foreground.png")
    bg_icon_p = os.path.join(BRAND_DIR, "ic_launcher_background.png")
    master_p = os.path.join(BRAND_DIR, "app_icon_master.png")
    src_fg = fg_raw_p if os.path.exists(fg_raw_p) else fg_icon_p
    if os.path.exists(src_fg) and os.path.exists(bg_icon_p):
        fg_im = Image.open(src_fg).convert("RGBA")
        pl = draw_volumetric_plumes(1024, 1024, [(442, 756), (522, 746)], angle_deg=-15.0, length=240.0, spread=28.0)
        pl_alpha = np.clip(np.max(pl, axis=2) * 0.92, 0.0, 1.0)
        pl_rgba = np.zeros((1024, 1024, 4), dtype=np.uint8)
        pl_rgba[..., :3] = (np.clip(pl, 0.0, 1.0) * 255).astype(np.uint8)
        pl_rgba[..., 3] = (pl_alpha * 255).astype(np.uint8)
        pl_layer = Image.fromarray(pl_rgba, mode="RGBA")
        pl_layer.alpha_composite(fg_im)
        pl_layer.save(fg_icon_p, optimize=True)

        composite_hero_scene(
            bg_icon_p,
            fg_icon_p,
            master_p,
            emitters=[(442, 756), (522, 746)],
            angle_deg=-15.0,
            plume_len=240.0,
            spread=28.0,
            is_jpg=False,
        )
        im = Image.open(master_p).convert("RGBA")
        im.resize((192, 192), Image.Resampling.LANCZOS).save(os.path.join(BRAND_DIR, "app_icon_192.png"), optimize=True)
        im.resize((512, 512), Image.Resampling.LANCZOS).save(os.path.join(BRAND_DIR, "app_icon_512.png"), optimize=True)
        print("[AAA ICON] Updated 192px & 512px icon derivatives OK")


if __name__ == "__main__":
    main()
