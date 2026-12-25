"""
Orbital Foundry: Starship Circuit — AAA OVERHAUL Hero, Cockpit Hardware UI & 80-Chip Studio Baker
Uses the new Studio-HDRI + Raytraced EEVEE 5.3 pipeline:
  - ZERO brick textures! Clean CNC-machined anodized satin aluminum & smooth aerospace ceramic panels
  - High-contrast dark-titanium/sapphire PCB substrates for all 80 avionics icons so gold traces,
    ceramic housings, cobalt solar fins & glowing cores POP like luxury industrial hardware
  - Dramatic 3/4 tilted hero 55-part Delta Interceptor transparent foreground renders composited
    with optical plasma bloom over our physically-based ISS Earth horizon for Splash 1 & App Icon!
"""

import os
import sys
import math
import random
import bpy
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
    clear_collection,
)
from bake_sprites import build_ship_delta_interceptor

UI_DIR = r"c:\Orbital Foundry\public\assets\ui"
BRAND_DIR = r"c:\Orbital Foundry\public\assets\brand"
CHIPS_TMP = r"c:\Orbital Foundry\assets_src\blender\chips"
PATCH_TMP = r"c:\Orbital Foundry\assets_src\blender\patches"

for d in (UI_DIR, BRAND_DIR, CHIPS_TMP, PATCH_TMP):
    os.makedirs(d, exist_ok=True)


def render_ui_asset(scene, name, w, h, ortho_w, out_path, samples=24):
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
    scene.view_settings.exposure = -0.10
    if hasattr(scene.eevee, 'taa_render_samples'):
        scene.eevee.taa_render_samples = samples
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    print(f"[AAA UI] {name} ({w}x{h}) OK")


# ==============================================================================
# 1. SLEEK CNC-MACHINED AEROSPACE COCKPIT HARDWARE 9-SLICE MODULES (ZERO BRICKS!)
# ==============================================================================

def build_panel_9slice(col, m, dark=False):
    # Clean satin anodized aluminum / dark gunmetal perimeter bezel + smooth ceramic / obsidian interior
    outer_mat = m['dark_titanium'] if dark else m['titanium']
    rim_line = m['gold_pin'] if dark else m['dark_titanium']
    face_mat = m['carbon'] if dark else m['ceramic']
    trim_mat = m['gold_pin'] if dark else m['orange']
    bolt_mat = m['titanium'] if dark else m['dark_titanium']

    # Outer precision CNC beveled aluminum housing
    add_box(col, "OuterHousing", (0, 0, 0.0), (1.96, 1.96, 0.14), mat=outer_mat, bevel=0.045)
    # Razor dark recessed shadow groove between outer bezel and inner plate
    add_box(col, "ShadowGroove", (0, 0, 0.055), (1.82, 1.82, 0.06), mat=rim_line, bevel=0.02)
    # Smooth satin ceramic / matte obsidian instrument face (clean & distortion-free when 9-sliced!)
    add_box(col, "FacePlate", (0, 0, 0.072), (1.74, 1.74, 0.055), mat=face_mat, bevel=0.015)
    # Sleek aerospace top telemetry bar & bottom gold serial notch
    add_box(col, "TopBar", (0, 0.915, 0.088), (0.52, 0.026, 0.025), mat=trim_mat, bevel=0.004)
    add_box(col, "BotBar", (0, -0.915, 0.088), (0.42, 0.018, 0.02), mat=m['gold_pin'], bevel=0.004)
    # 4 Countersunk CNC hex socket screws
    for sx in (-0.88, 0.88):
        for sy in (-0.88, 0.88):
            add_cyl(col, f"Cup_{sx}_{sy}", (sx, sy, 0.072), radius=0.058, depth=0.025, verts=16, mat=m['carbon'], bevel=0.003)
            add_hex_bolt(col, (sx, sy, 0.088), radius=0.042, height=0.026, mat=bolt_mat)


def build_meter_bezel(col, m, dark=False):
    outer_mat = m['dark_titanium'] if dark else m['titanium']
    add_box(col, "TopRail", (0, 0.34, 0.06), (3.94, 0.11, 0.14), mat=outer_mat, bevel=0.018)
    add_box(col, "BotRail", (0, -0.34, 0.06), (3.94, 0.11, 0.14), mat=outer_mat, bevel=0.018)
    add_box(col, "LeftCap", (-1.89, 0.0, 0.06), (0.16, 0.79, 0.14), mat=outer_mat, bevel=0.018)
    add_box(col, "RightCap", (1.89, 0.0, 0.06), (0.16, 0.79, 0.14), mat=outer_mat, bevel=0.018)
    add_box(col, "DarkWell", (0, 0, -0.02), (3.76, 0.58, 0.04), mat=m['carbon'], bevel=0.0)
    for i in range(-7, 8):
        add_box(col, f"Tick_{i}", (i * 0.22, 0.275, 0.115), (0.016, 0.055, 0.025), mat=m['gold_pin'], bevel=0.002)
    for sx in (-1.89, 1.89):
        for sy in (-0.28, 0.28):
            add_hex_bolt(col, (sx, sy, 0.13), radius=0.04, height=0.022, mat=m['gold_pin'] if dark else m['dark_titanium'])


def build_circuit_slot(col, m, dark=False):
    # Luxury CNC Aerospace Backplane Socket with gleaming 24k gold contact pins & dark precision PCB well!
    frame_mat = m['dark_titanium'] if dark else m['titanium']
    bed_mat = m['carbon'] if dark else m['pcb_teal']
    add_box(col, "OuterWall", (0, 0, 0.0), (1.94, 1.94, 0.14), mat=frame_mat, bevel=0.038)
    add_box(col, "InnerBevel", (0, 0, 0.04), (1.72, 1.72, 0.08), mat=m['dark_titanium'], bevel=0.02)
    add_box(col, "PCBWell", (0, 0, 0.065), (1.58, 1.58, 0.045), mat=bed_mat, bevel=0.012)
    # Fine etched gold micro-traces on socket floor
    add_box(col, "TraceH", (0, 0, 0.09), (1.44, 0.055, 0.015), mat=m['copper'], bevel=0.002)
    add_box(col, "TraceV", (0, 0, 0.09), (0.055, 1.44, 0.015), mat=m['copper'], bevel=0.002)
    add_ring(col, "CenterPadRing", (0, 0, 0.095), major_r=0.14, minor_r=0.022, segs=24, mat=m['gold_pin'])
    # 8 Gleaming 24k Gold-Plated Contact Pins (2 per side N/E/S/W)
    for offset in (-0.19, 0.19):
        add_box(col, f"PinN_{offset}", (offset, 0.85, 0.098), (0.095, 0.22, 0.042), mat=m['gold_pin'], bevel=0.008)
        add_box(col, f"PinS_{offset}", (offset, -0.85, 0.098), (0.095, 0.22, 0.042), mat=m['gold_pin'], bevel=0.008)
        add_box(col, f"PinE_{offset}", (0.85, offset, 0.098), (0.22, 0.095, 0.042), mat=m['gold_pin'], bevel=0.008)
        add_box(col, f"PinW_{offset}", (-0.85, offset, 0.098), (0.22, 0.095, 0.042), mat=m['gold_pin'], bevel=0.008)
    for sx in (-0.84, 0.84):
        for sy in (-0.84, 0.84):
            add_hex_bolt(col, (sx, sy, 0.082), radius=0.038, height=0.025, mat=m['gold_pin'] if dark else m['dark_titanium'])


def build_button_plate(col, m, style='light'):
    if style == 'orange':
        base_m, cap_m, trim_m = m['dark_titanium'], m['orange'], m['gold_pin']
    elif style == 'dark':
        base_m, cap_m, trim_m = m['carbon'], m['dark_titanium'], m['gold_pin']
    else:
        base_m, cap_m, trim_m = m['dark_titanium'], m['ceramic'], m['orange']
    add_box(col, "Housing", (0, 0, 0.0), (2.74, 0.94, 0.12), mat=base_m, bevel=0.036)
    add_box(col, "KeyCap", (0, 0, 0.08), (2.54, 0.76, 0.12), mat=cap_m, bevel=0.032)
    add_box(col, "TopLip", (0, 0.345, 0.145), (1.30, 0.035, 0.02), mat=trim_m, bevel=0.004)
    for sx in (-1.29, 1.29):
        add_hex_bolt(col, (sx, 0, 0.075), radius=0.04, height=0.028, mat=m['gold_pin'] if style != 'light' else m['titanium'])


def build_rocker_switch(col, m, is_on=True):
    add_box(col, "Bezel", (0, 0, 0.0), (1.94, 0.94, 0.14), mat=m['dark_titanium'], bevel=0.038)
    add_box(col, "Well", (0, 0, 0.05), (1.58, 0.64, 0.08), mat=m['carbon'], bevel=0.018)
    tilt = math.radians(-15 if is_on else 15)
    add_box(col, "Rocker", (0.08 if is_on else -0.08, 0, 0.14), (1.36, 0.54, 0.16),
            rot=(0, tilt, 0), mat=m['orange'] if is_on else m['titanium'], bevel=0.022)
    add_box(col, "LedStrip", (0.58 if is_on else -0.58, 0, 0.24), (0.14, 0.36, 0.04),
            mat=m['glow_cyan'] if is_on else m['dark_titanium'], bevel=0.005)
    for sy in (-0.42, 0.42):
        add_box(col, f"Guard_{sy}", (0, sy, 0.14), (1.76, 0.08, 0.12), mat=m['titanium'], bevel=0.014)


def build_pcb_card_frame(col, m, rarity='common'):
    trim_map = {
        'common': m['titanium'],
        'rare': m['solar'],
        'epic': m['orange'],
        'legendary': m['gold_foil'],
    }
    border_mat = trim_map[rarity]
    add_box(col, "CardBody", (0, 0, 0.0), (1.92, 2.52, 0.10), mat=border_mat, bevel=0.038)
    add_box(col, "InnerDark", (0, 0.04, 0.042), (1.78, 2.34, 0.05), mat=m['dark_titanium'], bevel=0.016)
    add_box(col, "InnerCeramic", (0, 0.04, 0.058), (1.70, 2.24, 0.045), mat=m['ceramic'], bevel=0.012)
    for i in range(-4, 5):
        add_box(col, f"EdgePin_{i}", (i * 0.16, -1.24, 0.055), (0.09, 0.15, 0.04), mat=m['gold_pin'], bevel=0.004)
    for sx in (-0.84, 0.84):
        for sy in (-1.12, 1.14):
            add_hex_bolt(col, (sx, sy, 0.068), radius=0.036, height=0.025, mat=m['gold_pin'] if rarity in ('epic', 'legendary') else m['dark_titanium'])


# ==============================================================================
# 2. 80 HIGH-CONTRAST JEWEL-GRADE 3D AVIONICS CHIPS + 16 MISSION PATCHES
# ==============================================================================

def build_avionics_icon_3d(col, m, idx):
    """High-contrast dark-titanium/PCB substrate + gleaming gold/ceramic/cobalt 3D aerospace module."""
    cat = idx // 10
    sub = idx % 10

    # Deep anodized aerospace dark-slate chassis plate so white ceramic, gold foil & glows POP!
    add_box(col, "ChassisRim", (0, 0, -0.18), (2.14, 2.14, 0.12), mat=m['titanium'], bevel=0.04)
    add_box(col, "ChassisBed", (0, 0, -0.11), (1.92, 1.92, 0.08), mat=m['pcb_teal'] if (cat in (3, 4)) else m['dark_titanium'], bevel=0.025)
    for sx in (-0.86, 0.86):
        for sy in (-0.86, 0.86):
            add_hex_bolt(col, (sx, sy, -0.06), radius=0.048, height=0.03, mat=m['gold_pin'] if idx % 3 == 0 else m['titanium'])

    accent_list = [m['orange'], m['gold_foil'], m['solar'], m['copper'], m['sapphire'], m['ceramic']]
    glow_list = [m['glow_gold'], m['glow_cyan'], m['glow_orange'], m['glow_cryo']]
    acc = accent_list[sub % len(accent_list)]
    glw = glow_list[sub % len(glow_list)]

    if cat == 0:
        # Reactor Cores
        sides = [6, 8, 12, 16, 6, 8, 10, 12, 6, 8][sub]
        add_cyl(col, "RBase", (0, 0, 0.02), radius=0.78, depth=0.22, verts=sides, mat=m['gold_foil'] if sub % 2 == 0 else m['ceramic'], bevel=0.022)
        add_ring(col, "RRing", (0, 0, 0.16), major_r=0.56, minor_r=0.075, segs=sides * 2, mat=acc)
        add_cyl(col, "RCore", (0, 0, 0.18), radius=0.28, depth=0.14, verts=20, mat=glw, bevel=0.0)
        spokes = 3 + (sub % 4)
        for i in range(spokes):
            a = i * math.tau / spokes + sub * 0.2
            add_box(col, f"Sp_{i}", (math.cos(a) * 0.58, math.sin(a) * 0.58, 0.18), (0.44, 0.11, 0.11), rot=(0, 0, a), mat=m['titanium'], bevel=0.01)

    elif cat in (1, 2):
        # Weapon Pod Blueprints
        wtype = (cat * 10 + sub) % 4
        if wtype == 0:
            add_box(col, "WBase", (0, -0.35, 0.02), (0.86, 0.72, 0.24), mat=m['ceramic'], bevel=0.022)
            rails = 2 if sub % 3 != 0 else 3
            for r in range(rails):
                rx = (r - (rails - 1) * 0.5) * 0.28
                add_box(col, f"Rail_{r}", (rx, 0.28, 0.08), (0.12, 1.32, 0.18), mat=m['titanium'], bevel=0.012)
            for y in (-0.05, 0.28, 0.60):
                add_box(col, f"Coil_{y}", (0, y, 0.12), (0.76, 0.11, 0.14), mat=m['copper'] if sub % 2 == 0 else m['gold_pin'], bevel=0.008)
            add_box(col, "Beam", (0, 0.35, 0.16), (0.09, 1.12, 0.06), mat=glw, bevel=0.0)
        elif wtype == 1:
            add_cyl(col, "MirrorRim", (0, 0, 0.04), radius=0.76, depth=0.16, verts=6 + (sub % 3) * 2, mat=m['gold_foil'], bevel=0.02)
            add_cyl(col, "Lens", (0, 0, 0.13), radius=0.56, depth=0.08, verts=16, mat=m['sapphire'] if sub % 2 == 0 else m['solar'], bevel=0.01)
            add_cyl(col, "Focus", (0, 0, 0.20), radius=0.17, depth=0.08, verts=20, mat=glw, bevel=0.0)
            for i in range(3):
                a = math.radians(i * 120 + sub * 15)
                add_box(col, f"Strut_{i}", (math.cos(a) * 0.42, math.sin(a) * 0.42, 0.19), (0.58, 0.075, 0.06), rot=(0, 0, a), mat=m['titanium'], bevel=0.006)
        elif wtype == 2:
            add_cyl(col, "Drum", (0, -0.22, 0.02), radius=0.58, depth=0.26, verts=12, mat=acc, bevel=0.02)
            barrels = 2 + (sub % 3)
            for b in range(barrels):
                bx = (b - (barrels - 1) * 0.5) * 0.24
                add_cyl(col, f"Brl_{b}", (bx, 0.45, 0.08), radius=0.085, depth=0.98, verts=12, rot=(math.radians(90), 0, 0), mat=m['titanium'], bevel=0.008)
            add_box(col, "Clamp", (0, 0.42, 0.10), (0.82, 0.18, 0.18), mat=m['ceramic'], bevel=0.014)
        else:
            add_cyl(col, "Gen", (0, -0.25, 0.02), radius=0.52, depth=0.26, verts=8, mat=m['gold_foil'], bevel=0.02)
            for idx_r, y in enumerate((0.18, 0.48, 0.74)):
                add_ring(col, f"Ring_{idx_r}", (0, y, 0.08), major_r=0.40 - idx_r * 0.07, minor_r=0.065, segs=24, rot=(math.radians(90), 0, 0), mat=m['copper'] if idx_r % 2 == 0 else m['titanium'])
            add_cyl(col, "Plasma", (0, 0.42, 0.08), radius=0.15, depth=0.86, rot=(math.radians(90), 0, 0), mat=glw, bevel=0.0)

    elif cat in (3, 4):
        # Gold-Trace Avionics Logic Chips
        add_box(col, "PCB", (0, 0, 0.0), (1.38, 1.38, 0.12), mat=m['carbon'] if sub % 2 == 0 else m['ceramic'], bevel=0.022)
        for i in (-0.42, -0.14, 0.14, 0.42):
            add_box(col, f"PN_{i}", (i, 0.74, 0.03), (0.085, 0.18, 0.05), mat=m['gold_pin'], bevel=0.005)
            add_box(col, f"PS_{i}", (i, -0.74, 0.03), (0.085, 0.18, 0.05), mat=m['gold_pin'], bevel=0.005)
            add_box(col, f"PE_{i}", (0.74, i, 0.03), (0.18, 0.085, 0.05), mat=m['gold_pin'], bevel=0.005)
            add_box(col, f"PW_{i}", (-0.74, i, 0.03), (0.18, 0.085, 0.05), mat=m['gold_pin'], bevel=0.005)
        ltype = sub % 5
        if ltype == 0:
            add_box(col, "BusV", (0, -0.22, 0.10), (0.18, 0.86, 0.07), mat=m['gold_pin'], bevel=0.008)
            add_box(col, "BusH", (0, 0.22, 0.10), (1.12, 0.18, 0.07), mat=m['gold_pin'], bevel=0.008)
            add_cyl(col, "Hub", (0, 0.22, 0.14), radius=0.20, depth=0.10, verts=8, mat=glw, bevel=0.0)
        elif ltype == 1:
            for cx in (-0.38, 0.0, 0.38):
                add_cyl(col, f"Cap_{cx}", (cx, 0, 0.16), radius=0.16, depth=0.26, verts=18, mat=m['gold_foil'] if cx == 0 else m['titanium'], bevel=0.012)
                add_cyl(col, f"CapTop_{cx}", (cx, 0, 0.30), radius=0.095, depth=0.04, verts=16, mat=glw, bevel=0.0)
        elif ltype == 2:
            for cx in (-0.32, 0.32):
                add_cyl(col, f"Amp_{cx}", (cx, 0, 0.14), radius=0.24, depth=0.22, verts=16, mat=m['copper'], bevel=0.014)
            add_box(col, "Bridge", (0, 0, 0.24), (0.82, 0.18, 0.08), mat=m['orange'], bevel=0.01)
            add_box(col, "GlowBar", (0, 0, 0.28), (0.56, 0.07, 0.04), mat=glw, bevel=0.0)
        elif ltype == 3:
            add_ring(col, "Loop", (0, 0, 0.14), major_r=0.44, minor_r=0.095, segs=28, mat=m['gold_pin'])
            add_cyl(col, "RelayCenter", (0, 0, 0.14), radius=0.20, depth=0.14, verts=6, mat=glw, bevel=0.0)
        else:
            add_box(col, "CrysBase", (0, 0, 0.12), (0.76, 0.76, 0.14), rot=(0, 0, math.radians(45)), mat=m['sapphire'], bevel=0.02)
            add_box(col, "CrysCore", (0, 0, 0.20), (0.38, 0.38, 0.08), rot=(0, 0, math.radians(45)), mat=glw, bevel=0.01)

    elif cat == 5:
        if sub % 2 == 0:
            add_box(col, "HSBase", (0, 0, 0.02), (1.36, 1.36, 0.14), mat=m['titanium'], bevel=0.02)
            for i in range(-3, 4):
                add_box(col, f"Fin_{i}", (i * 0.19, 0, 0.20), (0.068, 1.24, 0.24), mat=m['ceramic'] if i % 2 == 0 else m['titanium'], bevel=0.008)
            add_box(col, "CryoPipe", (0, 0, 0.24), (1.38, 0.15, 0.12), mat=m['glow_cryo'], bevel=0.01)
        else:
            add_cyl(col, "ShBase", (0, 0, 0.02), radius=0.72, depth=0.18, verts=8, mat=m['titanium'], bevel=0.02)
            add_ring(col, "ShCoil", (0, 0, 0.16), major_r=0.56, minor_r=0.085, segs=28, mat=m['gold_pin'])
            add_sphere(col, "ShDome", (0, 0, 0.16), radius=0.38, scale=(1, 1, 0.6), mat=m['sapphire'])
            add_cyl(col, "ShGlow", (0, 0, 0.36), radius=0.15, depth=0.05, verts=16, mat=m['glow_cyan'], bevel=0.0)

    elif cat == 6:
        if sub < 5:
            add_cyl(col, "SatCore", (0, 0, 0.08), radius=0.38, depth=0.28, verts=6 + (sub % 2) * 2, mat=m['gold_foil'], bevel=0.02)
            for s in (-1, 1):
                add_solar_wing_assembly(col, f"IcWing_{s}", (s * 0.66, 0, 0.08), 0.54, 0.56 + (sub % 3) * 0.10, 0.0, m, s)
            add_cyl(col, "Dish", (0, 0.12, 0.24), radius=0.20, depth=0.08, verts=18, mat=m['ceramic'], bevel=0.01)
            add_cyl(col, "Tip", (0, 0.12, 0.29), radius=0.08, depth=0.04, verts=14, mat=glw, bevel=0.0)
        else:
            if sub % 2 == 0:
                add_cyl(col, "HexArmor", (0, 0, 0.06), radius=0.76, depth=0.22, verts=6, mat=m['ceramic'], bevel=0.028)
                add_cyl(col, "HexInset", (0, 0, 0.18), radius=0.50, depth=0.08, verts=6, mat=acc, bevel=0.014)
                add_box(col, "Rib", (0, 0, 0.23), (0.96, 0.13, 0.05), mat=m['titanium'], bevel=0.008)
            else:
                add_cyl(col, "Tank", (0, 0.16, 0.10), radius=0.44, depth=0.26, verts=18, mat=m['gold_foil'], bevel=0.02)
                for sx in (-0.34, 0.34):
                    add_cyl(col, f"Noz_{sx}", (sx, -0.44, 0.08), radius=0.18, r2=0.11, depth=0.48, rot=(math.radians(90), 0, 0), mat=m['titanium'], bevel=0.01)
                    add_cyl(col, f"Jet_{sx}", (sx, -0.70, 0.08), radius=0.11, depth=0.06, rot=(math.radians(90), 0, 0), mat=m['glow_cyan'], bevel=0.0)

    else:
        rtype = sub % 5
        if rtype == 0:
            add_ring(col, "G1", (0, 0, 0.10), major_r=0.72, minor_r=0.08, segs=36, mat=m['titanium'])
            add_ring(col, "G2", (0, 0, 0.14), major_r=0.48, minor_r=0.07, segs=32, rot=(0.45, 0.35, 0), mat=m['gold_pin'])
            add_sphere(col, "GCore", (0, 0, 0.14), radius=0.20, mat=glw)
        elif rtype == 1:
            add_cyl(col, "Base", (0, 0, 0.02), radius=0.64, depth=0.16, verts=8, mat=m['titanium'], bevel=0.02)
            add_cyl(col, "Prism", (0, 0, 0.20), radius=0.46, depth=0.22, verts=3, mat=m['sapphire'], bevel=0.02)
            add_cyl(col, "Dot", (0, 0, 0.32), radius=0.12, depth=0.05, verts=14, mat=glw, bevel=0.0)
        elif rtype == 2:
            add_box(col, "Cavity", (0, 0, 0.08), (1.16, 0.86, 0.24), mat=m['gold_foil'], bevel=0.028)
            add_cyl(col, "Dial", (0, 0, 0.22), radius=0.30, depth=0.08, verts=24, mat=m['ceramic'], bevel=0.01)
            add_box(col, "Hand", (0.08, 0.06, 0.27), (0.24, 0.05, 0.03), rot=(0, 0, 0.6), mat=m['orange'], bevel=0.004)
        elif rtype == 3:
            add_cyl(col, "Dish", (0, 0, 0.08), radius=0.74, depth=0.14, verts=28, mat=m['ceramic'], bevel=0.02)
            add_ring(col, "Rim", (0, 0, 0.16), major_r=0.72, minor_r=0.06, segs=36, mat=m['orange'])
            add_cyl(col, "Receiver", (0, 0, 0.26), radius=0.14, depth=0.18, verts=14, mat=m['gold_pin'], bevel=0.01)
        else:
            add_cyl(col, "Ring", (0, 0, 0.06), radius=0.68, depth=0.14, verts=6, mat=m['ceramic'], bevel=0.02)
            add_prism(col, "Needle", [(0, 0.56), (0.16, 0), (0, -0.56), (-0.16, 0)], thickness=0.12, z_center=0.18, mat=m['orange'], bevel=0.012)
            add_cyl(col, "Pin", (0, 0, 0.26), radius=0.12, depth=0.06, verts=18, mat=m['gold_pin'], bevel=0.008)


def build_mission_patch_3d(col, m, idx):
    shapes = [6, 8, 28, 6, 8, 28, 6, 8, 28, 6, 8, 28, 6, 8, 28, 8]
    verts = shapes[idx]
    ring_mats = [m['gold_pin'], m['orange'], m['titanium'], m['gold_foil']]
    base_mats = [m['solar'], m['dark_titanium'], m['ceramic'], m['pcb_teal']]

    add_cyl(col, "Rim", (0, 0, 0), radius=0.92, depth=0.14, verts=verts, mat=ring_mats[idx % 4], bevel=0.024)
    add_cyl(col, "Enamel", (0, 0, 0.06), radius=0.78, depth=0.08, verts=verts, mat=base_mats[(idx // 2) % 4], bevel=0.014)

    motif = idx % 8
    if motif == 0:
        add_cyl(col, "Orb", (0, 0, 0.12), radius=0.28, depth=0.06, verts=24, mat=m['ceramic'], bevel=0.01)
        add_ring(col, "Orbit1", (0, 0, 0.14), major_r=0.52, minor_r=0.04, segs=36, rot=(0.55, 0.25, 0.4), mat=m['gold_pin'])
    elif motif == 1:
        add_prism(col, "Delta", [(0, 0.52), (0.42, -0.34), (0, -0.18), (-0.42, -0.34)], thickness=0.10, z_center=0.14, mat=m['ceramic'], bevel=0.012)
        add_cyl(col, "Plume", (0, -0.38, 0.12), radius=0.11, depth=0.05, verts=14, mat=m['orange'], bevel=0.0)
    elif motif == 2:
        add_box(col, "Trunk", (0, -0.12, 0.13), (0.12, 0.72, 0.06), mat=m['gold_pin'], bevel=0.008)
        for s in (-1, 1):
            add_box(col, f"Br_{s}", (s * 0.26, 0.18, 0.13), (0.46, 0.10, 0.06), rot=(0, 0, s * 0.5), mat=m['gold_pin'], bevel=0.008)
            add_cyl(col, f"Node_{s}", (s * 0.42, 0.34, 0.14), radius=0.11, depth=0.06, verts=8, mat=m['orange'], bevel=0.008)
        add_cyl(col, "Root", (0, -0.42, 0.14), radius=0.14, depth=0.06, verts=8, mat=m['glow_cyan'], bevel=0.0)
    elif motif == 3:
        add_cyl(col, "Body", (0, 0, 0.14), radius=0.20, depth=0.08, verts=6, mat=m['gold_foil'], bevel=0.01)
        for s in (-1, 1):
            add_box(col, f"W_{s}", (s * 0.44, 0, 0.13), (0.34, 0.28, 0.05), mat=m['ceramic'], bevel=0.008)
    elif motif == 4:
        add_ring(col, "Gear", (0, 0, 0.13), major_r=0.38, minor_r=0.09, segs=28, mat=m['titanium'])
        for i in range(8):
            a = i * math.tau / 8
            add_box(col, f"T_{i}", (math.cos(a) * 0.50, math.sin(a) * 0.50, 0.13), (0.16, 0.12, 0.08), rot=(0, 0, a), mat=m['gold_pin'], bevel=0.008)
    elif motif == 5:
        for r, mt in ((0.52, m['gold_pin']), (0.34, m['ceramic']), (0.16, m['orange'])):
            add_ring(col, f"R_{r}", (0, 0, 0.13), major_r=r, minor_r=0.04, segs=32, mat=mt)
    elif motif == 6:
        for i in range(6):
            a = i * math.tau / 6
            add_cyl(col, f"H_{i}", (math.cos(a) * 0.36, math.sin(a) * 0.36, 0.13), radius=0.15, depth=0.07, verts=6, mat=m['ceramic'] if i % 2 == 0 else m['gold_pin'], bevel=0.008)
        add_cyl(col, "HC", (0, 0, 0.15), radius=0.16, depth=0.08, verts=6, mat=m['orange'], bevel=0.008)
    else:
        for s in (-1, 1):
            add_box(col, f"RL_{s}", (s * 0.20, 0.04, 0.13), (0.14, 0.86, 0.07), mat=m['ceramic'], bevel=0.01)
        add_box(col, "Spark", (0, 0.08, 0.15), (0.12, 0.72, 0.05), mat=m['glow_gold'], bevel=0.0)


# ==============================================================================
# 3. HERO 3/4 TRANSPARENT SPACECRAFT RENDERS (FOR SPLASH 1 & ADAPTIVE APP ICON)
# ==============================================================================

def render_hero_transparent_vessels():
    scene = clear_scene(raytrace=True, samples=48)
    setup_orbital_studio_hdri(scene, dark_mode=False)
    mats = create_material_library()

    hero_col = bpy.data.collections.new("HeroShip")
    scene.collection.children.link(hero_col)
    build_ship_delta_interceptor(hero_col, mats)

    pivot = bpy.data.objects.new("HeroPivot", None)
    hero_col.objects.link(pivot)
    for o in list(hero_col.objects):
        if o is not pivot:
            o.parent = pivot

    cam_d = bpy.data.cameras.new("HeroCam")
    cam_d.lens = 52.0
    cam_o = bpy.data.objects.new("HeroCam", cam_d)
    scene.collection.objects.link(cam_o)
    cam_o.location = (0, -5.6, 1.35)
    cam_o.rotation_euler = Euler((math.radians(76), 0, 0), 'XYZ')
    scene.camera = cam_o

    # 1. Adaptive Icon Foreground (1024x1024 transparent, crisp 18% Android adaptive safe margin!)
    pivot.location = (0.04, -0.25, 0.08)
    pivot.scale = (0.86, 0.86, 0.86)
    pivot.rotation_euler = Euler((math.radians(58), math.radians(-18), math.radians(-38)), 'XYZ')
    icon_ring = add_ring(hero_col, "IconGoldRing", (0.0, -0.10, 0.08), major_r=1.34, minor_r=0.036, segs=64,
                         rot=(math.radians(76), math.radians(-12), 0), mat=mats['gold_pin'])
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 1024
    scene.render.film_transparent = True
    scene.render.filepath = r"c:\Orbital Foundry\assets_src\blender\icon_fg_raw.png"
    bpy.ops.render.render(write_still=True)
    print("[AAA HERO] icon_fg_raw.png (1024x1024 transparent) OK")

    # 2. Splash 1 Hero Foreground (900x1600 transparent, dramatic 3/4 orbital flight pose!)
    bpy.data.objects.remove(icon_ring, do_unlink=True)
    pivot.location = (0.0, -0.8, 0.15)
    pivot.scale = (0.98, 0.98, 0.98)
    pivot.rotation_euler = Euler((math.radians(54), math.radians(-22), math.radians(-26)), 'XYZ')
    add_ring(hero_col, "SplashGoldRing", (0.0, -0.5, 0.18), major_r=1.68, minor_r=0.022, segs=72,
             rot=(math.radians(72), math.radians(-16), 0), mat=mats['gold_pin'])
    add_ring(hero_col, "SplashTitRing", (0.0, -0.5, 0.18), major_r=2.02, minor_r=0.014, segs=72,
             rot=(math.radians(64), math.radians(24), 0), mat=mats['titanium'])
    scene.render.resolution_x = 900
    scene.render.resolution_y = 1600
    scene.render.filepath = r"c:\Orbital Foundry\assets_src\blender\splash_hero_fg.png"
    bpy.ops.render.render(write_still=True)
    print("[AAA HERO] splash_hero_fg.png (900x1600 transparent) OK")


def main():
    scene = clear_scene(raytrace=True, samples=24)
    setup_orbital_studio_hdri(scene, dark_mode=False)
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
    for name, fn, w, h, scale in ui_jobs:
        clear_collection(col)
        fn(col, mats)
        render_ui_asset(scene, name, w, h, scale, os.path.join(UI_DIR, f"{name}.png"), samples=24)

    # 80 High-Contrast Jewel-Grade 3D Avionics Chip Icons
    if hasattr(scene.eevee, 'taa_render_samples'):
        scene.eevee.taa_render_samples = 16
    for i in range(80):
        clear_collection(col)
        build_avionics_icon_3d(col, mats, i)
        scene.render.resolution_x = 128
        scene.render.resolution_y = 128
        scene.camera.data.ortho_scale = 2.20
        scene.render.filepath = os.path.join(CHIPS_TMP, f"chip_{i:02d}.png")
        bpy.ops.render.render(write_still=True)
    print("[AAA CHIPS] 80 studio-HDRI 3D avionics icons OK")

    # 16 Enameled Metallic Mission Patches
    for i in range(16):
        clear_collection(col)
        build_mission_patch_3d(col, mats, i)
        scene.render.resolution_x = 128
        scene.render.resolution_y = 128
        scene.camera.data.ortho_scale = 2.08
        scene.render.filepath = os.path.join(PATCH_TMP, f"patch_{i:02d}.png")
        bpy.ops.render.render(write_still=True)
    print("[AAA PATCHES] 16 enameled metallic mission patches OK")

    # Hero transparent spacecraft renders for Splash 1 & Adaptive App Icon
    render_hero_transparent_vessels()


if __name__ == "__main__":
    main()
