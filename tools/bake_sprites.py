"""
Orbital Foundry: Starship Circuit — Blender 5.3 3D PBR Sprite Bake Pipeline
Models and bakes (Albedo + Normal Map + AO/Roughness/Metallic ORM Mask):
  - 6 Modular Spacecraft Frames (Delta Interceptor, Twin-Reactor Frigate, Ring-Bus Carrier,
    Heavy Rail-Barge, Solar-Sail Skimmer, Micro-Drone Hive)
  - 5 Swappable External Weapon Pods (Railgun, Solar Mirror, Flak Cannon, Plasma Torch, Escort Sat)
  - 4 Automated Rogue Enemy Archetypes (Probe Scout, Drone Interceptor, Shield Relay, Mortar Barge)
  - 3 Metallic Iron-Nickel Asteroids + Tumbling Debris Solar Panel
  - 2 Colossal Station-Core Bosses (Foundry Core & Helios Solar Array)
  - 2 Orbital Pickups (Titanium Scrap Ingot & Solar Cell Module)
"""

import os
import sys
import math
import random
import bpy
import bmesh
from mathutils import Vector, Euler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blender_lib import (
    clear_scene,
    setup_orbital_lighting,
    setup_ortho_camera,
    create_material_library,
    add_box,
    add_cyl,
    add_sphere,
    add_ring,
    add_prism,
    add_hex_bolt,
    render_pbr_sprite,
    clear_collection,
    assign_mat,
)

OUT_DIR = r"c:\Orbital Foundry\public\assets\sprites"


# ==============================================================================
# 6 PLAYABLE SPACECRAFT FRAMES (Nose pointing +Y, shared origin coordinate rig)
# ==============================================================================

def build_ship_delta_interceptor(col, m):
    # Sleek NASA-punk ceramic delta fuselage
    add_prism(col, "HullMain", [
        (0.0, 1.25), (0.36, 0.55), (1.12, -0.58), (0.98, -0.82),
        (0.38, -0.68), (0.28, -0.96), (-0.28, -0.96), (-0.38, -0.68),
        (-0.98, -0.82), (-1.12, -0.58), (-0.36, 0.55)
    ], thickness=0.22, z_center=0.0, mat=m['ceramic'], bevel=0.03)
    # Upper dorsal spine + safety-orange wing accents
    add_prism(col, "DorsalSpine", [
        (0.0, 1.05), (0.24, 0.35), (0.32, -0.78), (-0.32, -0.78), (-0.24, 0.35)
    ], thickness=0.16, z_center=0.16, mat=m['ceramic_warm'], bevel=0.025)
    # Crinkled Gold MLI thermal foil reactor bay
    add_box(col, "GoldBay", (0, -0.22, 0.24), (0.44, 0.62, 0.14), mat=m['gold_foil'], bevel=0.02)
    # Sapphire glass forward telemetry canopy (unmanned optical sensor dome)
    add_sphere(col, "SapphireDome", (0, 0.45, 0.22), radius=0.20, scale=(0.85, 1.45, 0.55), mat=m['sapphire'])
    # Safety-orange aerospace wing trim stripes
    for s in (-1, 1):
        add_box(col, f"OrangeTrim_{s}", (s * 0.66, -0.32, 0.12), (0.42, 0.12, 0.04), rot=(0, 0, s * -0.45), mat=m['orange'], bevel=0.008)
        # Cobalt solar fins along wing trailing edge
        add_box(col, f"SolarFin_{s}", (s * 0.72, -0.62, 0.08), (0.46, 0.26, 0.04), mat=m['solar'], bevel=0.008)
        # Weapon hardpoint mounts (brushed titanium)
        add_cyl(col, f"Hardpoint_{s}", (s * 0.56, 0.02, 0.14), radius=0.11, depth=0.08, verts=8, mat=m['titanium'], bevel=0.01)
        # Dual titanium RCS/main thruster bells
        add_cyl(col, f"Thruster_{s}", (s * 0.22, -1.04, 0.0), radius=0.14, r2=0.10, depth=0.24, rot=(math.radians(90), 0, 0), mat=m['titanium'], bevel=0.01)
        add_cyl(col, f"Glow_{s}", (s * 0.22, -1.13, 0.0), radius=0.09, depth=0.06, rot=(math.radians(90), 0, 0), mat=m['glow_cyan'], bevel=0.0)
    # Central reactor core aperture
    add_cyl(col, "ReactorRing", (0, -0.22, 0.31), radius=0.14, depth=0.05, verts=16, mat=m['titanium'], bevel=0.008)
    add_cyl(col, "ReactorCore", (0, -0.22, 0.32), radius=0.09, depth=0.05, verts=16, mat=m['glow_gold'], bevel=0.0)


def build_ship_twin_reactor(col, m):
    # Twin-boom heavy orbital frigate
    add_box(col, "CenterBridge", (0, 0.05, 0.0), (0.95, 0.52, 0.20), mat=m['titanium'], bevel=0.025)
    add_box(col, "CenterPlate", (0, 0.18, 0.12), (0.58, 0.78, 0.14), mat=m['ceramic'], bevel=0.025)
    add_sphere(col, "Optics", (0, 0.42, 0.20), radius=0.16, scale=(1.1, 1.1, 0.5), mat=m['sapphire'])
    for s in (-1, 1):
        # Twin catamaran ceramic booms
        add_prism(col, f"Boom_{s}", [
            (s * 0.55, 1.12), (s * 0.76, 0.85), (s * 0.82, -0.92), (s * 0.48, -0.92), (s * 0.42, 0.75)
        ], thickness=0.26, z_center=0.0, mat=m['ceramic'], bevel=0.028)
        # Gold MLI twin reactor nacelles
        add_cyl(col, f"ReactorPod_{s}", (s * 0.64, -0.18, 0.16), radius=0.22, depth=0.16, verts=16, mat=m['gold_foil'], bevel=0.015)
        add_cyl(col, f"ReactorGlow_{s}", (s * 0.64, -0.18, 0.24), radius=0.11, depth=0.04, verts=16, mat=m['glow_gold'], bevel=0.0)
        # Outer cobalt solar wings
        add_box(col, f"SolarWing_{s}", (s * 1.08, -0.15, 0.02), (0.48, 0.92, 0.05), mat=m['solar'], bevel=0.008)
        add_box(col, f"OrangeStripe_{s}", (s * 0.64, 0.58, 0.14), (0.26, 0.18, 0.04), mat=m['orange'], bevel=0.008)
        # Thrusters
        add_cyl(col, f"Thruster_{s}", (s * 0.64, -1.04, 0.0), radius=0.16, r2=0.11, depth=0.24, rot=(math.radians(90), 0, 0), mat=m['dark_titanium'], bevel=0.01)
        add_cyl(col, f"Glow_{s}", (s * 0.64, -1.14, 0.0), radius=0.10, depth=0.05, rot=(math.radians(90), 0, 0), mat=m['glow_cyan'], bevel=0.0)


def build_ship_ring_carrier(col, m):
    # Circular Ring-Bus Orbital Carrier
    add_ring(col, "OuterCeramicRing", (0, 0, 0.0), major_r=0.92, minor_r=0.16, segs=40, mat=m['ceramic'])
    add_ring(col, "InnerGoldBus", (0, 0, 0.08), major_r=0.66, minor_r=0.07, segs=36, mat=m['gold_foil'])
    add_cyl(col, "CoreHub", (0, 0, 0.04), radius=0.38, depth=0.26, verts=12, mat=m['ceramic_warm'], bevel=0.025)
    add_cyl(col, "CoreOptic", (0, 0, 0.18), radius=0.22, depth=0.08, verts=16, mat=m['sapphire'], bevel=0.01)
    add_cyl(col, "CoreGlow", (0, 0, 0.22), radius=0.12, depth=0.04, verts=16, mat=m['glow_gold'], bevel=0.0)
    # 4 radial titanium spokes + forward sensor nose
    for ang in (0, 90, 180, 270):
        r = math.radians(ang)
        add_box(col, f"Spoke_{ang}", (math.cos(r) * 0.58, math.sin(r) * 0.58, 0.04), (0.62, 0.16, 0.14), rot=(0, 0, r), mat=m['titanium'], bevel=0.015)
    # Forward nose prow & orange beacons
    add_prism(col, "Prow", [(0, 1.28), (0.34, 0.86), (-0.34, 0.86)], thickness=0.20, z_center=0.06, mat=m['orange'], bevel=0.02)
    for s in (-1, 1):
        add_box(col, f"SolarArc_{s}", (s * 0.94, 0.0, 0.14), (0.20, 0.72, 0.05), mat=m['solar'], bevel=0.008)
        add_cyl(col, f"Thruster_{s}", (s * 0.42, -1.04, 0.0), radius=0.14, r2=0.10, depth=0.22, rot=(math.radians(90), 0, 0), mat=m['titanium'], bevel=0.01)
        add_cyl(col, f"Glow_{s}", (s * 0.42, -1.14, 0.0), radius=0.09, depth=0.05, rot=(math.radians(90), 0, 0), mat=m['glow_cyan'], bevel=0.0)


def build_ship_rail_barge(col, m):
    # Heavy Industrial Rail-Barge with giant twin forward electromagnetic acceleration rails
    add_box(col, "RearBody", (0, -0.42, 0.0), (1.36, 0.96, 0.30), mat=m['ceramic'], bevel=0.035)
    add_box(col, "GoldVault", (0, -0.42, 0.18), (0.76, 0.62, 0.16), mat=m['gold_foil'], bevel=0.02)
    add_box(col, "OrangeBump", (0, -0.82, 0.16), (1.18, 0.16, 0.10), mat=m['orange'], bevel=0.012)
    for s in (-1, 1):
        # Massive parallel rail accelerator prongs
        add_box(col, f"RailProng_{s}", (s * 0.36, 0.46, 0.04), (0.24, 1.56, 0.24), mat=m['titanium'], bevel=0.02)
        add_box(col, f"CeramicCover_{s}", (s * 0.42, 0.35, 0.15), (0.14, 1.12, 0.08), mat=m['ceramic'], bevel=0.012)
        # Copper induction coils lining inner channel
        for y in (-0.05, 0.25, 0.55, 0.85):
            add_box(col, f"Coil_{s}_{y}", (s * 0.22, y, 0.06), (0.08, 0.14, 0.16), mat=m['copper'], bevel=0.008)
        # Side armor pods
        add_box(col, f"SidePod_{s}", (s * 0.86, -0.35, 0.02), (0.34, 0.78, 0.20), mat=m['dark_titanium'], bevel=0.02)
        add_cyl(col, f"Thruster_{s}", (s * 0.44, -1.02, 0.0), radius=0.18, r2=0.13, depth=0.24, rot=(math.radians(90), 0, 0), mat=m['dark_titanium'], bevel=0.01)
        add_cyl(col, f"Glow_{s}", (s * 0.44, -1.14, 0.0), radius=0.11, depth=0.05, rot=(math.radians(90), 0, 0), mat=m['glow_cyan'], bevel=0.0)
    # Central electromagnetic core channel glow
    add_box(col, "RailChannel", (0, 0.45, 0.02), (0.14, 1.15, 0.08), mat=m['glow_cyan'], bevel=0.0)


def build_ship_solar_skimmer(col, m):
    # Ultra-wide Cobalt-Blue Solar-Sail Skimmer with sapphire parabolic collector
    add_prism(col, "CenterNeedle", [
        (0, 1.24), (0.24, 0.42), (0.30, -0.92), (-0.30, -0.92), (-0.24, 0.42)
    ], thickness=0.22, z_center=0.02, mat=m['ceramic'], bevel=0.025)
    # Parabolic gold-sapphire solar collector dish in center
    add_cyl(col, "DishFrame", (0, 0.12, 0.14), radius=0.34, depth=0.10, verts=6, mat=m['gold_foil'], bevel=0.015)
    add_cyl(col, "DishMirror", (0, 0.12, 0.19), radius=0.24, depth=0.06, verts=6, mat=m['sapphire'], bevel=0.01)
    add_cyl(col, "DishCore", (0, 0.12, 0.23), radius=0.08, depth=0.04, verts=12, mat=m['glow_gold'], bevel=0.0)
    for s in (-1, 1):
        # Swept wide solar-sail wings
        add_prism(col, f"SolarSail_{s}", [
            (s * 0.28, 0.36), (s * 1.28, -0.18), (s * 1.16, -0.68), (s * 0.26, -0.44)
        ], thickness=0.07, z_center=0.0, mat=m['solar'], bevel=0.01)
        # Titanium structural wing spars
        add_box(col, f"Spar_{s}", (s * 0.76, -0.12, 0.06), (1.02, 0.08, 0.07), rot=(0, 0, s * -0.40), mat=m['titanium'], bevel=0.01)
        add_box(col, f"TipCap_{s}", (s * 1.22, -0.42, 0.02), (0.14, 0.54, 0.09), mat=m['orange'], bevel=0.01)
    add_cyl(col, "CenterThruster", (0, -1.04, 0.0), radius=0.18, r2=0.12, depth=0.26, rot=(math.radians(90), 0, 0), mat=m['titanium'], bevel=0.01)
    add_cyl(col, "CenterGlow", (0, -1.16, 0.0), radius=0.11, depth=0.06, rot=(math.radians(90), 0, 0), mat=m['glow_cyan'], bevel=0.0)


def build_ship_drone_hive(col, m):
    # Hexagonal Orbital Micro-Drone Hive Carrier with 6 launch bays
    add_cyl(col, "HexChassis", (0, 0, 0.0), radius=1.06, depth=0.26, verts=6, rot=(0, 0, math.radians(30)), mat=m['ceramic'], bevel=0.03)
    add_cyl(col, "InnerDeck", (0, 0, 0.14), radius=0.68, depth=0.12, verts=6, rot=(0, 0, math.radians(30)), mat=m['gold_foil'], bevel=0.02)
    add_cyl(col, "CommandHub", (0, 0, 0.22), radius=0.34, depth=0.12, verts=6, mat=m['titanium'], bevel=0.015)
    add_cyl(col, "HiveCore", (0, 0, 0.29), radius=0.16, depth=0.04, verts=16, mat=m['glow_cyan'], bevel=0.0)
    # 6 radially mounted launch-bay ports
    for i in range(6):
        ang = math.radians(i * 60 + 30)
        bx, by = math.cos(ang) * 0.78, math.sin(ang) * 0.78
        add_box(col, f"Bay_{i}", (bx, by, 0.12), (0.34, 0.22, 0.12), rot=(0, 0, ang), mat=m['dark_titanium'], bevel=0.012)
        add_box(col, f"BayLip_{i}", (bx * 1.08, by * 1.08, 0.16), (0.10, 0.18, 0.06), rot=(0, 0, ang), mat=m['orange'], bevel=0.008)
    # Forward nose directional marker
    add_prism(col, "NoseMarker", [(0, 1.24), (0.28, 0.92), (-0.28, 0.92)], thickness=0.16, z_center=0.08, mat=m['sapphire'], bevel=0.015)
    for s in (-1, 1):
        add_cyl(col, f"Thruster_{s}", (s * 0.36, -1.04, 0.0), radius=0.14, r2=0.10, depth=0.22, rot=(math.radians(90), 0, 0), mat=m['titanium'], bevel=0.01)
        add_cyl(col, f"Glow_{s}", (s * 0.36, -1.14, 0.0), radius=0.09, depth=0.05, rot=(math.radians(90), 0, 0), mat=m['glow_cyan'], bevel=0.0)


# ==============================================================================
# 5 SWAPPABLE EXTERNAL WEAPON PODS
# ==============================================================================

def build_pod_railgun(col, m):
    add_box(col, "Base", (0, -0.25, 0), (0.56, 0.68, 0.24), mat=m['ceramic'], bevel=0.025)
    add_box(col, "OrangeCap", (0, -0.45, 0.12), (0.48, 0.18, 0.06), mat=m['orange'], bevel=0.01)
    for s in (-1, 1):
        add_box(col, f"Rail_{s}", (s * 0.14, 0.42, 0.02), (0.11, 1.25, 0.16), mat=m['titanium'], bevel=0.012)
        for y in (0.05, 0.35, 0.65):
            add_box(col, f"Coil_{s}_{y}", (s * 0.20, y, 0.04), (0.08, 0.12, 0.14), mat=m['copper'], bevel=0.006)
    add_box(col, "ArcGap", (0, 0.48, 0.04), (0.08, 1.02, 0.06), mat=m['glow_cyan'], bevel=0.0)


def build_pod_solar_mirror(col, m):
    add_cyl(col, "Pedestal", (0, -0.15, -0.05), radius=0.45, depth=0.20, verts=8, mat=m['titanium'], bevel=0.02)
    add_cyl(col, "HexMirrorRim", (0, 0.12, 0.08), radius=0.68, depth=0.14, verts=6, mat=m['gold_foil'], bevel=0.02)
    add_cyl(col, "HexLens", (0, 0.12, 0.14), radius=0.52, depth=0.08, verts=6, mat=m['sapphire'], bevel=0.01)
    add_cyl(col, "FocalEmitter", (0, 0.12, 0.20), radius=0.18, depth=0.08, verts=16, mat=m['glow_gold'], bevel=0.0)
    add_box(col, "EmitterArm", (0, 0.65, 0.12), (0.18, 0.56, 0.10), mat=m['ceramic'], bevel=0.01)


def build_pod_flak_cannon(col, m):
    add_cyl(col, "TurretDrum", (0, -0.15, 0), radius=0.56, depth=0.28, verts=12, mat=m['ceramic_warm'], bevel=0.025)
    add_box(col, "AmmoBox", (0, -0.35, 0.14), (0.62, 0.30, 0.14), mat=m['orange'], bevel=0.015)
    for x in (-0.22, 0.0, 0.22):
        add_cyl(col, f"Barrel_{x}", (x, 0.56, 0.04), radius=0.08, depth=0.92, verts=12, rot=(math.radians(90), 0, 0), mat=m['dark_titanium'], bevel=0.008)
        add_cyl(col, f"Muzzle_{x}", (x, 0.98, 0.04), radius=0.10, depth=0.12, verts=12, rot=(math.radians(90), 0, 0), mat=m['titanium'], bevel=0.008)
    add_box(col, "BarrelClamp", (0, 0.52, 0.04), (0.62, 0.16, 0.18), mat=m['ceramic'], bevel=0.015)


def build_pod_plasma_torch(col, m):
    add_cyl(col, "GoldCore", (0, -0.18, 0), radius=0.48, depth=0.28, verts=10, mat=m['gold_foil'], bevel=0.02)
    add_ring(col, "MagRing1", (0, 0.34, 0.02), major_r=0.34, minor_r=0.07, segs=24, rot=(math.radians(90), 0, 0), mat=m['copper'])
    add_ring(col, "MagRing2", (0, 0.62, 0.02), major_r=0.28, minor_r=0.06, segs=24, rot=(math.radians(90), 0, 0), mat=m['titanium'])
    add_cyl(col, "NozzleCore", (0, 0.45, 0.02), radius=0.18, r2=0.12, depth=0.72, rot=(math.radians(90), 0, 0), mat=m['glow_orange'], bevel=0.0)


def build_pod_escort_sat(col, m):
    # Autonomous triangular/hex gold-foil micro-satellite with dual cobalt solar wings
    add_cyl(col, "SatBody", (0, 0, 0), radius=0.42, depth=0.28, verts=6, mat=m['gold_foil'], bevel=0.025)
    add_cyl(col, "SatDish", (0, 0.12, 0.16), radius=0.24, depth=0.08, verts=16, mat=m['ceramic'], bevel=0.01)
    add_cyl(col, "SatCore", (0, 0.12, 0.21), radius=0.09, depth=0.04, verts=12, mat=m['glow_cyan'], bevel=0.0)
    for s in (-1, 1):
        add_box(col, f"Wing_{s}", (s * 0.82, 0, 0), (0.68, 0.34, 0.05), mat=m['solar'], bevel=0.008)
        add_box(col, f"Strut_{s}", (s * 0.45, 0, 0), (0.24, 0.08, 0.08), mat=m['titanium'], bevel=0.006)


# ==============================================================================
# 4 AUTOMATED ROGUE ENEMY ARCHETYPES (100% mechanical satellites/probes, nose -Y)
# ==============================================================================

def build_enemy_probe_scout(col, m):
    # Octahedral rogue recon probe with gold dish & crimson armor plates (zero organic eyes!)
    add_cyl(col, "Core", (0, 0, 0), radius=0.58, depth=0.34, verts=8, mat=m['dark_titanium'], bevel=0.03)
    add_cyl(col, "ArmorRing", (0, 0, 0.14), radius=0.44, depth=0.12, verts=8, mat=m['crimson'], bevel=0.015)
    add_cyl(col, "Aperture", (0, -0.38, 0.05), radius=0.18, depth=0.18, verts=12, rot=(math.radians(90), 0, 0), mat=m['titanium'], bevel=0.01)
    add_cyl(col, "SensorLens", (0, -0.47, 0.05), radius=0.11, depth=0.04, verts=12, rot=(math.radians(90), 0, 0), mat=m['glow_red'], bevel=0.0)
    for s in (-1, 1):
        add_box(col, f"Fin_{s}", (s * 0.72, 0.18, 0), (0.42, 0.22, 0.06), rot=(0, 0, s * 0.42), mat=m['gold_foil'], bevel=0.008)
        add_cyl(col, f"Antenna_{s}", (s * 0.26, 0.62, 0.06), radius=0.04, depth=0.52, rot=(math.radians(90), 0, s * -0.25), mat=m['titanium'], bevel=0.004)


def build_enemy_drone_interceptor(col, m):
    # Forward-swept rogue interceptor drone (nose -Y)
    add_prism(col, "Hull", [
        (0, -1.08), (0.36, -0.28), (1.05, -0.64), (0.94, 0.28),
        (0.32, 0.88), (-0.32, 0.88), (-0.94, 0.28), (-1.05, -0.64), (-0.36, -0.28)
    ], thickness=0.22, z_center=0.0, mat=m['dark_titanium'], bevel=0.025)
    add_prism(col, "CenterCap", [(0, -0.82), (0.28, 0.48), (-0.28, 0.48)], thickness=0.14, z_center=0.14, mat=m['crimson'], bevel=0.018)
    add_box(col, "GoldCore", (0, 0.14, 0.18), (0.32, 0.42, 0.10), mat=m['gold_foil'], bevel=0.012)
    add_box(col, "PulseBar", (0, -0.35, 0.22), (0.26, 0.08, 0.04), mat=m['glow_red'], bevel=0.0)
    for s in (-1, 1):
        add_box(col, f"Cannon_{s}", (s * 0.78, -0.66, 0.02), (0.10, 0.48, 0.10), mat=m['titanium'], bevel=0.008)


def build_enemy_shield_relay(col, m):
    # Rotating hexagonal orbital shield relay satellite
    add_ring(col, "ShieldRing", (0, 0, 0), major_r=0.88, minor_r=0.12, segs=6, mat=m['titanium'])
    add_cyl(col, "RelayCore", (0, 0, 0.04), radius=0.46, depth=0.28, verts=6, mat=m['dark_titanium'], bevel=0.025)
    add_cyl(col, "Emitter", (0, 0, 0.20), radius=0.24, depth=0.08, verts=16, mat=m['glow_cyan'], bevel=0.0)
    for i in range(3):
        ang = math.radians(i * 120 + 30)
        add_box(col, f"Vane_{i}", (math.cos(ang) * 0.72, math.sin(ang) * 0.72, 0.08), (0.48, 0.22, 0.08), rot=(0, 0, ang), mat=m['solar'], bevel=0.01)
        add_box(col, f"Tip_{i}", (math.cos(ang) * 0.98, math.sin(ang) * 0.98, 0.10), (0.14, 0.14, 0.10), rot=(0, 0, ang), mat=m['crimson'], bevel=0.01)


def build_enemy_mortar_barge(col, m):
    # Heavy armored kinetic-mine launcher satellite
    add_box(col, "Chassis", (0, 0, 0), (1.42, 1.24, 0.34), mat=m['dark_titanium'], bevel=0.04)
    add_box(col, "TopArmor", (0, 0.08, 0.18), (1.10, 0.88, 0.14), mat=m['titanium'], bevel=0.025)
    add_box(col, "WarningBand", (0, -0.46, 0.20), (1.18, 0.18, 0.08), mat=m['crimson'], bevel=0.01)
    # 4 mortar launch tubes
    for sx in (-0.34, 0.34):
        for sy in (-0.12, 0.34):
            add_cyl(col, f"Tube_{sx}_{sy}", (sx, sy, 0.26), radius=0.17, depth=0.16, verts=12, mat=m['carbon'], bevel=0.012)
            add_cyl(col, f"MineGlow_{sx}_{sy}", (sx, sy, 0.33), radius=0.09, depth=0.04, verts=12, mat=m['glow_orange'], bevel=0.0)


# ==============================================================================
# 3 FACETED METALLIC ASTEROIDS + ORBITAL DEBRIS SOLAR PANEL
# ==============================================================================

def build_asteroid(col, m, seed=1):
    rng = random.Random(seed * 7919)
    mesh = bpy.data.meshes.new(f"Asteroid_{seed}")
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=0.92)
    # Displace vertices along 5 random planes + noise for realistic jagged iron-nickel meteorite
    axes = [(rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.6, 0.6)) for _ in range(7)]
    for v in bm.verts:
        co = v.co.copy()
        n = co.normalized()
        disp = 1.0
        for idx, ax in enumerate(axes):
            d = n.dot(Vector(ax).normalized())
            disp += math.sin(d * (2.6 + idx * 0.5) + seed * 1.7) * 0.11
        # Slight oblate squash so it reads solidly in top-down 2.5D
        co = Vector((co.x * disp, co.y * disp * rng.uniform(0.94, 1.06), co.z * disp * 0.65))
        v.co = co
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(f"Asteroid_{seed}", mesh)
    col.objects.link(obj)
    assign_mat(obj, m['asteroid'])
    # Metallic nickel-gold mineral glint veins embedded
    for i in range(3):
        ang = rng.uniform(0, math.tau)
        r = rng.uniform(0.25, 0.55)
        add_box(col, f"OreVein_{i}", (math.cos(ang) * r, math.sin(ang) * r, 0.38),
                (rng.uniform(0.18, 0.34), rng.uniform(0.08, 0.14), 0.18),
                rot=(rng.uniform(-0.4, 0.4), rng.uniform(-0.4, 0.4), ang), mat=m['gold_pin'], bevel=0.01)


def build_debris_panel(col, m):
    add_box(col, "Frame", (0, 0, 0), (1.42, 0.68, 0.08), rot=(0.12, -0.18, 0.25), mat=m['titanium'], bevel=0.012)
    add_box(col, "Cells", (0, 0, 0.04), (1.30, 0.56, 0.05), rot=(0.12, -0.18, 0.25), mat=m['solar'], bevel=0.008)
    add_box(col, "TornFoil", (-0.52, -0.16, 0.09), (0.38, 0.24, 0.06), rot=(0.2, 0.1, -0.3), mat=m['gold_foil'], bevel=0.01)


# ==============================================================================
# 2 COLOSSAL STATION-CORE BOSSES
# ==============================================================================

def build_boss_foundry_core(col, m):
    # Massive multi-ring NASA-Punk Orbital Foundry Core Station
    add_ring(col, "OuterTrussRing", (0, 0, 0), major_r=1.52, minor_r=0.14, segs=48, mat=m['titanium'])
    add_ring(col, "ArmorRing", (0, 0, 0.10), major_r=1.18, minor_r=0.16, segs=24, mat=m['ceramic'])
    add_cyl(col, "CentralVault", (0, 0, 0.05), radius=0.72, depth=0.46, verts=12, mat=m['gold_foil'], bevel=0.03)
    add_cyl(col, "CoreFrame", (0, 0, 0.28), radius=0.48, depth=0.14, verts=12, mat=m['dark_titanium'], bevel=0.02)
    add_cyl(col, "CoreHeart", (0, 0, 0.34), radius=0.30, depth=0.08, verts=24, mat=m['glow_orange'], bevel=0.0)
    # 4 Detachable Heavy Defense Pylons at N/E/S/W + 4 thermal radiator arrays at 45 deg
    for i in range(4):
        ang = math.radians(i * 90)
        cx, cy = math.cos(ang), math.sin(ang)
        add_box(col, f"Bridge_{i}", (cx * 1.12, cy * 1.12, 0.04), (0.95, 0.30, 0.22), rot=(0, 0, ang), mat=m['dark_titanium'], bevel=0.02)
        add_cyl(col, f"Pylon_{i}", (cx * 1.56, cy * 1.56, 0.12), radius=0.34, depth=0.30, verts=8, mat=m['ceramic'], bevel=0.025)
        add_cyl(col, f"PylonCap_{i}", (cx * 1.56, cy * 1.56, 0.28), radius=0.20, depth=0.08, verts=8, mat=m['crimson'], bevel=0.01)
        add_cyl(col, f"PylonGlow_{i}", (cx * 1.56, cy * 1.56, 0.32), radius=0.10, depth=0.04, verts=12, mat=m['glow_red'], bevel=0.0)
        # Diagonal solar/thermal radiator fins
        ang2 = math.radians(i * 90 + 45)
        dx, dy = math.cos(ang2), math.sin(ang2)
        add_box(col, f"Radiator_{i}", (dx * 1.28, dy * 1.28, 0.08), (0.68, 0.42, 0.07), rot=(0, 0, ang2), mat=m['solar'], bevel=0.01)
        add_box(col, f"OrangeClamp_{i}", (dx * 0.92, dy * 0.92, 0.16), (0.24, 0.26, 0.10), rot=(0, 0, ang2), mat=m['orange'], bevel=0.01)


def build_boss_helios_array(col, m):
    # Colossal Solar-Collector Megastructure Boss with 6 golden mirror petals
    add_cyl(col, "CentralHex", (0, 0, 0.04), radius=0.78, depth=0.42, verts=6, mat=m['ceramic'], bevel=0.03)
    add_ring(col, "CapacitorRing", (0, 0, 0.16), major_r=1.08, minor_r=0.11, segs=36, mat=m['copper'])
    add_cyl(col, "SolarFocal", (0, 0, 0.26), radius=0.44, depth=0.14, verts=16, mat=m['sapphire'], bevel=0.015)
    add_cyl(col, "SolarCore", (0, 0, 0.34), radius=0.24, depth=0.06, verts=16, mat=m['glow_gold'], bevel=0.0)
    for i in range(6):
        ang = math.radians(i * 60)
        cx, cy = math.cos(ang), math.sin(ang)
        add_box(col, f"Arm_{i}", (cx * 1.02, cy * 1.02, 0.04), (0.76, 0.20, 0.16), rot=(0, 0, ang), mat=m['titanium'], bevel=0.015)
        add_cyl(col, f"MirrorPetal_{i}", (cx * 1.48, cy * 1.48, 0.10), radius=0.46, depth=0.12, verts=6, rot=(0, 0, ang), mat=m['gold_foil'], bevel=0.02)
        add_cyl(col, f"MirrorGlass_{i}", (cx * 1.48, cy * 1.48, 0.17), radius=0.32, depth=0.05, verts=6, rot=(0, 0, ang), mat=m['solar'], bevel=0.008)
        add_box(col, f"SafetyTip_{i}", (cx * 1.82, cy * 1.82, 0.12), (0.14, 0.24, 0.10), rot=(0, 0, ang), mat=m['orange'], bevel=0.01)


# ==============================================================================
# PICKUPS (Titanium Scrap Ingot & Solar Cell Module)
# ==============================================================================

def build_pickup_titanium(col, m):
    add_prism(col, "Ingot", [
        (-0.55, -0.32), (0.55, -0.32), (0.72, 0.0), (0.55, 0.32), (-0.55, 0.32), (-0.72, 0.0)
    ], thickness=0.28, z_center=0.0, mat=m['titanium'], bevel=0.035)
    add_box(col, "GoldBand", (0, 0, 0.12), (0.28, 0.56, 0.10), mat=m['gold_pin'], bevel=0.015)
    add_box(col, "OrangePip", (0.36, 0, 0.15), (0.14, 0.26, 0.06), mat=m['orange'], bevel=0.008)


def build_pickup_solar_cell(col, m):
    add_cyl(col, "Frame", (0, 0, 0), radius=0.66, depth=0.22, verts=6, mat=m['ceramic'], bevel=0.025)
    add_cyl(col, "SolarHex", (0, 0, 0.09), radius=0.52, depth=0.10, verts=6, mat=m['solar'], bevel=0.012)
    add_cyl(col, "CoreGlow", (0, 0, 0.15), radius=0.18, depth=0.05, verts=12, mat=m['glow_cyan'], bevel=0.0)


def main():
    scene = clear_scene()
    setup_orbital_lighting(scene, dark_mode=False)
    setup_ortho_camera(scene, ortho_scale=3.0, z_height=10.0)
    mats = create_material_library()

    asset_col = bpy.data.collections.new("AssetTemp")
    scene.collection.children.link(asset_col)

    jobs = [
        # 6 Spacecraft frames (384x384, full 3-pass PBR)
        ("ship_delta_interceptor", build_ship_delta_interceptor, 384, 2.85, True),
        ("ship_twin_reactor", build_ship_twin_reactor, 384, 2.95, True),
        ("ship_ring_carrier", build_ship_ring_carrier, 384, 2.90, True),
        ("ship_rail_barge", build_ship_rail_barge, 384, 2.95, True),
        ("ship_solar_skimmer", build_ship_solar_skimmer, 384, 3.05, True),
        ("ship_drone_hive", build_ship_drone_hive, 384, 2.90, True),
        # 5 Swappable External Weapon Pods (192x192, full 3-pass PBR)
        ("pod_railgun", build_pod_railgun, 192, 2.45, True),
        ("pod_solar_mirror", build_pod_solar_mirror, 192, 2.30, True),
        ("pod_flak_cannon", build_pod_flak_cannon, 192, 2.45, True),
        ("pod_plasma_torch", build_pod_plasma_torch, 192, 2.30, True),
        ("pod_escort_sat", build_pod_escort_sat, 192, 2.60, True),
        # 4 Enemy Archetypes (256x256, full 3-pass PBR)
        ("enemy_probe_scout", build_enemy_probe_scout, 256, 2.50, True),
        ("enemy_drone_interceptor", build_enemy_drone_interceptor, 256, 2.65, True),
        ("enemy_shield_relay", build_enemy_shield_relay, 256, 2.65, True),
        ("enemy_mortar_barge", build_enemy_mortar_barge, 256, 2.55, True),
        # 3 Asteroids + Debris (256x256, full 3-pass PBR)
        ("asteroid_1", lambda c, m: build_asteroid(c, m, 1), 256, 2.45, True),
        ("asteroid_2", lambda c, m: build_asteroid(c, m, 2), 256, 2.45, True),
        ("asteroid_3", lambda c, m: build_asteroid(c, m, 3), 256, 2.45, True),
        ("debris_panel", build_debris_panel, 256, 2.35, True),
        # 2 Colossal Station-Core Bosses (512x512, full 3-pass PBR)
        ("boss_foundry_core", build_boss_foundry_core, 512, 4.35, True),
        ("boss_helios_array", build_boss_helios_array, 512, 4.45, True),
        # 2 Pickups (128x128, full 3-pass PBR)
        ("pickup_titanium", build_pickup_titanium, 128, 2.05, True),
        ("pickup_solar_cell", build_pickup_solar_cell, 128, 2.05, True),
    ]

    for idx, (name, builder, res, ortho_scale, bake_maps) in enumerate(jobs, 1):
        clear_collection(asset_col)
        builder(asset_col, mats)
        render_pbr_sprite(scene, asset_col, name, OUT_DIR, res=res, ortho_scale=ortho_scale, bake_maps=bake_maps)
        print(f"[SPRITE BAKE {idx}/{len(jobs)}] {name} ({res}px + normal + orm) OK")


if __name__ == "__main__":
    main()
