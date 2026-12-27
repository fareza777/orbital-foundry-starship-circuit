"""
Orbital Foundry: Starship Circuit — v4 Massive Orbital Scale PBR Sprite Baker
Bakes 3 brand-new AAA Studio-HDRI Raytraced EEVEE 5.3 sprites (Albedo + Normal + ORM):
  1. boss_aegis_carrier (512x512)    — Wave 3 & 7 Mini-Boss Carrier Dreadnought
  2. boss_zenith_ring (512x512)      — Wave 15+ Colossal Screen-Wide Ring-Station Boss
  3. enemy_cargo_freighter (256x256) — Mid-Wave Unmanned Armored Supply Freighter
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
    add_hex_bolt,
    add_solar_wing_assembly,
    add_thruster_assembly,
    render_pbr_sprite,
    clear_collection,
)

OUT_DIR = r"c:\Orbital Foundry\public\assets\sprites"


def build_boss_aegis_carrier(col, m):
    """Aegis Carrier Dreadnought — Twin-bay unmanned aerospace carrier (Wave 3 & 7 Mini-Boss)."""
    # Dark heavy carbon backbone truss
    add_prism(col, "CarrierBackbone", [
        (-1.68, 0.42), (-0.95, 1.05), (0.95, 1.05), (1.68, 0.42),
        (1.62, -0.78), (0.78, -1.06), (-0.78, -1.06), (-1.62, -0.78),
    ], thickness=0.22, z_center=-0.05, mat=m['carbon'], bevel=0.025)

    # Twin outboard ceramic flight-deck hangar sponsons
    for s in (-1, 1):
        add_prism(col, f"HangarDeck_{s}", [
            (s * 0.62, 0.92), (s * 1.56, 0.36), (s * 1.50, -0.72), (s * 0.62, -0.88),
        ], thickness=0.24, z_center=0.08, mat=m['ceramic'], bevel=0.026)
        # Recessed dark drone launch runway bay with glowing amber launch guide strips
        add_box(col, f"RunwayCavity_{s}", (s * 1.06, -0.05, 0.19), (0.44, 1.18, 0.08), mat=m['dark_titanium'], bevel=0.014)
        for ry in (-0.42, -0.14, 0.14, 0.42):
            add_box(col, f"GuideLight_{s}_{ry}", (s * 1.06, ry, 0.24), (0.28, 0.045, 0.025), mat=m['glow_orange'], bevel=0.004)
        # Heavy orange warning chevron stripes & titanium bulkhead ribs
        add_box(col, f"OrangeTrim_{s}", (s * 1.38, 0.12, 0.215), (0.14, 0.72, 0.03), mat=m['orange'], bevel=0.006)
        add_box(col, f"FrontBumper_{s}", (s * 1.10, 0.68, 0.14), (0.56, 0.16, 0.18), rot=(0, 0, s * -0.35), mat=m['titanium'], bevel=0.016)
        # Outboard cobalt solar wing fins
        add_solar_wing_assembly(col, f"CarrierWing_{s}", (s * 1.66, -0.25, 0.04), 0.56, 0.92, 0.0, m, s)
        # Twin heavy rear thruster bells
        add_thruster_assembly(col, f"CarrierEngA_{s}", (s * 0.92, -0.98, 0.02), 1.05, m)
        add_thruster_assembly(col, f"CarrierEngB_{s}", (s * 1.28, -0.88, 0.02), 0.85, m)

    # Central command citadel with crinkled 24k Gold MLI thermal vault & twin sapphire arrays
    add_box(col, "CentralCitadel", (0, 0.08, 0.14), (1.18, 1.56, 0.26), mat=m['ceramic_warm'], bevel=0.028)
    add_box(col, "GoldVault", (0, -0.12, 0.26), (0.76, 0.94, 0.12), mat=m['gold_foil'], bevel=0.02)
    for y in (-0.36, 0.12):
        add_box(col, f"ClampBar_{y}", (0, y, 0.32), (0.86, 0.06, 0.03), mat=m['dark_titanium'], bevel=0.005)
        for sx in (-0.38, 0.38):
            add_hex_bolt(col, (sx, y, 0.34), radius=0.035, height=0.025, mat=m['titanium'])

    # Armored forward sapphire optics dome + central crimson threat beacon
    add_cyl(col, "OpticBase", (0, 0.58, 0.28), radius=0.28, depth=0.10, verts=16, mat=m['dark_titanium'], bevel=0.014)
    add_sphere(col, "OpticDome", (0, 0.58, 0.30), radius=0.22, scale=(1.0, 1.0, 0.55), mat=m['sapphire'])
    add_ring(col, "OpticGold", (0, 0.58, 0.35), major_r=0.18, minor_r=0.018, segs=28, mat=m['gold_pin'])

    add_cyl(col, "CoreCollar", (0, -0.12, 0.33), radius=0.26, depth=0.08, verts=12, mat=m['titanium'], bevel=0.01)
    add_ring(col, "CoreCopper", (0, -0.12, 0.37), major_r=0.20, minor_r=0.024, segs=24, mat=m['copper'])
    add_cyl(col, "CoreGlow", (0, -0.12, 0.37), radius=0.14, depth=0.04, verts=20, mat=m['glow_red'], bevel=0.0)


def build_boss_zenith_ring(col, m):
    """Zenith Orbital Ring-Station — Colossal double-ring Apex Megastructure (Wave 15+ Endless Boss)."""
    # Outer massive structural carbon & titanium rings
    add_ring(col, "OuterCarbon", (0, 0, -0.08), major_r=1.84, minor_r=0.16, segs=60, mat=m['carbon'])
    add_ring(col, "OuterTitanium", (0, 0, 0.02), major_r=1.82, minor_r=0.12, segs=60, mat=m['titanium'])
    add_ring(col, "MidCeramic", (0, 0, 0.12), major_r=1.40, minor_r=0.18, segs=36, mat=m['ceramic'])
    add_ring(col, "CopperSuperBus", (0, 0, 0.22), major_r=1.12, minor_r=0.055, segs=48, mat=m['copper'])
    add_ring(col, "GoldInnerRing", (0, 0, 0.20), major_r=0.88, minor_r=0.075, segs=36, mat=m['gold_foil'])

    # Central Armored Reactor Vault + Iris Shutter Housing
    add_cyl(col, "CentralHull", (0, 0, 0.08), radius=0.72, depth=0.46, verts=12, mat=m['dark_titanium'], bevel=0.028)
    add_ring(col, "ShutterBezel", (0, 0, 0.33), major_r=0.48, minor_r=0.05, segs=32, mat=m['titanium'])
    add_cyl(col, "ShutterCore", (0, 0, 0.32), radius=0.38, depth=0.10, verts=24, mat=m['glow_orange'], bevel=0.0)
    add_cyl(col, "InnerZenithEye", (0, 0, 0.38), radius=0.18, depth=0.06, verts=20, mat=m['glow_cyan'], bevel=0.0)

    # 6 Structural Weapon Spokes + Heavy Turret Hardpoints + Cobalt Solar Radiator Fins
    for i in range(6):
        ang = math.radians(i * 60)
        cx, cy = math.cos(ang), math.sin(ang)
        add_box(col, f"Spoke_{i}", (cx * 1.24, cy * 1.24, 0.04), (1.18, 0.24, 0.20), rot=(0, 0, ang), mat=m['dark_titanium'], bevel=0.016)
        add_cyl(col, f"BatteryBase_{i}", (cx * 1.82, cy * 1.82, 0.14), radius=0.28, depth=0.24, verts=8, mat=m['ceramic'], bevel=0.02)
        add_cyl(col, f"BatteryCap_{i}", (cx * 1.82, cy * 1.82, 0.27), radius=0.16, depth=0.08, verts=8, mat=m['crimson'], bevel=0.01)
        add_cyl(col, f"BatteryGlow_{i}", (cx * 1.82, cy * 1.82, 0.32), radius=0.085, depth=0.04, verts=12, mat=m['glow_red'], bevel=0.0)
        # Orange safety clamp on middle ring
        add_box(col, f"RingClamp_{i}", (cx * 1.40, cy * 1.40, 0.23), (0.20, 0.28, 0.08), rot=(0, 0, ang), mat=m['orange'], bevel=0.01)

        # Interleaved solar wing collectors between spokes
        ang2 = math.radians(i * 60 + 30)
        dx, dy = math.cos(ang2), math.sin(ang2)
        add_solar_wing_assembly(col, f"ZenithSolar_{i}", (dx * 1.44, dy * 1.44, 0.08), 0.62, 0.36, ang2, m, 1)


def build_enemy_cargo_freighter(col, m):
    """Unmanned Armored Orbital Cargo Freighter — High-value mid-wave loot convoy target."""
    # Elongated machined titanium spine truss (oriented horizontally along X for sweeping flights, or facing +Y)
    add_box(col, "SpineBeam", (0, 0, -0.02), (0.34, 2.05, 0.20), mat=m['carbon'], bevel=0.018)
    add_box(col, "ForwardNose", (0, 0.92, 0.08), (0.64, 0.44, 0.26), mat=m['ceramic'], bevel=0.024)
    add_cyl(col, "NavLens", (0, 0.96, 0.22), radius=0.14, depth=0.06, verts=16, mat=m['sapphire'], bevel=0.01)
    add_box(col, "NoseStripe", (0, 0.74, 0.22), (0.58, 0.07, 0.025), mat=m['orange'], bevel=0.005)

    # 4 Crinkled Gold-Foil & Orange Titanium Cargo Containers clamped to both sides!
    for s in (-1, 1):
        for cy in (-0.34, 0.28):
            add_box(col, f"PodFrame_{s}_{cy}", (s * 0.46, cy, 0.04), (0.46, 0.50, 0.26), mat=m['dark_titanium'], bevel=0.018)
            add_box(col, f"PodGold_{s}_{cy}", (s * 0.46, cy, 0.14), (0.36, 0.38, 0.14), mat=m['gold_foil'], bevel=0.016)
            add_box(col, f"PodClamp_{s}_{cy}", (s * 0.46, cy, 0.215), (0.42, 0.08, 0.03), mat=m['orange'], bevel=0.005)
            add_cyl(col, f"PodBeacon_{s}_{cy}", (s * 0.46, cy + 0.12, 0.22), radius=0.045, depth=0.03, verts=12, mat=m['glow_gold'], bevel=0.0)

    # Aft engine drive block
    add_box(col, "AftBlock", (0, -0.84, 0.06), (0.62, 0.34, 0.24), mat=m['titanium'], bevel=0.02)
    add_thruster_assembly(col, "CargoEngL", (-0.18, -1.04, 0.04), 0.78, m)
    add_thruster_assembly(col, "CargoEngR", (0.18, -1.04, 0.04), 0.78, m)


def main():
    scene = clear_scene(raytrace=True, samples=32)
    setup_orbital_studio_hdri(scene, dark_mode=False)
    setup_ortho_camera(scene, ortho_scale=3.0, z_height=10.0)
    mats = create_material_library()

    asset_col = bpy.data.collections.new("AssetTemp")
    scene.collection.children.link(asset_col)

    jobs = [
        ("boss_aegis_carrier", build_boss_aegis_carrier, 512, 4.35, True),
        ("boss_zenith_ring", build_boss_zenith_ring, 512, 4.65, True),
        ("enemy_cargo_freighter", build_enemy_cargo_freighter, 256, 2.75, True),
    ]

    for idx, (name, builder, res, ortho_scale, bake_maps) in enumerate(jobs, 1):
        clear_collection(asset_col)
        builder(asset_col, mats)
        render_pbr_sprite(scene, asset_col, name, OUT_DIR, res=res, ortho_scale=ortho_scale, bake_maps=bake_maps)
        print(f"[V4 MASSIVE SPRITE {idx}/{len(jobs)}] {name} ({res}px + normal + orm) OK")


if __name__ == "__main__":
    main()
