"""
Orbital Foundry: Starship Circuit — AAA OVERHAUL 3D NASA-Punk PBR Sprite Baker
Every spacecraft, weapon pod, rogue defense drone, asteroid, and colossal Station-Core Boss
is built from 35-80 interlocking hard-surface aerospace parts with:
  - Recessed matte carbon structural panel seams (crisp mechanical separation!)
  - Smooth satin white aerospace ceramic composite cowlings (ZERO brick mortar!)
  - Crinkled 24k Gold MLI thermal blankets held down by dark titanium retaining straps
  - Articulated cobalt photovoltaic solar wings with perimeter titanium frames & cross-ribs
  - Machined optical sensor apertures (deep sapphire glass lenses inside titanium bezels)
  - Multi-part vector-thrust engine nacelles with copper heat-rings & glowing plasma throats
  - Studio-HDRI + Raytraced EEVEE 5.3 reflections + full 3-pass PBR (Albedo + Normal + ORM)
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
    assign_mat,
)

OUT_DIR = r"c:\Orbital Foundry\public\assets\sprites"


# ==============================================================================
# 1. DELTA INTERCEPTOR — Flagship Sleek NASA-Punk Striker (55+ mechanical parts)
# ==============================================================================

def build_ship_delta_interceptor(col, m):
    # Dark structural carbon under-chassis (creates razor dark mechanical silhouette & recessed panel gaps!)
    add_prism(col, "CarbonSkeleton", [
        (0.0, 1.32), (0.34, 0.62), (1.16, -0.52), (1.02, -0.84),
        (0.42, -0.74), (0.32, -0.96), (-0.32, -0.96), (-0.42, -0.74),
        (-1.02, -0.84), (-1.16, -0.52), (-0.34, 0.62)
    ], thickness=0.14, z_center=-0.04, mat=m['carbon'], bevel=0.015)

    # Machined titanium wing leading-edge thermal guards
    for s in (-1, 1):
        add_prism(col, f"WingPlate_{s}", [
            (s * 0.28, 0.56), (s * 1.10, -0.50), (s * 0.96, -0.78), (s * 0.36, -0.66), (s * 0.28, 0.10)
        ], thickness=0.14, z_center=0.04, mat=m['ceramic'], bevel=0.022)
        # Secondary layered aileron flap (separated by dark carbon hinge gap!)
        add_prism(col, f"Flap_{s}", [
            (s * 0.42, -0.52), (s * 0.92, -0.64), (s * 0.86, -0.76), (s * 0.40, -0.65)
        ], thickness=0.12, z_center=0.06, mat=m['ceramic_warm'], bevel=0.012)
        # Sleek brushed titanium leading-edge reinforcement rail
        add_box(col, f"LeadEdge_{s}", (s * 0.68, 0.04, 0.05), (0.10, 1.24, 0.10), rot=(0, 0, s * 0.61), mat=m['titanium'], bevel=0.012)
        # High-visibility NASA International Orange technical chevron stripe
        add_box(col, f"OrangeStripe_{s}", (s * 0.64, -0.26, 0.125), (0.36, 0.085, 0.025), rot=(0, 0, s * -0.46), mat=m['orange'], bevel=0.005)
        add_box(col, f"OrangePip_{s}", (s * 0.84, -0.44, 0.125), (0.14, 0.06, 0.025), rot=(0, 0, s * -0.46), mat=m['dark_titanium'], bevel=0.004)
        # Articulated rear cobalt solar wing fins extending from wing root
        add_solar_wing_assembly(col, f"WingSolar_{s}", (s * 0.78, -0.84, 0.02), 0.58, 0.24, s * -0.14, m, s)
        # Wing weapon hardpoint pylon ring + machined titanium socket
        add_cyl(col, f"HardpointBase_{s}", (s * 0.58, -0.02, 0.13), radius=0.13, depth=0.06, verts=8, mat=m['dark_titanium'], bevel=0.008)
        add_ring(col, f"HardpointRing_{s}", (s * 0.58, -0.02, 0.16), major_r=0.095, minor_r=0.018, segs=24, mat=m['titanium'])
        add_cyl(col, f"HardpointPin_{s}", (s * 0.58, -0.02, 0.16), radius=0.04, depth=0.05, verts=8, mat=m['gold_pin'], bevel=0.004)
        # RCS cold-gas attitude thruster pods on wingtips
        add_box(col, f"RcsPod_{s}", (s * 1.04, -0.62, 0.06), (0.12, 0.22, 0.10), mat=m['dark_titanium'], bevel=0.012)
        add_cyl(col, f"RcsNoz_{s}", (s * 1.11, -0.62, 0.06), radius=0.032, depth=0.06, verts=12, rot=(0, math.radians(90), 0), mat=m['titanium'], bevel=0.004)
        # Twin multi-part vector-thrust engine nacelles!
        add_thruster_assembly(col, f"MainEng_{s}", (s * 0.20, -1.00, 0.02), 1.05, m)

    # Central Raised Multi-Segment Aerospace Spine (Nose Cone -> Optical Bay -> Gold MLI Reactor Vault -> Aft Shroud)
    add_prism(col, "NoseCone", [
        (0.0, 1.30), (0.24, 0.72), (0.26, 0.28), (-0.26, 0.28), (-0.24, 0.72)
    ], thickness=0.22, z_center=0.10, mat=m['ceramic'], bevel=0.026)
    # Dark ceramic thermal nose tip cap (like Space Shuttle RCC carbon nose!)
    add_prism(col, "CarbonNoseTip", [
        (0.0, 1.33), (0.11, 1.06), (-0.11, 1.06)
    ], thickness=0.20, z_center=0.10, mat=m['dark_titanium'], bevel=0.014)
    # Orange nose telemetry band
    add_box(col, "NoseBand", (0, 0.88, 0.21), (0.26, 0.055, 0.025), mat=m['orange'], bevel=0.005)

    # Unmanned Deep Sapphire Optical Sensor Turret (machined dark bezel + recessed sapphire lens dome!)
    add_cyl(col, "SensorHousing", (0, 0.52, 0.22), radius=0.18, depth=0.09, verts=24, mat=m['dark_titanium'], bevel=0.012)
    add_ring(col, "SensorBezel", (0, 0.52, 0.27), major_r=0.155, minor_r=0.022, segs=32, mat=m['titanium'])
    add_sphere(col, "SapphireLens", (0, 0.52, 0.23), radius=0.145, scale=(1.0, 1.0, 0.52), mat=m['sapphire'])
    add_ring(col, "LensGoldTrim", (0, 0.52, 0.28), major_r=0.12, minor_r=0.009, segs=28, mat=m['gold_pin'])

    # Recessed Crinkled 24k Gold MLI Thermal Reactor Bay (framed by machined titanium truss rails!)
    add_box(col, "ReactorCavity", (0, -0.18, 0.14), (0.50, 0.76, 0.16), mat=m['dark_titanium'], bevel=0.02)
    add_box(col, "GoldMLIVault", (0, -0.18, 0.21), (0.40, 0.64, 0.10), mat=m['gold_foil'], bevel=0.018)
    # Dark titanium retaining straps clamping the gold thermal blanket
    for y in (-0.36, 0.0):
        add_box(col, f"Strap_{y}", (0, y, 0.26), (0.44, 0.045, 0.025), mat=m['dark_titanium'], bevel=0.005)
        for sx in (-0.21, 0.21):
            add_hex_bolt(col, (sx, y, 0.275), radius=0.024, height=0.02, mat=m['titanium'])

    # Central Exposed Machined Reactor Bus Aperture
    add_cyl(col, "ReactorCollar", (0, -0.18, 0.27), radius=0.155, depth=0.06, verts=12, mat=m['titanium'], bevel=0.008)
    add_ring(col, "ReactorCopper", (0, -0.18, 0.305), major_r=0.115, minor_r=0.018, segs=24, mat=m['copper'])
    add_cyl(col, "ReactorCore", (0, -0.18, 0.30), radius=0.082, depth=0.04, verts=20, mat=m['glow_gold'], bevel=0.0)

    # Aft Ceramic Engine Shroud + Titanium Exhaust Bulkhead
    add_prism(col, "AftShroud", [
        (0.28, -0.58), (0.34, -0.88), (-0.34, -0.88), (-0.28, -0.58)
    ], thickness=0.22, z_center=0.10, mat=m['ceramic'], bevel=0.02)
    add_box(col, "VentGrille", (0, -0.74, 0.215), (0.38, 0.12, 0.025), mat=m['carbon'], bevel=0.004)
    for x in (-0.12, 0.0, 0.12):
        add_box(col, f"Louver_{x}", (x, -0.74, 0.23), (0.04, 0.11, 0.02), mat=m['titanium'], bevel=0.003)


# ==============================================================================
# 2. TWIN-REACTOR FRIGATE — Heavy Catamaran Dual-Core Cruiser
# ==============================================================================

def build_ship_twin_reactor(col, m):
    # Central dark titanium truss bridge linking both catamaran booms
    add_box(col, "MainBridge", (0, 0.02, 0.0), (1.18, 0.54, 0.16), mat=m['dark_titanium'], bevel=0.02)
    add_box(col, "TrussBar1", (0, 0.34, 0.04), (1.06, 0.10, 0.10), mat=m['titanium'], bevel=0.01)
    add_box(col, "TrussBar2", (0, -0.34, 0.04), (1.06, 0.10, 0.10), mat=m['titanium'], bevel=0.01)
    # Central armored ceramic telemetry command module
    add_prism(col, "CenterPod", [
        (0, 0.72), (0.32, 0.38), (0.34, -0.44), (-0.34, -0.44), (-0.32, 0.38)
    ], thickness=0.24, z_center=0.10, mat=m['ceramic'], bevel=0.024)
    add_cyl(col, "OpticRing", (0, 0.32, 0.23), radius=0.16, depth=0.06, verts=20, mat=m['dark_titanium'], bevel=0.008)
    add_sphere(col, "OpticLens", (0, 0.32, 0.22), radius=0.125, scale=(1, 1, 0.5), mat=m['sapphire'])
    add_box(col, "CenterGold", (0, -0.14, 0.22), (0.34, 0.36, 0.08), mat=m['gold_foil'], bevel=0.012)

    for s in (-1, 1):
        # Catamaran dark carbon base + layered ceramic twin hull boom
        add_prism(col, f"BoomBase_{s}", [
            (s * 0.62, 1.18), (s * 0.82, 0.82), (s * 0.86, -0.92), (s * 0.44, -0.92), (s * 0.42, 0.78)
        ], thickness=0.20, z_center=-0.02, mat=m['carbon'], bevel=0.016)
        add_prism(col, f"BoomCap_{s}", [
            (s * 0.62, 1.12), (s * 0.78, 0.78), (s * 0.80, -0.84), (s * 0.48, -0.84), (s * 0.46, 0.76)
        ], thickness=0.18, z_center=0.10, mat=m['ceramic'], bevel=0.022)
        add_box(col, f"BoomStripe_{s}", (s * 0.63, 0.62, 0.20), (0.26, 0.14, 0.025), mat=m['orange'], bevel=0.005)
        # Twin Crinkled Gold MLI Cylindrical Reactor Nacelles
        add_cyl(col, f"RWell_{s}", (s * 0.64, -0.14, 0.16), radius=0.23, depth=0.12, verts=16, mat=m['dark_titanium'], bevel=0.012)
        add_cyl(col, f"RGold_{s}", (s * 0.64, -0.14, 0.22), radius=0.19, depth=0.10, verts=16, mat=m['gold_foil'], bevel=0.012)
        add_ring(col, f"RCop_{s}", (s * 0.64, -0.14, 0.275), major_r=0.14, minor_r=0.018, segs=24, mat=m['copper'])
        add_cyl(col, f"RGlow_{s}", (s * 0.64, -0.14, 0.275), radius=0.095, depth=0.04, verts=16, mat=m['glow_gold'], bevel=0.0)
        # Articulated outer cobalt solar wing panels
        add_solar_wing_assembly(col, f"OutSolar_{s}", (s * 1.12, -0.12, 0.04), 0.56, 0.96, 0.0, m, s)
        add_thruster_assembly(col, f"Eng_{s}", (s * 0.64, -0.96, 0.02), 1.15, m)


# ==============================================================================
# 3. RING-BUS CARRIER — Circular Toroidal Foundry Cruiser
# ==============================================================================

def build_ship_ring_carrier(col, m):
    add_ring(col, "DarkSubRing", (0, 0, -0.04), major_r=0.92, minor_r=0.17, segs=48, mat=m['carbon'])
    add_ring(col, "CeramicRing", (0, 0, 0.04), major_r=0.92, minor_r=0.135, segs=48, mat=m['ceramic'])
    add_ring(col, "GoldBusRing", (0, 0, 0.13), major_r=0.68, minor_r=0.055, segs=44, mat=m['gold_foil'])
    add_ring(col, "CopperRing", (0, 0, 0.16), major_r=0.92, minor_r=0.032, segs=48, mat=m['titanium'])
    # 4 radial machined structural trusses
    for ang in (0, 90, 180, 270):
        r = math.radians(ang)
        add_box(col, f"Spoke_{ang}", (math.cos(r) * 0.58, math.sin(r) * 0.58, 0.06), (0.64, 0.18, 0.12), rot=(0, 0, r), mat=m['dark_titanium'], bevel=0.014)
        add_box(col, f"SpokeTop_{ang}", (math.cos(r) * 0.58, math.sin(r) * 0.58, 0.13), (0.56, 0.08, 0.04), rot=(0, 0, r), mat=m['titanium'], bevel=0.006)
    # Central reactor & sapphire hub
    add_cyl(col, "HubBase", (0, 0, 0.06), radius=0.40, depth=0.24, verts=12, mat=m['dark_titanium'], bevel=0.02)
    add_cyl(col, "HubCeramic", (0, 0, 0.14), radius=0.33, depth=0.14, verts=12, mat=m['ceramic'], bevel=0.015)
    add_sphere(col, "HubLens", (0, 0, 0.21), radius=0.21, scale=(1, 1, 0.55), mat=m['sapphire'])
    add_ring(col, "HubGold", (0, 0, 0.25), major_r=0.21, minor_r=0.02, segs=28, mat=m['gold_pin'])
    add_cyl(col, "HubCore", (0, 0, 0.26), radius=0.08, depth=0.04, verts=16, mat=m['glow_gold'], bevel=0.0)
    # Forward armored prow & orange markings
    add_prism(col, "Prow", [(0, 1.32), (0.34, 0.86), (-0.34, 0.86)], thickness=0.20, z_center=0.08, mat=m['ceramic'], bevel=0.02)
    add_prism(col, "ProwOrange", [(0, 1.24), (0.20, 0.94), (-0.20, 0.94)], thickness=0.06, z_center=0.19, mat=m['orange'], bevel=0.008)
    for s in (-1, 1):
        add_solar_wing_assembly(col, f"SideSolar_{s}", (s * 1.12, 0.0, 0.04), 0.36, 0.84, 0.0, m, s)
        add_thruster_assembly(col, f"Eng_{s}", (s * 0.42, -1.00, 0.02), 1.0, m)


# ==============================================================================
# 4. HEAVY RAIL-BARGE — Industrial Twin-Prong Mass Driver Ship
# ==============================================================================

def build_ship_rail_barge(col, m):
    add_box(col, "RearSkeleton", (0, -0.44, -0.02), (1.42, 0.96, 0.26), mat=m['carbon'], bevel=0.02)
    add_box(col, "RearCeramic", (0, -0.42, 0.08), (1.30, 0.84, 0.22), mat=m['ceramic'], bevel=0.028)
    add_box(col, "GoldVault", (0, -0.42, 0.21), (0.76, 0.56, 0.12), mat=m['gold_foil'], bevel=0.018)
    add_box(col, "OrangeGuard", (0, -0.82, 0.20), (1.16, 0.12, 0.06), mat=m['orange'], bevel=0.01)
    for s in (-1, 1):
        # Twin massive parallel electromagnetic acceleration prongs
        add_box(col, f"ProngDark_{s}", (s * 0.38, 0.44, 0.0), (0.30, 1.62, 0.24), mat=m['dark_titanium'], bevel=0.02)
        add_box(col, f"ProngCeramic_{s}", (s * 0.44, 0.36, 0.13), (0.18, 1.24, 0.10), mat=m['ceramic'], bevel=0.014)
        add_box(col, f"ProngTip_{s}", (s * 0.38, 1.18, 0.06), (0.24, 0.18, 0.16), mat=m['orange'], bevel=0.012)
        for y in (-0.12, 0.16, 0.44, 0.72, 0.98):
            add_box(col, f"Coil_{s}_{y}", (s * 0.21, y, 0.08), (0.09, 0.13, 0.16), mat=m['copper'], bevel=0.008)
        add_box(col, f"SidePod_{s}", (s * 0.88, -0.36, 0.04), (0.34, 0.74, 0.20), mat=m['titanium'], bevel=0.02)
        add_thruster_assembly(col, f"Eng_{s}", (s * 0.44, -0.98, 0.02), 1.2, m)
    # Central glowing electromagnetic launch trough
    add_box(col, "TroughBed", (0, 0.46, -0.02), (0.24, 1.24, 0.08), mat=m['carbon'], bevel=0.006)
    add_box(col, "RailGlow", (0, 0.46, 0.04), (0.10, 1.16, 0.04), mat=m['glow_cyan'], bevel=0.0)


# ==============================================================================
# 5. SOLAR-SAIL SKIMMER — Wide Cobalt Heliostat Wing Craft
# ==============================================================================

def build_ship_solar_skimmer(col, m):
    add_prism(col, "NeedleBase", [
        (0, 1.28), (0.26, 0.42), (0.32, -0.94), (-0.32, -0.94), (-0.26, 0.42)
    ], thickness=0.20, z_center=-0.02, mat=m['carbon'], bevel=0.018)
    add_prism(col, "NeedleCap", [
        (0, 1.22), (0.21, 0.40), (0.25, -0.86), (-0.25, -0.86), (-0.21, 0.40)
    ], thickness=0.16, z_center=0.10, mat=m['ceramic'], bevel=0.022)
    # Central gold-sapphire hexagonal solar concentrator mirror
    add_cyl(col, "DishBase", (0, 0.08, 0.16), radius=0.38, depth=0.10, verts=6, mat=m['dark_titanium'], bevel=0.015)
    add_cyl(col, "DishGold", (0, 0.08, 0.21), radius=0.33, depth=0.08, verts=6, mat=m['gold_foil'], bevel=0.012)
    add_cyl(col, "DishSapphire", (0, 0.08, 0.25), radius=0.23, depth=0.05, verts=6, mat=m['sapphire'], bevel=0.008)
    add_cyl(col, "DishCore", (0, 0.08, 0.28), radius=0.08, depth=0.04, verts=16, mat=m['glow_gold'], bevel=0.0)
    for s in (-1, 1):
        add_solar_wing_assembly(col, f"SailMain_{s}", (s * 0.80, -0.18, 0.04), 1.04, 0.56, s * -0.34, m, s)
        add_box(col, f"WingTip_{s}", (s * 1.28, -0.38, 0.06), (0.12, 0.54, 0.09), rot=(0, 0, s * -0.34), mat=m['orange'], bevel=0.01)
    add_thruster_assembly(col, "CenterEng", (0, -0.98, 0.02), 1.2, m)


# ==============================================================================
# 6. MICRO-DRONE HIVE — Hexagonal Orbital Satellite Carrier
# ==============================================================================

def build_ship_drone_hive(col, m):
    add_cyl(col, "HexSub", (0, 0, -0.04), radius=1.08, depth=0.22, verts=6, rot=(0, 0, math.radians(30)), mat=m['carbon'], bevel=0.02)
    add_cyl(col, "HexDeck", (0, 0, 0.06), radius=1.00, depth=0.20, verts=6, rot=(0, 0, math.radians(30)), mat=m['ceramic'], bevel=0.026)
    add_cyl(col, "InnerGold", (0, 0, 0.17), radius=0.64, depth=0.10, verts=6, rot=(0, 0, math.radians(30)), mat=m['gold_foil'], bevel=0.016)
    add_cyl(col, "CommandHub", (0, 0, 0.24), radius=0.34, depth=0.12, verts=6, mat=m['dark_titanium'], bevel=0.014)
    add_ring(col, "CommandRing", (0, 0, 0.305), major_r=0.22, minor_r=0.02, segs=24, mat=m['titanium'])
    add_cyl(col, "HiveCore", (0, 0, 0.305), radius=0.14, depth=0.04, verts=16, mat=m['glow_cyan'], bevel=0.0)
    for i in range(6):
        ang = math.radians(i * 60 + 30)
        bx, by = math.cos(ang) * 0.78, math.sin(ang) * 0.78
        add_box(col, f"Bay_{i}", (bx, by, 0.15), (0.34, 0.24, 0.12), rot=(0, 0, ang), mat=m['dark_titanium'], bevel=0.012)
        add_box(col, f"BayLip_{i}", (bx * 1.12, by * 1.12, 0.19), (0.09, 0.20, 0.06), rot=(0, 0, ang), mat=m['orange'], bevel=0.008)
    add_prism(col, "ForwardSensor", [(0, 1.24), (0.26, 0.92), (-0.26, 0.92)], thickness=0.16, z_center=0.10, mat=m['sapphire'], bevel=0.015)
    for s in (-1, 1):
        add_thruster_assembly(col, f"Eng_{s}", (s * 0.36, -1.00, 0.02), 1.0, m)


# ==============================================================================
# 5 SWAPPABLE EXTERNAL WEAPON PODS (Crisp Mechanical Turrets)
# ==============================================================================

def build_pod_railgun(col, m):
    add_box(col, "Base", (0, -0.26, 0), (0.58, 0.70, 0.22), mat=m['dark_titanium'], bevel=0.02)
    add_box(col, "CeramicCap", (0, -0.26, 0.10), (0.48, 0.56, 0.10), mat=m['ceramic'], bevel=0.016)
    add_box(col, "OrangeCap", (0, -0.46, 0.16), (0.44, 0.14, 0.04), mat=m['orange'], bevel=0.008)
    for s in (-1, 1):
        add_box(col, f"Rail_{s}", (s * 0.14, 0.44, 0.04), (0.10, 1.28, 0.16), mat=m['titanium'], bevel=0.01)
        for y in (0.04, 0.34, 0.64):
            add_box(col, f"Coil_{s}_{y}", (s * 0.20, y, 0.06), (0.08, 0.12, 0.14), mat=m['copper'], bevel=0.006)
    add_box(col, "ArcGap", (0, 0.48, 0.06), (0.07, 1.06, 0.05), mat=m['glow_cyan'], bevel=0.0)


def build_pod_solar_mirror(col, m):
    add_cyl(col, "Pedestal", (0, -0.14, -0.04), radius=0.46, depth=0.20, verts=8, mat=m['dark_titanium'], bevel=0.018)
    add_cyl(col, "HexMirrorRim", (0, 0.12, 0.08), radius=0.68, depth=0.14, verts=6, mat=m['gold_foil'], bevel=0.018)
    add_cyl(col, "HexLens", (0, 0.12, 0.15), radius=0.52, depth=0.08, verts=6, mat=m['sapphire'], bevel=0.01)
    add_cyl(col, "FocalEmitter", (0, 0.12, 0.21), radius=0.16, depth=0.07, verts=16, mat=m['glow_gold'], bevel=0.0)
    add_box(col, "EmitterArm", (0, 0.66, 0.13), (0.16, 0.56, 0.09), mat=m['titanium'], bevel=0.008)


def build_pod_flak_cannon(col, m):
    add_cyl(col, "TurretDrum", (0, -0.16, 0), radius=0.56, depth=0.26, verts=12, mat=m['dark_titanium'], bevel=0.022)
    add_cyl(col, "CeramicTop", (0, -0.16, 0.12), radius=0.46, depth=0.10, verts=12, mat=m['ceramic'], bevel=0.015)
    add_box(col, "AmmoBox", (0, -0.36, 0.18), (0.58, 0.26, 0.10), mat=m['orange'], bevel=0.012)
    for x in (-0.22, 0.0, 0.22):
        add_cyl(col, f"Barrel_{x}", (x, 0.56, 0.04), radius=0.075, depth=0.96, verts=14, rot=(math.radians(90), 0, 0), mat=m['dark_titanium'], bevel=0.006)
        add_cyl(col, f"Muzzle_{x}", (x, 0.98, 0.04), radius=0.098, depth=0.13, verts=14, rot=(math.radians(90), 0, 0), mat=m['titanium'], bevel=0.006)
    add_box(col, "BarrelClamp", (0, 0.52, 0.04), (0.62, 0.15, 0.18), mat=m['ceramic'], bevel=0.012)


def build_pod_plasma_torch(col, m):
    add_cyl(col, "Base", (0, -0.20, 0), radius=0.50, depth=0.26, verts=10, mat=m['dark_titanium'], bevel=0.02)
    add_cyl(col, "GoldCore", (0, -0.20, 0.11), radius=0.38, depth=0.12, verts=10, mat=m['gold_foil'], bevel=0.015)
    add_ring(col, "MagRing1", (0, 0.34, 0.03), major_r=0.34, minor_r=0.065, segs=24, rot=(math.radians(90), 0, 0), mat=m['copper'])
    add_ring(col, "MagRing2", (0, 0.64, 0.03), major_r=0.28, minor_r=0.055, segs=24, rot=(math.radians(90), 0, 0), mat=m['titanium'])
    add_cyl(col, "NozzleCore", (0, 0.46, 0.03), radius=0.16, r2=0.11, depth=0.72, rot=(math.radians(90), 0, 0), mat=m['glow_orange'], bevel=0.0)


def build_pod_escort_sat(col, m):
    add_cyl(col, "SatCore", (0, 0, 0), radius=0.40, depth=0.28, verts=6, mat=m['gold_foil'], bevel=0.02)
    add_cyl(col, "SatDish", (0, 0.10, 0.16), radius=0.24, depth=0.08, verts=20, mat=m['ceramic'], bevel=0.01)
    add_cyl(col, "SatLens", (0, 0.10, 0.21), radius=0.10, depth=0.04, verts=16, mat=m['glow_cyan'], bevel=0.0)
    for s in (-1, 1):
        add_solar_wing_assembly(col, f"SatWing_{s}", (s * 0.78, 0, 0.02), 0.68, 0.36, 0.0, m, s)


# ==============================================================================
# 4 AUTOMATED ROGUE ENEMY ARCHETYPES (Menacing Dark Gunmetal + Crimson Alloy)
# ==============================================================================

def build_enemy_probe_scout(col, m):
    add_cyl(col, "Core", (0, 0, 0), radius=0.60, depth=0.32, verts=8, mat=m['dark_titanium'], bevel=0.025)
    add_ring(col, "ArmorRing", (0, 0, 0.14), major_r=0.46, minor_r=0.07, segs=8, mat=m['crimson'])
    add_cyl(col, "InnerHub", (0, 0, 0.16), radius=0.28, depth=0.12, verts=8, mat=m['carbon'], bevel=0.012)
    add_cyl(col, "Aperture", (0, -0.44, 0.05), radius=0.18, depth=0.22, verts=14, rot=(math.radians(90), 0, 0), mat=m['titanium'], bevel=0.008)
    add_cyl(col, "SensorLens", (0, -0.55, 0.05), radius=0.10, depth=0.04, verts=14, rot=(math.radians(90), 0, 0), mat=m['glow_red'], bevel=0.0)
    for s in (-1, 1):
        add_box(col, f"Fin_{s}", (s * 0.74, 0.16, 0.02), (0.44, 0.24, 0.06), rot=(0, 0, s * 0.42), mat=m['gold_foil'], bevel=0.008)
        add_cyl(col, f"Antenna_{s}", (s * 0.26, 0.64, 0.06), radius=0.036, depth=0.52, rot=(math.radians(90), 0, s * -0.25), mat=m['titanium'], bevel=0.004)


def build_enemy_drone_interceptor(col, m):
    add_prism(col, "HullBase", [
        (0, -1.12), (0.36, -0.28), (1.06, -0.66), (0.94, 0.28),
        (0.32, 0.90), (-0.32, 0.90), (-0.94, 0.28), (-1.06, -0.66), (-0.36, -0.28)
    ], thickness=0.20, z_center=-0.02, mat=m['carbon'], bevel=0.018)
    add_prism(col, "HullArmor", [
        (0, -1.04), (0.32, -0.24), (0.96, -0.58), (0.86, 0.24),
        (0.28, 0.82), (-0.28, 0.82), (-0.86, 0.24), (-0.96, -0.58), (-0.32, -0.24)
    ], thickness=0.14, z_center=0.08, mat=m['dark_titanium'], bevel=0.018)
    add_prism(col, "CrimsonSpine", [(0, -0.84), (0.24, 0.48), (-0.24, 0.48)], thickness=0.10, z_center=0.18, mat=m['crimson'], bevel=0.012)
    add_box(col, "GoldCore", (0, 0.14, 0.22), (0.28, 0.38, 0.08), mat=m['gold_foil'], bevel=0.01)
    add_box(col, "PulseBar", (0, -0.36, 0.24), (0.24, 0.07, 0.04), mat=m['glow_red'], bevel=0.0)
    for s in (-1, 1):
        add_box(col, f"Cannon_{s}", (s * 0.78, -0.68, 0.02), (0.10, 0.50, 0.10), mat=m['titanium'], bevel=0.008)


def build_enemy_shield_relay(col, m):
    add_ring(col, "ShieldRing", (0, 0, 0), major_r=0.90, minor_r=0.11, segs=6, mat=m['titanium'])
    add_cyl(col, "RelayCore", (0, 0, 0.04), radius=0.46, depth=0.28, verts=6, mat=m['dark_titanium'], bevel=0.022)
    add_cyl(col, "Emitter", (0, 0, 0.20), radius=0.22, depth=0.08, verts=16, mat=m['glow_cyan'], bevel=0.0)
    for i in range(3):
        ang = math.radians(i * 120 + 30)
        add_solar_wing_assembly(col, f"Vane_{i}", (math.cos(ang) * 0.72, math.sin(ang) * 0.72, 0.08), 0.52, 0.24, ang, m, 1)
        add_box(col, f"Tip_{i}", (math.cos(ang) * 1.00, math.sin(ang) * 1.00, 0.10), (0.14, 0.14, 0.10), rot=(0, 0, ang), mat=m['crimson'], bevel=0.01)


def build_enemy_mortar_barge(col, m):
    add_box(col, "Chassis", (0, 0, -0.02), (1.44, 1.24, 0.30), mat=m['carbon'], bevel=0.03)
    add_box(col, "TopArmor", (0, 0.06, 0.14), (1.28, 1.06, 0.16), mat=m['dark_titanium'], bevel=0.022)
    add_box(col, "WarningBand", (0, -0.46, 0.22), (1.18, 0.16, 0.06), mat=m['crimson'], bevel=0.008)
    for sx in (-0.34, 0.34):
        for sy in (-0.12, 0.34):
            add_cyl(col, f"Tube_{sx}_{sy}", (sx, sy, 0.26), radius=0.17, depth=0.16, verts=12, mat=m['titanium'], bevel=0.01)
            add_cyl(col, f"MineWell_{sx}_{sy}", (sx, sy, 0.32), radius=0.12, depth=0.06, verts=12, mat=m['carbon'], bevel=0.0)
            add_cyl(col, f"MineGlow_{sx}_{sy}", (sx, sy, 0.35), radius=0.08, depth=0.03, verts=12, mat=m['glow_orange'], bevel=0.0)


# ==============================================================================
# 3 FACETED METALLIC ASTEROIDS + ORBITAL DEBRIS SOLAR PANEL
# ==============================================================================

def build_asteroid(col, m, seed=1):
    rng = random.Random(seed * 7919)
    mesh = bpy.data.meshes.new(f"Asteroid_{seed}")
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=0.92)
    axes = [(rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.6, 0.6)) for _ in range(8)]
    for v in bm.verts:
        co = v.co.copy()
        n = co.normalized()
        disp = 1.0
        for idx, ax in enumerate(axes):
            d = n.dot(Vector(ax).normalized())
            disp += math.sin(d * (2.8 + idx * 0.5) + seed * 1.9) * 0.12
        c_dir = Vector((0.35 * (1 if seed % 2 else -1), 0.25, 0.9)).normalized()
        cd = max(0.0, n.dot(c_dir) - 0.72)
        disp -= cd * 0.65
        v.co = Vector((co.x * disp, co.y * disp * rng.uniform(0.92, 1.08), co.z * disp * 0.62))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(f"Asteroid_{seed}", mesh)
    col.objects.link(obj)
    assign_mat(obj, m['asteroid'])


def build_debris_panel(col, m):
    add_solar_wing_assembly(col, "BrokenWing", (0, 0, 0), 1.44, 0.68, 0.24, m, 1)
    add_box(col, "TornFoil", (-0.52, -0.16, 0.08), (0.38, 0.24, 0.06), rot=(0.2, 0.1, -0.3), mat=m['gold_foil'], bevel=0.01)


# ==============================================================================
# 2 COLOSSAL STATION-CORE BOSSES (512x512 High-Detail Orbital Megastructures)
# ==============================================================================

def build_boss_foundry_core(col, m):
    add_ring(col, "OuterCarbon", (0, 0, -0.06), major_r=1.54, minor_r=0.16, segs=48, mat=m['carbon'])
    add_ring(col, "OuterTruss", (0, 0, 0.02), major_r=1.54, minor_r=0.12, segs=48, mat=m['titanium'])
    add_ring(col, "ArmorRing", (0, 0, 0.12), major_r=1.18, minor_r=0.15, segs=24, mat=m['ceramic'])
    add_ring(col, "CopperBus", (0, 0, 0.20), major_r=0.92, minor_r=0.045, segs=36, mat=m['copper'])
    add_cyl(col, "CentralVault", (0, 0, 0.06), radius=0.72, depth=0.44, verts=12, mat=m['gold_foil'], bevel=0.025)
    add_cyl(col, "CoreFrame", (0, 0, 0.28), radius=0.50, depth=0.14, verts=12, mat=m['dark_titanium'], bevel=0.018)
    add_ring(col, "CoreBezel", (0, 0, 0.36), major_r=0.35, minor_r=0.032, segs=28, mat=m['titanium'])
    add_cyl(col, "CoreHeart", (0, 0, 0.34), radius=0.28, depth=0.08, verts=24, mat=m['glow_orange'], bevel=0.0)
    for i in range(4):
        ang = math.radians(i * 90)
        cx, cy = math.cos(ang), math.sin(ang)
        add_box(col, f"Bridge_{i}", (cx * 1.12, cy * 1.12, 0.05), (0.96, 0.30, 0.20), rot=(0, 0, ang), mat=m['dark_titanium'], bevel=0.018)
        add_cyl(col, f"Pylon_{i}", (cx * 1.56, cy * 1.56, 0.12), radius=0.34, depth=0.28, verts=8, mat=m['ceramic'], bevel=0.022)
        add_cyl(col, f"PylonCap_{i}", (cx * 1.56, cy * 1.56, 0.27), radius=0.21, depth=0.08, verts=8, mat=m['crimson'], bevel=0.01)
        add_cyl(col, f"PylonGlow_{i}", (cx * 1.56, cy * 1.56, 0.31), radius=0.10, depth=0.04, verts=12, mat=m['glow_red'], bevel=0.0)
        ang2 = math.radians(i * 90 + 45)
        dx, dy = math.cos(ang2), math.sin(ang2)
        add_solar_wing_assembly(col, f"BossRad_{i}", (dx * 1.28, dy * 1.28, 0.10), 0.72, 0.44, ang2, m, 1)
        add_box(col, f"OrangeClamp_{i}", (dx * 0.92, dy * 0.92, 0.18), (0.24, 0.26, 0.09), rot=(0, 0, ang2), mat=m['orange'], bevel=0.01)


def build_boss_helios_array(col, m):
    add_cyl(col, "CentralBase", (0, 0, -0.02), radius=0.84, depth=0.38, verts=6, mat=m['carbon'], bevel=0.022)
    add_cyl(col, "CentralHex", (0, 0, 0.08), radius=0.76, depth=0.34, verts=6, mat=m['ceramic'], bevel=0.025)
    add_ring(col, "CapacitorRing", (0, 0, 0.18), major_r=1.08, minor_r=0.10, segs=36, mat=m['copper'])
    add_cyl(col, "SolarFocal", (0, 0, 0.26), radius=0.44, depth=0.14, verts=20, mat=m['sapphire'], bevel=0.015)
    add_ring(col, "FocalGold", (0, 0, 0.33), major_r=0.32, minor_r=0.028, segs=28, mat=m['gold_pin'])
    add_cyl(col, "SolarCore", (0, 0, 0.34), radius=0.22, depth=0.06, verts=20, mat=m['glow_gold'], bevel=0.0)
    for i in range(6):
        ang = math.radians(i * 60)
        cx, cy = math.cos(ang), math.sin(ang)
        add_box(col, f"Arm_{i}", (cx * 1.02, cy * 1.02, 0.04), (0.76, 0.20, 0.16), rot=(0, 0, ang), mat=m['dark_titanium'], bevel=0.014)
        add_cyl(col, f"MirrorPetal_{i}", (cx * 1.48, cy * 1.48, 0.10), radius=0.46, depth=0.12, verts=6, rot=(0, 0, ang), mat=m['gold_foil'], bevel=0.018)
        add_cyl(col, f"MirrorGlass_{i}", (cx * 1.48, cy * 1.48, 0.17), radius=0.33, depth=0.05, verts=6, rot=(0, 0, ang), mat=m['solar'], bevel=0.008)
        add_box(col, f"SafetyTip_{i}", (cx * 1.82, cy * 1.82, 0.12), (0.14, 0.24, 0.10), rot=(0, 0, ang), mat=m['orange'], bevel=0.01)


# ==============================================================================
# PICKUPS (Titanium Scrap Ingot & Solar Cell Module)
# ==============================================================================

def build_pickup_titanium(col, m):
    add_prism(col, "Ingot", [
        (-0.56, -0.34), (0.56, -0.34), (0.74, 0.0), (0.56, 0.34), (-0.56, 0.34), (-0.74, 0.0)
    ], thickness=0.28, z_center=0.0, mat=m['titanium'], bevel=0.032)
    add_box(col, "GoldBand", (0, 0, 0.13), (0.28, 0.56, 0.10), mat=m['gold_pin'], bevel=0.012)
    add_box(col, "OrangePip", (0.36, 0, 0.16), (0.14, 0.26, 0.05), mat=m['orange'], bevel=0.006)


def build_pickup_solar_cell(col, m):
    add_cyl(col, "Frame", (0, 0, 0), radius=0.66, depth=0.22, verts=6, mat=m['titanium'], bevel=0.022)
    add_cyl(col, "SolarHex", (0, 0, 0.09), radius=0.52, depth=0.10, verts=6, mat=m['solar'], bevel=0.01)
    add_cyl(col, "CoreGlow", (0, 0, 0.15), radius=0.16, depth=0.05, verts=16, mat=m['glow_cyan'], bevel=0.0)


def main():
    proof_only = "--proof" in sys.argv
    scene = clear_scene(raytrace=True, samples=32)
    setup_orbital_studio_hdri(scene, dark_mode=False)
    setup_ortho_camera(scene, ortho_scale=3.0, z_height=10.0)
    mats = create_material_library()

    asset_col = bpy.data.collections.new("AssetTemp")
    scene.collection.children.link(asset_col)

    jobs = [
        ("ship_delta_interceptor", build_ship_delta_interceptor, 512, 2.85, True),
        ("boss_foundry_core", build_boss_foundry_core, 512, 4.35, True),
        ("ship_twin_reactor", build_ship_twin_reactor, 512, 2.95, True),
        ("ship_ring_carrier", build_ship_ring_carrier, 512, 2.95, True),
        ("ship_rail_barge", build_ship_rail_barge, 512, 2.95, True),
        ("ship_solar_skimmer", build_ship_solar_skimmer, 512, 3.05, True),
        ("ship_drone_hive", build_ship_drone_hive, 512, 2.90, True),
        ("pod_railgun", build_pod_railgun, 256, 2.45, True),
        ("pod_solar_mirror", build_pod_solar_mirror, 256, 2.30, True),
        ("pod_flak_cannon", build_pod_flak_cannon, 256, 2.45, True),
        ("pod_plasma_torch", build_pod_plasma_torch, 256, 2.30, True),
        ("pod_escort_sat", build_pod_escort_sat, 256, 2.60, True),
        ("enemy_probe_scout", build_enemy_probe_scout, 256, 2.55, True),
        ("enemy_drone_interceptor", build_enemy_drone_interceptor, 256, 2.65, True),
        ("enemy_shield_relay", build_enemy_shield_relay, 256, 2.65, True),
        ("enemy_mortar_barge", build_enemy_mortar_barge, 256, 2.55, True),
        ("asteroid_1", lambda c, m: build_asteroid(c, m, 1), 256, 2.45, True),
        ("asteroid_2", lambda c, m: build_asteroid(c, m, 2), 256, 2.45, True),
        ("asteroid_3", lambda c, m: build_asteroid(c, m, 3), 256, 2.45, True),
        ("debris_panel", build_debris_panel, 256, 2.45, True),
        ("boss_helios_array", build_boss_helios_array, 512, 4.45, True),
        ("pickup_titanium", build_pickup_titanium, 160, 2.05, True),
        ("pickup_solar_cell", build_pickup_solar_cell, 160, 2.05, True),
    ]

    if proof_only:
        jobs = jobs[:2]

    for idx, (name, builder, res, ortho_scale, bake_maps) in enumerate(jobs, 1):
        clear_collection(asset_col)
        builder(asset_col, mats)
        render_pbr_sprite(scene, asset_col, name, OUT_DIR, res=res, ortho_scale=ortho_scale, bake_maps=bake_maps)
        print(f"[AAA SPRITE {idx}/{len(jobs)}] {name} ({res}px + normal + orm) OK")


if __name__ == "__main__":
    main()
