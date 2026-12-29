"""
Orbital Foundry: Starship Circuit — v5 Tactical Enemy PBR Sprite Baker (Blender 5.3)
Bakes 2 brand-new unmanned aerospace tactical units (Albedo + Normal + ORM):
  1. enemy_emp_jammer (256x256)   — Copper-coil EMP Interference Satellite (slows circuit bus -25%)
  2. enemy_repair_drone (256x256) — White-ceramic & Sapphire Shield Repair Satellite
"""

import os
import sys
import math
import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blender_lib import (
    clear_scene,
    setup_orbital_studio_hdri,
    setup_ortho_camera,
    create_material_library,
    add_box,
    add_cyl,
    add_sphere,
    add_ring,
    add_prism,
    add_solar_wing_assembly,
    render_pbr_sprite,
    clear_collection,
)

OUT_DIR = r"c:\Orbital Foundry\public\assets\sprites"


def build_enemy_emp_jammer(col, m):
    """Unmanned Copper-Coil EMP Jammer Satellite with rotating amber interference rings."""
    # Octagonal dark carbon & titanium chassis core
    add_cyl(col, "JammerBase", (0, 0, -0.02), radius=0.58, depth=0.34, verts=8, mat=m['carbon'], bevel=0.02)
    add_cyl(col, "JammerArmor", (0, 0, 0.08), radius=0.48, depth=0.28, verts=8, mat=m['dark_titanium'], bevel=0.018)
    # Concentric copper electromagnetic jamming coils + glowing amber capacitor ring!
    add_ring(col, "OuterCopperCoil", (0, 0, 0.14), major_r=0.92, minor_r=0.075, segs=36, mat=m['copper'])
    add_ring(col, "MidGlowRing", (0, 0, 0.22), major_r=0.68, minor_r=0.042, segs=32, mat=m['glow_orange'])
    add_cyl(col, "CenterCore", (0, 0, 0.26), radius=0.22, depth=0.10, verts=16, mat=m['gold_foil'], bevel=0.014)
    add_cyl(col, "CoreBeacon", (0, 0, 0.32), radius=0.11, depth=0.04, verts=16, mat=m['glow_gold'], bevel=0.0)
    # 4 Radial High-Voltage Emitter Pylons
    for i in range(4):
        ang = math.radians(i * 90 + 45)
        cx, cy = math.cos(ang), math.sin(ang)
        add_box(col, f"PylonArm_{i}", (cx * 0.68, cy * 0.68, 0.06), (0.64, 0.16, 0.14), rot=(0, 0, ang), mat=m['titanium'], bevel=0.014)
        add_cyl(col, f"CoilTip_{i}", (cx * 1.02, cy * 1.02, 0.12), radius=0.16, depth=0.22, verts=8, mat=m['orange'], bevel=0.014)
        add_cyl(col, f"CoilSpark_{i}", (cx * 1.02, cy * 1.02, 0.24), radius=0.075, depth=0.05, verts=12, mat=m['glow_orange'], bevel=0.0)


def build_enemy_repair_drone(col, m):
    """Unmanned Ceramic & Sapphire Shield Repair Satellite with twin repair beam emitters."""
    # Clean satin white ceramic hull with cobalt-sapphire cross-bay panels
    add_prism(col, "RepairHull", [
        (0.0, 0.86), (0.66, 0.34), (0.58, -0.68), (-0.58, -0.68), (-0.66, 0.34)
    ], thickness=0.26, z_center=0.06, mat=m['ceramic'], bevel=0.025)
    add_box(col, "DarkSpine", (0, -0.05, -0.02), (0.94, 1.38, 0.16), mat=m['carbon'], bevel=0.016)
    # Twin forward cyan-sapphire repair projector forks
    for s in (-1, 1):
        add_box(col, f"Fork_{s}", (s * 0.36, 0.64, 0.12), (0.18, 0.56, 0.14), mat=m['titanium'], bevel=0.014)
        add_cyl(col, f"EmitterTip_{s}", (s * 0.36, 0.94, 0.14), radius=0.11, depth=0.12, verts=16, mat=m['glow_cyan'], bevel=0.008)
        add_solar_wing_assembly(col, f"RepairWing_{s}", (s * 0.84, -0.18, 0.04), 0.44, 0.62, 0.0, m, s)
    # Central sapphire shield-transfer capacitor dome + gold retaining ring
    add_cyl(col, "DomeBase", (0, 0.02, 0.21), radius=0.32, depth=0.08, verts=20, mat=m['dark_titanium'], bevel=0.012)
    add_sphere(col, "SapphireDome", (0, 0.02, 0.23), radius=0.26, scale=(1.0, 1.0, 0.55), mat=m['sapphire'])
    add_ring(col, "DomeCyanTrim", (0, 0.02, 0.29), major_r=0.22, minor_r=0.024, segs=28, mat=m['glow_cyan'])
    add_box(col, "AftGoldVault", (0, -0.44, 0.20), (0.48, 0.22, 0.08), mat=m['gold_foil'], bevel=0.012)


def main():
    scene = clear_scene(raytrace=True, samples=32)
    setup_orbital_studio_hdri(scene, dark_mode=False)
    setup_ortho_camera(scene, ortho_scale=3.0, z_height=10.0)
    mats = create_material_library()

    asset_col = bpy.data.collections.new("AssetTemp")
    scene.collection.children.link(asset_col)

    jobs = [
        ("enemy_emp_jammer", build_enemy_emp_jammer, 256, 2.65, True),
        ("enemy_repair_drone", build_enemy_repair_drone, 256, 2.65, True),
    ]

    for idx, (name, builder, res, ortho_scale, bake_maps) in enumerate(jobs, 1):
        clear_collection(asset_col)
        builder(asset_col, mats)
        render_pbr_sprite(scene, asset_col, name, OUT_DIR, res=res, ortho_scale=ortho_scale, bake_maps=bake_maps)
        print(f"[V5 UNIT SPRITE {idx}/{len(jobs)}] {name} ({res}px + normal + orm) OK")


if __name__ == "__main__":
    main()
