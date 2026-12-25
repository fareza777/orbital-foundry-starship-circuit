"""
Orbital Foundry: Starship Circuit — Blender 5.3 Hero Art, Cockpit Hardware UI & Avionics Atlas Baker
Renders:
  1. Adaptive App Icon (1024x1024 master + foreground + background + Android mipmap sizes)
  2. Splash 1 Hero Portrait (1080x1920 sunlit high-altitude orbital daylight showcase)
  3. Light Mode Orbital Combat Backdrop (1080x1920 sunlit cloud deck & curved horizon)
  4. Custom-Baked 9-Slice Aerospace Cockpit Hardware UI Modules (Light & Dark themes):
     - Machined aluminum & ceramic panels with hex socket screws
     - Recessed sapphire-glass flight-deck bar meter bezels
     - Machined aluminum circuit bay tile sockets with 8 gold-plated contact pins
     - Physical guarded aviation rocker switches (ON / OFF)
     - Tactile anodized aluminum & safety-orange flight-deck buttons
     - 4 Rarity tiers of beveled gold-pin PCB avionics carrier cards
  5. 80 Distinct 3D NASA-Punk Avionics Hardware Icons (packed into atlas_chips.png)
  6. 16 Enameled Geometric Aerospace Mission Patch Medallions (packed into atlas_patches.png)
  7. 16 Additive Aerospace Combat VFX Sprites (packed into atlas_vfx.png)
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
    clear_collection,
    assign_mat,
)
from bake_sprites import build_ship_delta_interceptor

UI_DIR = r"c:\Orbital Foundry\public\assets\ui"
BG_DIR = r"c:\Orbital Foundry\public\assets\bg"
BRAND_DIR = r"c:\Orbital Foundry\public\assets\brand"
CHIPS_TMP = r"c:\Orbital Foundry\assets_src\blender\chips"
PATCH_TMP = r"c:\Orbital Foundry\assets_src\blender\patches"
VFX_TMP = r"c:\Orbital Foundry\assets_src\blender\vfx"
OUT_CHIPS = r"c:\Orbital Foundry\public\assets\chips"
OUT_VFX = r"c:\Orbital Foundry\public\assets\vfx"

for d in (UI_DIR, BG_DIR, BRAND_DIR, CHIPS_TMP, PATCH_TMP, VFX_TMP, OUT_CHIPS, OUT_VFX):
    os.makedirs(d, exist_ok=True)


# ==============================================================================
# 1. CUSTOM-BAKED 9-SLICE AEROSPACE COCKPIT HARDWARE UI MODULES
# ==============================================================================

def render_ui_asset(scene, col, name, w, h, ortho_w, out_path):
    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.camera.data.type = 'ORTHO'
    scene.camera.data.ortho_scale = ortho_w
    scene.camera.location = (0, 0, 10)
    scene.camera.rotation_euler = Euler((0, 0, 0), 'XYZ')
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = 0.25
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    print(f"[UI BAKE] {name} ({w}x{h}) OK")


def build_panel_9slice(col, m, dark=False):
    # 2.0 x 2.0 machined aluminum + white ceramic instrument panel with corner hex bolts & bezel recess
    outer_mat = m['dark_titanium'] if dark else m['titanium']
    face_mat = m['carbon'] if dark else m['ceramic']
    trim_mat = m['gold_pin'] if dark else m['orange']
    bolt_mat = m['titanium'] if dark else m['dark_titanium']

    # Chamfered outer machined aluminum chassis
    add_box(col, "OuterFrame", (0, 0, 0.0), (1.96, 1.96, 0.14), mat=outer_mat, bevel=0.05)
    # Recessed ceramic/eclipse face plate
    add_box(col, "InnerPlate", (0, 0, 0.05), (1.76, 1.76, 0.08), mat=face_mat, bevel=0.025)
    # Precision engraved top & bottom hardware grooves
    add_box(col, "TopAccent", (0, 0.90, 0.085), (0.64, 0.032, 0.025), mat=trim_mat, bevel=0.004)
    add_box(col, "BotAccent", (0, -0.90, 0.085), (0.64, 0.022, 0.02), mat=m['gold_pin'], bevel=0.004)
    # 4 corner hex socket bolts in recessed cups
    for sx in (-0.86, 0.86):
        for sy in (-0.86, 0.86):
            add_cyl(col, f"Cup_{sx}_{sy}", (sx, sy, 0.068), radius=0.068, depth=0.025, verts=16, mat=m['carbon'], bevel=0.004)
            add_hex_bolt(col, (sx, sy, 0.085), radius=0.048, height=0.03, mat=bolt_mat)


def build_meter_bezel(col, m, dark=False):
    # 4.0 x 0.8 recessed sapphire-glass flight-deck bar meter bezel
    outer_mat = m['dark_titanium'] if dark else m['titanium']
    # Outer aluminum housing
    add_box(col, "TopBar", (0, 0.34, 0.06), (3.94, 0.12, 0.14), mat=outer_mat, bevel=0.02)
    add_box(col, "BotBar", (0, -0.34, 0.06), (3.94, 0.12, 0.14), mat=outer_mat, bevel=0.02)
    add_box(col, "LeftCap", (-1.89, 0.0, 0.06), (0.16, 0.78, 0.14), mat=outer_mat, bevel=0.02)
    add_box(col, "RightCap", (1.89, 0.0, 0.06), (0.16, 0.78, 0.14), mat=outer_mat, bevel=0.02)
    # Recessed dark back channel
    add_box(col, "ChannelBack", (0, 0, -0.02), (3.76, 0.58, 0.04), mat=m['carbon'], bevel=0.0)
    # Subtle segment dividers along sapphire bezel lip
    for i in range(-7, 8):
        add_box(col, f"Tick_{i}", (i * 0.22, 0.27, 0.11), (0.018, 0.06, 0.03), mat=m['gold_pin'], bevel=0.002)
    # Corner micro hex bolts
    for sx in (-1.89, 1.89):
        for sy in (-0.28, 0.28):
            add_hex_bolt(col, (sx, sy, 0.13), radius=0.045, height=0.025, mat=m['gold_pin'] if dark else m['dark_titanium'])


def build_circuit_slot(col, m, dark=False):
    # 2.0 x 2.0 machined aluminum circuit bay socket with 8 gold-plated contact pins (2 per edge)
    frame_mat = m['dark_titanium'] if dark else m['titanium']
    bed_mat = m['carbon'] if dark else m['ceramic_warm']
    add_box(col, "OuterWall", (0, 0, 0.0), (1.94, 1.94, 0.14), mat=frame_mat, bevel=0.04)
    add_box(col, "RecessBed", (0, 0, 0.045), (1.64, 1.64, 0.08), mat=bed_mat, bevel=0.02)
    # Recessed central cross bus channel
    add_box(col, "BusH", (0, 0, 0.082), (1.52, 0.14, 0.02), mat=m['pcb_teal'], bevel=0.004)
    add_box(col, "BusV", (0, 0, 0.082), (0.14, 1.52, 0.02), mat=m['pcb_teal'], bevel=0.004)
    add_cyl(col, "CenterPad", (0, 0, 0.088), radius=0.14, depth=0.025, verts=8, mat=m['gold_pin'], bevel=0.004)
    # 8 gold-plated contact pins (2 per side N/E/S/W)
    for offset in (-0.18, 0.18):
        add_box(col, f"PinN_{offset}", (offset, 0.85, 0.095), (0.10, 0.20, 0.04), mat=m['gold_pin'], bevel=0.008)
        add_box(col, f"PinS_{offset}", (offset, -0.85, 0.095), (0.10, 0.20, 0.04), mat=m['gold_pin'], bevel=0.008)
        add_box(col, f"PinE_{offset}", (0.85, offset, 0.095), (0.20, 0.10, 0.04), mat=m['gold_pin'], bevel=0.008)
        add_box(col, f"PinW_{offset}", (-0.85, offset, 0.095), (0.20, 0.10, 0.04), mat=m['gold_pin'], bevel=0.008)
    for sx in (-0.84, 0.84):
        for sy in (-0.84, 0.84):
            add_hex_bolt(col, (sx, sy, 0.082), radius=0.042, height=0.025, mat=m['titanium'] if dark else m['dark_titanium'])


def build_button_plate(col, m, style='light'):
    # 2.8 x 1.0 tactile anodized aerospace button plate
    if style == 'orange':
        base_m, cap_m, trim_m = m['dark_titanium'], m['orange'], m['gold_pin']
    elif style == 'dark':
        base_m, cap_m, trim_m = m['carbon'], m['dark_titanium'], m['gold_pin']
    else:
        base_m, cap_m, trim_m = m['titanium'], m['ceramic'], m['orange']
    add_box(col, "Housing", (0, 0, 0.0), (2.74, 0.94, 0.12), mat=base_m, bevel=0.04)
    add_box(col, "KeyCap", (0, 0, 0.08), (2.52, 0.74, 0.12), mat=cap_m, bevel=0.035)
    add_box(col, "TopLip", (0, 0.34, 0.145), (1.40, 0.04, 0.02), mat=trim_m, bevel=0.005)
    for sx in (-1.28, 1.28):
        add_hex_bolt(col, (sx, 0, 0.075), radius=0.042, height=0.03, mat=m['gold_pin'] if style != 'light' else m['dark_titanium'])


def build_rocker_switch(col, m, is_on=True):
    # 2.0 x 1.0 physical guarded aviation rocker switch
    add_box(col, "Bezel", (0, 0, 0.0), (1.94, 0.94, 0.14), mat=m['titanium'], bevel=0.04)
    add_box(col, "Well", (0, 0, 0.05), (1.58, 0.64, 0.08), mat=m['carbon'], bevel=0.02)
    # Tilted tactile rocker actuator
    tilt = math.radians(-14 if is_on else 14)
    add_box(col, "Rocker", (0.08 if is_on else -0.08, 0, 0.14), (1.36, 0.54, 0.16),
            rot=(0, tilt, 0), mat=m['orange'] if is_on else m['dark_titanium'], bevel=0.025)
    # Illuminated status bar on active side
    add_box(col, "StatusBar", (0.58 if is_on else -0.58, 0, 0.24), (0.14, 0.36, 0.04),
            mat=m['glow_cyan'] if is_on else m['titanium'], bevel=0.005)
    # Side guard rails
    for sy in (-0.42, 0.42):
        add_box(col, f"Guard_{sy}", (0, sy, 0.14), (1.76, 0.08, 0.12), mat=m['titanium'], bevel=0.015)


def build_pcb_card_frame(col, m, rarity='common'):
    # 2.0 x 2.6 beveled gold-pin avionics PCB carrier card
    trim_map = {
        'common': m['titanium'],
        'rare': m['solar'],
        'epic': m['orange'],
        'legendary': m['gold_foil'],
    }
    border_mat = trim_map[rarity]
    add_box(col, "CardBody", (0, 0, 0.0), (1.92, 2.52, 0.10), mat=border_mat, bevel=0.04)
    add_box(col, "InnerSubstrate", (0, 0.04, 0.045), (1.74, 2.28, 0.06), mat=m['ceramic'] if rarity == 'common' else m['ceramic_warm'], bevel=0.02)
    # Art window bezel in upper half
    add_box(col, "WindowRim", (0, 0.44, 0.075), (1.56, 1.32, 0.04), mat=m['dark_titanium'], bevel=0.015)
    # Bottom gold edge-connector fingers (like real aerospace PCIe/avionics cards!)
    for i in range(-4, 5):
        add_box(col, f"EdgePin_{i}", (i * 0.16, -1.24, 0.05), (0.09, 0.14, 0.04), mat=m['gold_pin'], bevel=0.005)
    # Corner mounting bolts
    for sx in (-0.84, 0.84):
        for sy in (-1.12, 1.14):
            add_hex_bolt(col, (sx, sy, 0.068), radius=0.038, height=0.025, mat=m['gold_pin'] if rarity in ('epic', 'legendary') else m['dark_titanium'])


# ==============================================================================
# 2. 80 DISTINCT 3D AVIONICS HARDWARE ICONS + 16 MISSION PATCHES + 16 VFX
# ==============================================================================

def build_avionics_icon_3d(col, m, idx):
    """Build 80 distinct, cleanly readable 3D NASA-Punk hardware modules."""
    rng = random.Random(idx * 104729 + 13)
    cat = idx // 10  # 0..7 groups
    sub = idx % 10

    # Recessed machined ceramic-aluminum substrate plate so every icon has tactile depth
    plate_mat = m['ceramic_warm'] if (idx % 2 == 0) else m['ceramic']
    add_box(col, "SubPlate", (0, 0, -0.16), (2.15, 2.15, 0.12), mat=plate_mat, bevel=0.04)
    # Subtle gold corner traces on substrate
    for sx in (-0.88, 0.88):
        for sy in (-0.88, 0.88):
            add_hex_bolt(col, (sx, sy, -0.09), radius=0.05, height=0.03, mat=m['titanium'])

    accent_list = [m['orange'], m['gold_foil'], m['solar'], m['copper'], m['sapphire'], m['titanium']]
    glow_list = [m['glow_gold'], m['glow_cyan'], m['glow_orange'], m['glow_cryo']]
    acc = accent_list[sub % len(accent_list)]
    glw = glow_list[sub % len(glow_list)]

    if cat == 0:
        # Reactor Cores (10 distinct assemblies)
        sides = [6, 8, 12, 16, 6, 8, 10, 12, 6, 8][sub]
        add_cyl(col, "RBase", (0, 0, 0), radius=0.78, depth=0.22, verts=sides, mat=m['gold_foil'] if sub % 2 == 0 else m['ceramic'], bevel=0.025)
        add_ring(col, "RRing", (0, 0, 0.14), major_r=0.58, minor_r=0.08, segs=sides * 2, mat=acc)
        add_cyl(col, "RCore", (0, 0, 0.16), radius=0.30, depth=0.14, verts=16, mat=glw, bevel=0.0)
        spokes = 3 + (sub % 4)
        for i in range(spokes):
            a = i * math.tau / spokes + sub * 0.2
            add_box(col, f"Sp_{i}", (math.cos(a) * 0.58, math.sin(a) * 0.58, 0.16), (0.44, 0.12, 0.12), rot=(0, 0, a), mat=m['titanium'], bevel=0.01)

    elif cat in (1, 2):
        # Weapon Pod Blueprints (20 distinct railguns, solar mirrors, flak cannons, plasma torches)
        wtype = (cat * 10 + sub) % 4
        if wtype == 0:  # Railgun variants
            add_box(col, "WBase", (0, -0.35, 0.0), (0.86, 0.72, 0.24), mat=m['ceramic'], bevel=0.025)
            rails = 2 if sub % 3 != 0 else 3
            for r in range(rails):
                rx = (r - (rails - 1) * 0.5) * 0.28
                add_box(col, f"Rail_{r}", (rx, 0.28, 0.06), (0.12, 1.32, 0.18), mat=m['titanium'], bevel=0.012)
            for y in (-0.05, 0.28, 0.60):
                add_box(col, f"Coil_{y}", (0, y, 0.10), (0.76, 0.11, 0.14), mat=m['copper'] if sub % 2 == 0 else m['gold_pin'], bevel=0.008)
            add_box(col, "Beam", (0, 0.35, 0.14), (0.09, 1.12, 0.06), mat=glw, bevel=0.0)
        elif wtype == 1:  # Solar Mirror / Beam concentrators
            add_cyl(col, "MirrorRim", (0, 0, 0.02), radius=0.76, depth=0.16, verts=6 + (sub % 3) * 2, mat=m['gold_foil'], bevel=0.02)
            add_cyl(col, "Lens", (0, 0, 0.11), radius=0.56, depth=0.08, verts=12, mat=m['sapphire'] if sub % 2 == 0 else m['solar'], bevel=0.01)
            add_cyl(col, "Focus", (0, 0, 0.18), radius=0.18, depth=0.08, verts=16, mat=glw, bevel=0.0)
            for i in range(3):
                a = math.radians(i * 120 + sub * 15)
                add_box(col, f"Strut_{i}", (math.cos(a) * 0.42, math.sin(a) * 0.42, 0.17), (0.58, 0.08, 0.06), rot=(0, 0, a), mat=m['titanium'], bevel=0.006)
        elif wtype == 2:  # Flak / Rotary Autocannon
            add_cyl(col, "Drum", (0, -0.22, 0), radius=0.58, depth=0.26, verts=12, mat=acc, bevel=0.02)
            barrels = 2 + (sub % 3)
            for b in range(barrels):
                bx = (b - (barrels - 1) * 0.5) * 0.24
                add_cyl(col, f"Brl_{b}", (bx, 0.45, 0.06), radius=0.085, depth=0.98, verts=10, rot=(math.radians(90), 0, 0), mat=m['dark_titanium'], bevel=0.008)
            add_box(col, "Clamp", (0, 0.42, 0.08), (0.82, 0.18, 0.18), mat=m['ceramic'], bevel=0.015)
        else:  # Plasma Torch / Arc Emitter
            add_cyl(col, "Gen", (0, -0.25, 0), radius=0.52, depth=0.26, verts=8, mat=m['gold_foil'], bevel=0.02)
            for idx_r, y in enumerate((0.18, 0.48, 0.74)):
                add_ring(col, f"Ring_{idx_r}", (0, y, 0.06), major_r=0.40 - idx_r * 0.07, minor_r=0.065, segs=20, rot=(math.radians(90), 0, 0), mat=m['copper'] if idx_r % 2 == 0 else m['titanium'])
            add_cyl(col, "Plasma", (0, 0.42, 0.06), radius=0.16, depth=0.86, rot=(math.radians(90), 0, 0), mat=glw, bevel=0.0)

    elif cat in (3, 4):
        # Circuit Logic & Signal Routing Nodes (20 distinct gold-trace avionics chips!)
        add_box(col, "PCB", (0, 0, -0.02), (1.46, 1.46, 0.12), mat=m['pcb_teal'] if sub % 2 == 0 else m['dark_titanium'], bevel=0.025)
        # Edge gold pins on all 4 sides
        for i in (-0.42, -0.14, 0.14, 0.42):
            add_box(col, f"PN_{i}", (i, 0.78, 0.02), (0.09, 0.18, 0.05), mat=m['gold_pin'], bevel=0.005)
            add_box(col, f"PS_{i}", (i, -0.78, 0.02), (0.09, 0.18, 0.05), mat=m['gold_pin'], bevel=0.005)
            add_box(col, f"PE_{i}", (0.78, i, 0.02), (0.18, 0.09, 0.05), mat=m['gold_pin'], bevel=0.005)
            add_box(col, f"PW_{i}", (-0.78, i, 0.02), (0.18, 0.09, 0.05), mat=m['gold_pin'], bevel=0.005)
        ltype = sub % 5
        if ltype == 0:  # Splitter (Y / T gold conductive bus)
            add_box(col, "BusV", (0, -0.22, 0.08), (0.20, 0.88, 0.07), mat=m['gold_pin'], bevel=0.008)
            add_box(col, "BusH", (0, 0.22, 0.08), (1.16, 0.20, 0.07), mat=m['gold_pin'], bevel=0.008)
            add_cyl(col, "Hub", (0, 0.22, 0.12), radius=0.22, depth=0.10, verts=8, mat=glw, bevel=0.0)
        elif ltype == 1:  # 3-Cell Capacitor Bank
            for cx in (-0.40, 0.0, 0.40):
                add_cyl(col, f"Cap_{cx}", (cx, 0, 0.14), radius=0.17, depth=0.26, verts=16, mat=m['gold_foil'] if cx == 0 else m['titanium'], bevel=0.012)
                add_cyl(col, f"CapTop_{cx}", (cx, 0, 0.28), radius=0.10, depth=0.04, verts=12, mat=glw, bevel=0.0)
        elif ltype == 2:  # Overclock Twin-Coil Amplifier
            for cx in (-0.34, 0.34):
                add_cyl(col, f"Amp_{cx}", (cx, 0, 0.12), radius=0.26, depth=0.22, verts=14, mat=m['copper'], bevel=0.015)
            add_box(col, "Bridge", (0, 0, 0.22), (0.86, 0.20, 0.08), mat=m['orange'], bevel=0.01)
            add_box(col, "GlowBar", (0, 0, 0.26), (0.58, 0.08, 0.04), mat=glw, bevel=0.0)
        elif ltype == 3:  # Loopback Relay Ring
            add_ring(col, "Loop", (0, 0, 0.12), major_r=0.46, minor_r=0.10, segs=24, mat=m['gold_pin'])
            add_cyl(col, "RelayCenter", (0, 0, 0.12), radius=0.22, depth=0.14, verts=6, mat=glw, bevel=0.0)
        else:  # Frequency Shifter / Crystal Oscillator
            add_box(col, "CrysBase", (0, 0, 0.10), (0.78, 0.78, 0.14), rot=(0, 0, math.radians(45)), mat=m['sapphire'], bevel=0.02)
            add_box(col, "CrysCore", (0, 0, 0.18), (0.40, 0.40, 0.08), rot=(0, 0, math.radians(45)), mat=glw, bevel=0.01)

    elif cat == 5:
        # Cooling Heat-Sinks & Shield Capacitors (10 distinct)
        if sub % 2 == 0:
            # Finned aluminum Cryo Heat-Sink
            add_box(col, "HSBase", (0, 0, 0.0), (1.36, 1.36, 0.14), mat=m['titanium'], bevel=0.02)
            for i in range(-3, 4):
                add_box(col, f"Fin_{i}", (i * 0.19, 0, 0.18), (0.07, 1.24, 0.24), mat=m['ceramic'] if i % 2 == 0 else m['titanium'], bevel=0.008)
            add_box(col, "CryoPipe", (0, 0, 0.22), (1.38, 0.16, 0.12), mat=m['glow_cryo'], bevel=0.01)
        else:
            # Shield Pulse Capacitor Dome
            add_cyl(col, "ShBase", (0, 0, 0.0), radius=0.72, depth=0.18, verts=8, mat=m['dark_titanium'], bevel=0.02)
            add_ring(col, "ShCoil", (0, 0, 0.14), major_r=0.56, minor_r=0.09, segs=24, mat=m['solar'])
            add_sphere(col, "ShDome", (0, 0, 0.14), radius=0.38, scale=(1, 1, 0.6), mat=m['sapphire'])
            add_cyl(col, "ShGlow", (0, 0, 0.34), radius=0.16, depth=0.05, verts=16, mat=m['glow_cyan'], bevel=0.0)

    elif cat == 6:
        # Escort Micro-Satellites (5) + Hull Armor & RCS Thrusters (5)
        if sub < 5:
            add_cyl(col, "SatCore", (0, 0, 0.06), radius=0.40, depth=0.28, verts=6 + (sub % 2) * 2, mat=m['gold_foil'], bevel=0.02)
            for s in (-1, 1):
                add_box(col, f"Wing_{s}", (s * 0.66, 0, 0.06), (0.52, 0.56 + (sub % 3) * 0.12, 0.06), mat=m['solar'], bevel=0.008)
            add_cyl(col, "Dish", (0, 0.14, 0.22), radius=0.22, depth=0.08, verts=16, mat=m['ceramic'], bevel=0.01)
            add_cyl(col, "Tip", (0, 0.14, 0.27), radius=0.08, depth=0.04, verts=12, mat=glw, bevel=0.0)
        else:
            if sub % 2 == 0:
                # Hex Ceramic Armor Tile Cluster
                add_cyl(col, "HexArmor", (0, 0, 0.04), radius=0.76, depth=0.22, verts=6, mat=m['ceramic'], bevel=0.03)
                add_cyl(col, "HexInset", (0, 0, 0.16), radius=0.50, depth=0.08, verts=6, mat=acc, bevel=0.015)
                add_box(col, "Rib", (0, 0, 0.21), (0.98, 0.14, 0.05), mat=m['titanium'], bevel=0.008)
            else:
                # Cold-Gas RCS Thruster Quad
                add_cyl(col, "Tank", (0, 0.16, 0.08), radius=0.44, depth=0.26, verts=16, mat=m['gold_foil'], bevel=0.02)
                for sx in (-0.34, 0.34):
                    add_cyl(col, f"Noz_{sx}", (sx, -0.44, 0.06), radius=0.18, r2=0.11, depth=0.48, rot=(math.radians(90), 0, 0), mat=m['titanium'], bevel=0.01)
                    add_cyl(col, f"Jet_{sx}", (sx, -0.70, 0.06), radius=0.11, depth=0.06, rot=(math.radians(90), 0, 0), mat=m['glow_cyan'], bevel=0.0)

    else:
        # Orbital Telemetry Relics (10 distinct precision aerospace instruments)
        rtype = sub % 5
        if rtype == 0:  # Gyroscope Gimbal
            add_ring(col, "G1", (0, 0, 0.08), major_r=0.72, minor_r=0.08, segs=32, mat=m['titanium'])
            add_ring(col, "G2", (0, 0, 0.12), major_r=0.48, minor_r=0.07, segs=28, rot=(0.45, 0.35, 0), mat=m['gold_pin'])
            add_sphere(col, "GCore", (0, 0, 0.12), radius=0.22, mat=glw)
        elif rtype == 1:  # Star-Tracker Sapphire Prism
            add_cyl(col, "Base", (0, 0, 0.0), radius=0.64, depth=0.16, verts=8, mat=m['dark_titanium'], bevel=0.02)
            add_cyl(col, "Prism", (0, 0, 0.18), radius=0.46, depth=0.22, verts=3, mat=m['sapphire'], bevel=0.02)
            add_cyl(col, "Dot", (0, 0, 0.30), radius=0.12, depth=0.05, verts=12, mat=glw, bevel=0.0)
        elif rtype == 2:  # Atomic Clock Cavity
            add_box(col, "Cavity", (0, 0, 0.06), (1.16, 0.86, 0.24), mat=m['gold_foil'], bevel=0.03)
            add_cyl(col, "Dial", (0, 0, 0.20), radius=0.30, depth=0.08, verts=24, mat=m['ceramic'], bevel=0.01)
            add_box(col, "Hand", (0.08, 0.06, 0.25), (0.24, 0.05, 0.03), rot=(0, 0, 0.6), mat=m['orange'], bevel=0.004)
        elif rtype == 3:  # Parabolic Deep-Space Telemetry Dish
            add_cyl(col, "Dish", (0, 0, 0.06), radius=0.74, depth=0.14, verts=24, mat=m['ceramic'], bevel=0.02)
            add_ring(col, "Rim", (0, 0, 0.14), major_r=0.72, minor_r=0.06, segs=32, mat=m['orange'])
            add_cyl(col, "Receiver", (0, 0, 0.24), radius=0.14, depth=0.18, verts=12, mat=m['gold_pin'], bevel=0.01)
        else:  # Gold Thermal Magnetometer Compass
            add_cyl(col, "Ring", (0, 0, 0.04), radius=0.68, depth=0.14, verts=6, mat=m['ceramic'], bevel=0.02)
            add_prism(col, "Needle", [(0, 0.56), (0.16, 0), (0, -0.56), (-0.16, 0)], thickness=0.12, z_center=0.16, mat=m['orange'], bevel=0.012)
            add_cyl(col, "Pin", (0, 0, 0.24), radius=0.12, depth=0.06, verts=16, mat=m['gold_pin'], bevel=0.008)


def build_mission_patch_3d(col, m, idx):
    """Build 16 distinct NASA-Punk enameled metallic geometric mission patch medallions (zero text/faces/crosses)."""
    shapes = [6, 8, 24, 6, 8, 24, 6, 8, 24, 6, 8, 24, 6, 8, 24, 8]
    verts = shapes[idx]
    ring_mats = [m['gold_pin'], m['orange'], m['titanium'], m['gold_foil']]
    base_mats = [m['solar'], m['dark_titanium'], m['ceramic'], m['pcb_teal']]

    add_cyl(col, "Rim", (0, 0, 0), radius=0.92, depth=0.14, verts=verts, mat=ring_mats[idx % 4], bevel=0.025)
    add_cyl(col, "Enamel", (0, 0, 0.06), radius=0.78, depth=0.08, verts=verts, mat=base_mats[(idx // 2) % 4], bevel=0.015)

    motif = idx % 8
    if motif == 0:  # Orbital Trajectory Rings + Planet Disk
        add_cyl(col, "Orb", (0, 0, 0.12), radius=0.28, depth=0.06, verts=20, mat=m['ceramic'], bevel=0.01)
        add_ring(col, "Orbit1", (0, 0, 0.14), major_r=0.52, minor_r=0.04, segs=32, rot=(0.55, 0.25, 0.4), mat=m['gold_pin'])
    elif motif == 1:  # Stylized Delta Craft Silhouette
        add_prism(col, "Delta", [(0, 0.52), (0.42, -0.34), (0, -0.18), (-0.42, -0.34)], thickness=0.10, z_center=0.14, mat=m['ceramic'], bevel=0.012)
        add_cyl(col, "Plume", (0, -0.38, 0.12), radius=0.11, depth=0.05, verts=12, mat=m['orange'], bevel=0.0)
    elif motif == 2:  # Gold Circuit Bus Tree
        add_box(col, "Trunk", (0, -0.12, 0.13), (0.12, 0.72, 0.06), mat=m['gold_pin'], bevel=0.008)
        for s in (-1, 1):
            add_box(col, f"Br_{s}", (s * 0.26, 0.18, 0.13), (0.46, 0.10, 0.06), rot=(0, 0, s * 0.5), mat=m['gold_pin'], bevel=0.008)
            add_cyl(col, f"Node_{s}", (s * 0.42, 0.34, 0.14), radius=0.11, depth=0.06, verts=8, mat=m['orange'], bevel=0.008)
        add_cyl(col, "Root", (0, -0.42, 0.14), radius=0.14, depth=0.06, verts=8, mat=m['glow_cyan'], bevel=0.0)
    elif motif == 3:  # Solar Wing Satellite Emblem
        add_cyl(col, "Body", (0, 0, 0.14), radius=0.20, depth=0.08, verts=6, mat=m['gold_foil'], bevel=0.01)
        for s in (-1, 1):
            add_box(col, f"W_{s}", (s * 0.44, 0, 0.13), (0.34, 0.28, 0.05), mat=m['ceramic'], bevel=0.008)
    elif motif == 4:  # Precision Foundry Gear
        add_ring(col, "Gear", (0, 0, 0.13), major_r=0.38, minor_r=0.09, segs=24, mat=m['titanium'])
        for i in range(8):
            a = i * math.tau / 8
            add_box(col, f"T_{i}", (math.cos(a) * 0.50, math.sin(a) * 0.50, 0.13), (0.16, 0.12, 0.08), rot=(0, 0, a), mat=m['gold_pin'], bevel=0.008)
    elif motif == 5:  # Triple Concentric Radar Dish
        for r, mt in ((0.52, m['gold_pin']), (0.34, m['ceramic']), (0.16, m['orange'])):
            add_ring(col, f"R_{r}", (0, 0, 0.13), major_r=r, minor_r=0.04, segs=28, mat=mt)
    elif motif == 6:  # Hexagonal Shield Array
        for i in range(6):
            a = i * math.tau / 6
            add_cyl(col, f"H_{i}", (math.cos(a) * 0.36, math.sin(a) * 0.36, 0.13), radius=0.15, depth=0.07, verts=6, mat=m['ceramic'] if i % 2 == 0 else m['gold_pin'], bevel=0.008)
        add_cyl(col, "HC", (0, 0, 0.15), radius=0.16, depth=0.08, verts=6, mat=m['orange'], bevel=0.008)
    else:  # Twin Parallel Rail Chevron
        for s in (-1, 1):
            add_box(col, f"RL_{s}", (s * 0.20, 0.04, 0.13), (0.14, 0.86, 0.07), mat=m['ceramic'], bevel=0.01)
        add_box(col, "Spark", (0, 0.08, 0.15), (0.12, 0.72, 0.05), mat=m['glow_gold'], bevel=0.0)


# ==============================================================================
# 3. HERO PORTRAIT SPLASH + DAYLIGHT ORBITAL BACKDROP + ADAPTIVE APP ICON
# ==============================================================================

def create_earth_atmosphere_mats():
    # Sunlit bright cumulus cloud deck over deep cerulean orbital ocean
    mat_earth = bpy.data.materials.new("SunlitEarth")
    mat_earth.use_nodes = True
    nt = mat_earth.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    tc = nt.nodes.new('ShaderNodeTexCoord')

    # Multi-scale cloud swirl texture
    n1 = nt.nodes.new('ShaderNodeTexNoise')
    n1.inputs['Scale'].default_value = 3.8
    n1.inputs['Detail'].default_value = 10.0
    n1.inputs['Roughness'].default_value = 0.64
    n1.inputs['Distortion'].default_value = 0.85

    n2 = nt.nodes.new('ShaderNodeTexNoise')
    n2.inputs['Scale'].default_value = 11.0
    n2.inputs['Detail'].default_value = 8.0
    n2.inputs['Roughness'].default_value = 0.58

    mix_n = nt.nodes.new('ShaderNodeMix')
    mix_n.data_type = 'FLOAT'
    mix_n.inputs['Factor'].default_value = 0.35

    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.36
    ramp.color_ramp.elements[0].color = (0.16, 0.46, 0.78, 1.0)  # vibrant sunlit orbital ocean
    e1 = ramp.color_ramp.elements.new(0.50)
    e1.color = (0.48, 0.74, 0.94, 1.0)  # atmospheric turquoise haze
    ramp.color_ramp.elements[-1].position = 0.62
    ramp.color_ramp.elements[-1].color = (0.98, 0.99, 1.0, 1.0)  # dazzling bright sunlit cloud tops!

    # Fresnel atmospheric Rayleigh horizon scatter
    lw = nt.nodes.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.42
    mix_atmo = nt.nodes.new('ShaderNodeMix')
    mix_atmo.data_type = 'RGBA'
    mix_atmo.inputs['B'].default_value = (0.76, 0.90, 1.0, 1.0)

    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.14

    nt.links.new(tc.outputs['Object'], n1.inputs['Vector'])
    nt.links.new(tc.outputs['Object'], n2.inputs['Vector'])
    nt.links.new(n1.outputs['Fac'], mix_n.inputs['A'])
    nt.links.new(n2.outputs['Fac'], mix_n.inputs['B'])
    nt.links.new(mix_n.outputs['Result'], ramp.inputs['Fac'])
    nt.links.new(mix_n.outputs['Result'], bump.inputs['Height'])
    nt.links.new(lw.outputs['Facing'], mix_atmo.inputs['Factor'])
    nt.links.new(ramp.outputs['Color'], mix_atmo.inputs['A'])
    nt.links.new(mix_atmo.outputs['Result'], bsdf.inputs['Base Color'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value = 0.72
    bsdf.inputs['Metallic'].default_value = 0.0
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # Soft glowing cerulean horizon atmosphere shell
    mat_halo = bpy.data.materials.new("AtmoHalo")
    mat_halo.use_nodes = True
    nt = mat_halo.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    emi = nt.nodes.new('ShaderNodeEmission')
    emi.inputs['Color'].default_value = (0.62, 0.85, 1.0, 1.0)
    emi.inputs['Strength'].default_value = 1.65
    nt.links.new(emi.outputs['Emission'], out.inputs['Surface'])
    return mat_earth, mat_halo


def render_daylight_backdrop_and_splash():
    # --- A. LIGHT MODE SUNLIT ORBITAL BACKDROP (1080x1920) ---
    scene = clear_scene()
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 92
    scene.render.resolution_x = 720
    scene.render.resolution_y = 1280
    if hasattr(scene.eevee, 'taa_render_samples'):
        scene.eevee.taa_render_samples = 24

    # Crisp sunlit high-altitude orbital daylight sky gradient background
    world = bpy.data.worlds.new("DaylightOrbitSky")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.15
    ramp.color_ramp.elements[0].color = (0.86, 0.93, 0.99, 1.0)  # sunlit parchment-sky horizon
    e_mid = ramp.color_ramp.elements.new(0.55)
    e_mid.color = (0.58, 0.78, 0.96, 1.0)  # clear high-altitude cerulean
    ramp.color_ramp.elements[-1].position = 0.95
    ramp.color_ramp.elements[-1].color = (0.26, 0.48, 0.78, 1.0)  # upper orbital cobalt
    nt.links.new(tc.outputs['Generated'], sep.inputs['Vector'])
    nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 1.05
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])

    # Bright solar directional light
    sun_d = bpy.data.lights.new("OrbitalSun", type='SUN')
    sun_d.energy = 5.2
    sun_d.color = (1.0, 0.98, 0.94)
    sun_o = bpy.data.objects.new("OrbitalSun", sun_d)
    scene.collection.objects.link(sun_o)
    sun_o.rotation_euler = Euler((math.radians(32), math.radians(-24), math.radians(15)), 'XYZ')

    cam_d = bpy.data.cameras.new("HeroCam")
    cam_d.lens = 38.0
    cam_o = bpy.data.objects.new("HeroCam", cam_d)
    scene.collection.objects.link(cam_o)
    cam_o.location = (0, -8.0, 2.2)
    cam_o.rotation_euler = Euler((math.radians(78), 0, 0), 'XYZ')
    scene.camera = cam_o

    mat_earth, _ = create_earth_atmosphere_mats()
    earth = add_sphere(scene.collection, "EarthCurvature", loc=(1.8, 12.0, -14.2), radius=16.5, mat=mat_earth, segs=64)
    earth.rotation_euler = Euler((0.2, 0.35, 0.15), 'XYZ')

    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = 0.15
    scene.render.filepath = os.path.join(BG_DIR, "bg_orbit_light.jpg")
    bpy.ops.render.render(write_still=True)
    print("[BG BAKE] bg_orbit_light.jpg (720x1280) OK")

    # --- B. SPLASH 1 HERO PORTRAIT (720x1280) — Add hero 3D Spacecraft + Gold Telemetry Rings! ---
    mats = create_material_library()
    hero_col = bpy.data.collections.new("SplashHero")
    scene.collection.children.link(hero_col)
    build_ship_delta_interceptor(hero_col, mats)

    # Parent ship pieces to an empty so we can pose the spacecraft heroically in 3/4 orbital flight!
    pivot = bpy.data.objects.new("ShipPivot", None)
    hero_col.objects.link(pivot)
    for o in list(hero_col.objects):
        if o is not pivot:
            o.parent = pivot
    pivot.location = (0.0, -2.5, 0.72)
    pivot.scale = (1.35, 1.35, 1.35)
    pivot.rotation_euler = Euler((math.radians(56), math.radians(-22), math.radians(-28)), 'XYZ')

    # Add physical golden orbital telemetry rings framing the vessel cleanly in the center band
    add_ring(hero_col, "TeleRing1", (0.0, -2.1, 0.68), major_r=2.05, minor_r=0.025, segs=64,
             rot=(math.radians(72), math.radians(-18), 0), mat=mats['gold_pin'])
    add_ring(hero_col, "TeleRing2", (0.0, -2.1, 0.68), major_r=2.45, minor_r=0.016, segs=64,
             rot=(math.radians(64), math.radians(24), 0), mat=mats['titanium'])
    # Luminous cold-gas plasma thruster cones trailing behind the ship
    for s in (-1, 1):
        plume = add_cyl(hero_col, f"HeroPlume_{s}", (s * 0.22, -1.68, 0.0), radius=0.04, r2=0.18, depth=1.15,
                        verts=16, rot=(math.radians(90), 0, 0), mat=mats['glow_cyan'], bevel=0.0)
        plume.parent = pivot

    # Add warm key & rim fill on ship
    rim_d = bpy.data.lights.new("HeroRim", type='AREA')
    rim_d.energy = 320.0
    rim_d.color = (1.0, 0.90, 0.72)
    rim_d.size = 5.0
    rim_o = bpy.data.objects.new("HeroRim", rim_d)
    scene.collection.objects.link(rim_o)
    rim_o.location = (-3.5, -5.0, 3.8)
    rim_o.rotation_euler = (Vector((0, -2.5, 0.7)) - rim_o.location).to_track_quat('-Z', 'Y').to_euler()

    scene.render.filepath = os.path.join(BRAND_DIR, "splash_orbital_hero.jpg")
    bpy.ops.render.render(write_still=True)
    print("[HERO BAKE] splash_orbital_hero.jpg (720x1280) OK")


def render_adaptive_app_icon():
    # --- C. ADAPTIVE APP ICON (1024x1024 Master + Foreground Transparent + Background) ---
    scene = clear_scene()
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 1024
    if hasattr(scene.eevee, 'taa_render_samples'):
        scene.eevee.taa_render_samples = 32

    # Sky background (cerulean sunlit orbital horizon)
    world = bpy.data.worlds.new("IconSky")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.1
    ramp.color_ramp.elements[0].color = (0.72, 0.88, 1.0, 1.0)
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (0.06, 0.24, 0.56, 1.0)
    nt.links.new(tc.outputs['Generated'], sep.inputs['Vector'])
    nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 1.15
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])

    setup_orbital_lighting(scene, dark_mode=False)
    mats = create_material_library()

    cam_d = bpy.data.cameras.new("IconCam")
    cam_d.lens = 50.0
    cam_o = bpy.data.objects.new("IconCam", cam_d)
    scene.collection.objects.link(cam_o)
    cam_o.location = (0, -5.6, 1.4)
    cam_o.rotation_euler = Euler((math.radians(76), 0, 0), 'XYZ')
    scene.camera = cam_o

    # Background curved sunlit cloud planet (for background layer + master)
    bg_col = bpy.data.collections.new("IconBG")
    scene.collection.children.link(bg_col)
    mat_earth, _ = create_earth_atmosphere_mats()
    earth = add_sphere(bg_col, "IconEarth", loc=(0.8, 6.5, -10.8), radius=11.4, mat=mat_earth, segs=64)

    # Render pure background layer (for Android Adaptive Icon background!)
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.filepath = os.path.join(BRAND_DIR, "ic_launcher_background.png")
    bpy.ops.render.render(write_still=True)

    # Foreground Hero Orbital Craft + Bright Plasma Thruster Wake + Gold Circuit Ring
    fg_col = bpy.data.collections.new("IconFG")
    scene.collection.children.link(fg_col)
    build_ship_delta_interceptor(fg_col, mats)
    pivot = bpy.data.objects.new("IconPivot", None)
    fg_col.objects.link(pivot)
    for o in list(fg_col.objects):
        if o is not pivot:
            o.parent = pivot
    # Generous 18% Android adaptive safe margin! Pointing upper-right
    pivot.location = (0.06, -0.35, 0.14)
    pivot.scale = (0.94, 0.94, 0.94)
    pivot.rotation_euler = Euler((math.radians(64), math.radians(-18), math.radians(-42)), 'XYZ')

    # Dazzling cyan-white plasma thruster wake streaming lower-left
    for s in (-1, 1):
        p1 = add_cyl(fg_col, f"WakeCore_{s}", (s * 0.22, -1.62, 0.0), radius=0.03, r2=0.17, depth=1.08,
                     verts=16, rot=(math.radians(90), 0, 0), mat=mats['glow_cyan'], bevel=0.0)
        p1.parent = pivot
    # Gold orbital ring emblem around craft
    add_ring(fg_col, "IconGoldRing", (0.0, -0.1, 0.12), major_r=1.32, minor_r=0.045, segs=48,
             rot=(math.radians(76), math.radians(-12), 0), mat=mats['gold_pin'])

    # 1. Master combined square icon (1024x1024)
    scene.render.film_transparent = False
    scene.render.filepath = os.path.join(BRAND_DIR, "app_icon_master.png")
    bpy.ops.render.render(write_still=True)

    # 2. Pure transparent foreground layer (for Android Adaptive Icon foreground!)
    earth.hide_render = True
    scene.render.film_transparent = True
    scene.render.filepath = os.path.join(BRAND_DIR, "ic_launcher_foreground.png")
    bpy.ops.render.render(write_still=True)
    print("[ICON BAKE] Adaptive App Icon (master + fg + bg, 1024x1024) OK")


def stitch_atlases():
    """Pack rendered tiles into tight GPU-friendly texture atlases + generate VFX atlas & icon sizes."""
    from PIL import Image, ImageDraw, ImageFilter
    import numpy as np

    # 1. Pack 80 Avionics Chip Icons -> 8 cols x 10 rows @ 128x128 = 1024x1280
    chip_atlas = Image.new("RGBA", (8 * 128, 10 * 128), (0, 0, 0, 0))
    for i in range(80):
        p = os.path.join(CHIPS_TMP, f"chip_{i:02d}.png")
        if os.path.exists(p):
            tile = Image.open(p).convert("RGBA").resize((128, 128), Image.Resampling.LANCZOS)
            chip_atlas.paste(tile, ((i % 8) * 128, (i // 8) * 128))
    chip_atlas.save(os.path.join(OUT_CHIPS, "atlas_chips.png"), optimize=True)
    print("[ATLAS] atlas_chips.png (1024x1280, 80 modules) OK")

    # 2. Pack 16 Mission Patch Medallions -> 4x4 @ 128x128 = 512x512
    patch_atlas = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    for i in range(16):
        p = os.path.join(PATCH_TMP, f"patch_{i:02d}.png")
        if os.path.exists(p):
            tile = Image.open(p).convert("RGBA").resize((128, 128), Image.Resampling.LANCZOS)
            patch_atlas.paste(tile, ((i % 4) * 128, (i // 4) * 128))
    patch_atlas.save(os.path.join(OUT_CHIPS, "atlas_patches.png"), optimize=True)
    print("[ATLAS] atlas_patches.png (512x512, 16 patches) OK")

    # 3. Synthesize ultra-crisp 512x512 Additive Optical VFX Atlas (4x4 @ 128x128)
    # Row 0: Cold-gas RCS thruster plumes | Row 1: Railgun shock-rings & muzzle flashes
    # Row 2: Electric-gold capacitor arc-flashes | Row 3: Thermal burst rings & shield ripples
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

    # Row 0: Cold-gas RCS thruster puffs (blue-white conical plumes)
    for k in range(4):
        spread = 0.25 + k * 0.07
        plume = np.exp(-((dx / spread) ** 2 + ((dy + 0.1) / 0.55) ** 2)) * np.clip(1.0 - r * 1.15, 0, 1)
        core = np.exp(-(r * (3.5 - k * 0.3)) ** 2)
        place(k, 0, (0.55 + 0.45 * core, 0.88 + 0.12 * core, 1.0), plume * 0.9 + core)

    # Row 1: Railgun shock-rings & hyper-velocity muzzle flashes
    for k in range(4):
        ring_r = 0.38 + k * 0.11
        ring = np.exp(-((r - ring_r) / 0.055) ** 2) * np.clip(1.0 - r, 0, 1)
        star = np.exp(-(np.abs(dx) * 9.0)) * np.exp(-(r * 2.2)) + np.exp(-(np.abs(dy) * 9.0)) * np.exp(-(r * 2.2))
        core = np.exp(-(r * 4.0) ** 2)
        a = np.clip(ring * 0.95 + star * (0.8 if k < 2 else 0.25) + core * (0.9 if k < 2 else 0.2), 0, 1)
        place(k, 1, (0.72 + 0.28 * core, 0.92 + 0.08 * core, 1.0), a)

    # Row 2: Electric-gold capacitor arc-flashes
    for k in range(4):
        rays = (0.5 + 0.5 * np.cos(ang * (6 + k * 2) + k)) ** 4
        burst = (np.exp(-(r * 2.4) ** 2) + rays * np.exp(-(r * 1.8) ** 2) * 0.85) * np.clip(1.0 - r * 1.05, 0, 1)
        core = np.exp(-(r * 4.5) ** 2)
        place(k, 2, (1.0, 0.80 + 0.20 * core, 0.24 + 0.70 * core), burst)

    # Row 3: Thermal orange-amber burst rings & sapphire shield ripples
    for k in range(4):
        ring = np.exp(-((r - (0.52 + k * 0.06)) / 0.075) ** 2) * np.clip(1.0 - r, 0, 1)
        core = np.exp(-(r * 3.0) ** 2) * (0.9 if k < 2 else 0.15)
        if k < 2:
            place(k, 3, (1.0, 0.48 + 0.45 * core, 0.10 + 0.50 * core), ring + core)
        else:
            place(k, 3, (0.28 + 0.6 * core, 0.78 + 0.2 * core, 1.0), ring * 1.1 + core)

    vfx_img = Image.fromarray((np.clip(vfx, 0, 1) * 255).astype(np.uint8), mode="RGBA")
    vfx_img.save(os.path.join(OUT_VFX, "atlas_vfx.png"), optimize=True)
    print("[ATLAS] atlas_vfx.png (512x512, 16 optical VFX) OK")

    # 4. Generate web favicon / icon previews from app_icon_master.png
    master_p = os.path.join(BRAND_DIR, "app_icon_master.png")
    if os.path.exists(master_p):
        im = Image.open(master_p).convert("RGBA")
        im.resize((192, 192), Image.Resampling.LANCZOS).save(os.path.join(BRAND_DIR, "app_icon_192.png"), optimize=True)
        im.resize((512, 512), Image.Resampling.LANCZOS).save(os.path.join(BRAND_DIR, "app_icon_512.png"), optimize=True)
        print("[ICON] Generated 192px & 512px icon derivatives OK")


def main():
    # Step 1: UI Hardware Modules + 80 Chip Icons + 16 Mission Patches
    scene = clear_scene()
    setup_orbital_lighting(scene, dark_mode=False)
    setup_ortho_camera(scene, ortho_scale=2.0, z_height=10.0)
    mats = create_material_library()
    col = bpy.data.collections.new("UITemp")
    scene.collection.children.link(col)

    ui_jobs = [
        ("ui_panel_light", lambda c, m: build_panel_9slice(c, m, False), 256, 256, 2.04),
        ("ui_panel_dark", lambda c, m: build_panel_9slice(c, m, True), 256, 256, 2.04),
        ("ui_meter_light", lambda c, m: build_meter_bezel(c, m, False), 320, 64, 4.02),
        ("ui_meter_dark", lambda c, m: build_meter_bezel(c, m, True), 320, 64, 4.02),
        ("ui_slot_light", lambda c, m: build_circuit_slot(c, m, False), 160, 160, 2.02),
        ("ui_slot_dark", lambda c, m: build_circuit_slot(c, m, True), 160, 160, 2.02),
        ("ui_btn_light", lambda c, m: build_button_plate(c, m, 'light'), 280, 100, 2.82),
        ("ui_btn_orange", lambda c, m: build_button_plate(c, m, 'orange'), 280, 100, 2.82),
        ("ui_btn_dark", lambda c, m: build_button_plate(c, m, 'dark'), 280, 100, 2.82),
        ("ui_rocker_on", lambda c, m: build_rocker_switch(c, m, True), 160, 80, 2.04),
        ("ui_rocker_off", lambda c, m: build_rocker_switch(c, m, False), 160, 80, 2.04),
        ("ui_card_common", lambda c, m: build_pcb_card_frame(c, m, 'common'), 200, 260, 2.66),
        ("ui_card_rare", lambda c, m: build_pcb_card_frame(c, m, 'rare'), 200, 260, 2.66),
        ("ui_card_epic", lambda c, m: build_pcb_card_frame(c, m, 'epic'), 200, 260, 2.66),
        ("ui_card_legendary", lambda c, m: build_pcb_card_frame(c, m, 'legendary'), 200, 260, 2.66),
    ]
    if hasattr(scene.eevee, 'taa_render_samples'):
        scene.eevee.taa_render_samples = 16
    for name, fn, w, h, scale in ui_jobs:
        clear_collection(col)
        fn(col, mats)
        render_ui_asset(scene, col, name, w, h, scale, os.path.join(UI_DIR, f"{name}.png"))

    # Render 80 Distinct 3D Avionics Hardware Icons (128x128 fast studio bake)
    if hasattr(scene.eevee, 'taa_render_samples'):
        scene.eevee.taa_render_samples = 12
    for i in range(80):
        clear_collection(col)
        build_avionics_icon_3d(col, mats, i)
        scene.render.resolution_x = 128
        scene.render.resolution_y = 128
        scene.camera.data.ortho_scale = 2.22
        scene.render.filepath = os.path.join(CHIPS_TMP, f"chip_{i:02d}.png")
        bpy.ops.render.render(write_still=True)
    print("[CHIPS BAKE] 80 distinct 3D avionics hardware icons OK")

    # Render 16 Enameled Geometric Mission Patch Medallions (128x128)
    for i in range(16):
        clear_collection(col)
        build_mission_patch_3d(col, mats, i)
        scene.render.resolution_x = 128
        scene.render.resolution_y = 128
        scene.camera.data.ortho_scale = 2.08
        scene.render.filepath = os.path.join(PATCH_TMP, f"patch_{i:02d}.png")
        bpy.ops.render.render(write_still=True)
    print("[PATCHES BAKE] 16 enameled geometric mission patches OK")

    # Step 2: Daylight Backdrop + Splash 1 Hero Portrait + Adaptive App Icon
    render_daylight_backdrop_and_splash()
    render_adaptive_app_icon()

    # Step 3: Stitch Atlases & VFX using Python Pillow/NumPy (run outside Blender if PIL not in Blender Python)
    try:
        stitch_atlases()
    except ImportError:
        print("[ATLAS] Deferring atlas stitch to system Python 3.12 (PIL)")


if __name__ == "__main__":
    main()
