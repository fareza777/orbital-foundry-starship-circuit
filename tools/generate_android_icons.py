"""
Generates complete Android Adaptive App Icon resources + legacy launcher icons
from Blender-baked 1024x1024 masters into android/app/src/main/res/mipmap-*.
"""

import os
from PIL import Image, ImageDraw

ROOT = r"c:\Orbital Foundry"
BRAND = os.path.join(ROOT, "public", "assets", "brand")
RES = os.path.join(ROOT, "android", "app", "src", "main", "res")

MASTER = Image.open(os.path.join(BRAND, "app_icon_master.png")).convert("RGBA")
FG = Image.open(os.path.join(BRAND, "ic_launcher_foreground.png")).convert("RGBA")
BG = Image.open(os.path.join(BRAND, "ic_launcher_background.png")).convert("RGBA")

# Legacy icon sizes (48dp baseline) & Adaptive layer sizes (108dp baseline)
DENSITIES = {
    "mdpi": (48, 108),
    "hdpi": (72, 162),
    "xhdpi": (96, 216),
    "xxhdpi": (144, 324),
    "xxxhdpi": (192, 432),
}


def make_round_icon(img: Image.Image, size: int) -> Image.Image:
    sq = img.resize((size, size), Image.Resampling.LANCZOS)
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((0, 0, size - 1, size - 1), fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(sq, (0, 0), mask)
    return out


def main():
    for dens, (legacy_px, adapt_px) in DENSITIES.items():
        d = os.path.join(RES, f"mipmap-{dens}")
        os.makedirs(d, exist_ok=True)
        MASTER.resize((legacy_px, legacy_px), Image.Resampling.LANCZOS).save(
            os.path.join(d, "ic_launcher.png"), optimize=True
        )
        make_round_icon(MASTER, legacy_px).save(
            os.path.join(d, "ic_launcher_round.png"), optimize=True
        )
        FG.resize((adapt_px, adapt_px), Image.Resampling.LANCZOS).save(
            os.path.join(d, "ic_launcher_foreground.png"), optimize=True
        )
        BG.resize((adapt_px, adapt_px), Image.Resampling.LANCZOS).save(
            os.path.join(d, "ic_launcher_background.png"), optimize=True
        )
        print(f"[ANDROID ICON] mipmap-{dens}: legacy={legacy_px}px, adaptive={adapt_px}px OK")

    # Ensure mipmap-anydpi-v26 adaptive icon XML points to our foreground & background bitmaps
    anydpi = os.path.join(RES, "mipmap-anydpi-v26")
    os.makedirs(anydpi, exist_ok=True)
    xml = """<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
"""
    for fn in ("ic_launcher.xml", "ic_launcher_round.xml"):
        with open(os.path.join(anydpi, fn), "w", encoding="utf-8") as f:
            f.write(xml)
    print("[ANDROID ICON] mipmap-anydpi-v26 adaptive XMLs written OK")

    # Also write crisp static Android 12+ splash icon & background so launch transition is seamless
    drawable_dir = os.path.join(RES, "drawable")
    os.makedirs(drawable_dir, exist_ok=True)
    MASTER.resize((512, 512), Image.Resampling.LANCZOS).save(
        os.path.join(drawable_dir, "splash.png"), optimize=True
    )
    print("[ANDROID ICON] drawable/splash.png updated OK")


if __name__ == "__main__":
    main()
