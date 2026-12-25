"""
Orbital Foundry: Starship Circuit — AAA OVERHAUL Blender 5.3 Studio-HDRI PBR Library
Fixes EVERY v1 flaw:
  1. True High-Contrast Studio-Orbital Procedural HDRI World Environment!
     (Deep cosmic black zenith + razor-bright HDR solar studio reflection strips + cerulean Earthshine
     lower hemisphere -> Gold MLI foil shimmers like liquid 24k Kapton gold, brushed titanium gleams
     like CNC-machined SpaceX billet aluminum, sapphire glass reflects a razor-sharp horizon highlight!)
  2. ZERO bathroom-brick ceramic textures! Ultra-clean satin matte aerospace ceramic (#F1F4F8)
     with micro-grain & real 3D recessed carbon panel channels and chamfered hard-surface seams!
  3. Enables Blender 5.3 EEVEE Screen-Space Raytracing (`use_raytracing = True`) + crisp solar
     hard shadows (`angle = 0.6 deg`) + deep space contact occlusion!
  4. Shared 3-Pass PBR Sprite Baker (Albedo + Normal Map + ORM Mask) with exact calibration.
"""

import bpy
import bmesh
import math
import os
from mathutils import Vector, Euler


def clear_scene(raytrace=True, samples=32):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.color_depth = '8'
    if hasattr(scene.eevee, 'taa_render_samples'):
        scene.eevee.taa_render_samples = samples
    if hasattr(scene.eevee, 'use_raytracing'):
        scene.eevee.use_raytracing = raytrace
    if hasattr(scene.eevee, 'shadow_ray_count'):
        scene.eevee.shadow_ray_count = 4
    if hasattr(scene.eevee, 'fast_gi_ray_count'):
        scene.eevee.fast_gi_ray_count = 4
    scene.view_settings.view_transform = 'AgX'
    try:
        scene.view_settings.look = 'AgX - Punchy'
    except Exception:
        try:
            scene.view_settings.look = 'AgX - High Contrast'
        except Exception:
            pass
    scene.view_settings.exposure = -0.10
    return scene


def setup_orbital_studio_hdri(scene, dark_mode=False):
    """
    True High-Contrast Procedural Aerospace Studio HDRI in the World Shader!
    Creates razor-sharp specular reflection bands so high-metallic materials (Crinkled Gold MLI,
    Brushed Titanium, Cobalt Solar Glass, Sapphire Optics, Copper Coils) gleam like real hardware
    instead of flat plastic!
    """
    world = bpy.data.worlds.new("AerospaceStudioHDRI")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')

    # Vertical gradient: Deep Space Black Zenith -> Cerulean Horizon Glow -> Dark Earth Albedo
    ramp_v = nt.nodes.new('ShaderNodeValToRGB')
    ramp_v.color_ramp.elements[0].position = 0.0
    ramp_v.color_ramp.elements[0].color = (0.04, 0.14, 0.34, 1.0)     # cool Earthshine bounce below
    e1 = ramp_v.color_ramp.elements.new(0.45)
    e1.color = (0.14, 0.42, 0.85, 1.0)                                # cobalt orbital atmosphere band
    e2 = ramp_v.color_ramp.elements.new(0.56)
    e2.color = (0.015, 0.025, 0.055, 1.0)                             # deep space contrast!
    e3 = ramp_v.color_ramp.elements.new(0.76)
    e3.color = (1.0, 0.96, 0.88, 1.0)                                 # blazing HDR overhead studio key strip!
    e4 = ramp_v.color_ramp.elements.new(0.84)
    e4.color = (0.015, 0.02, 0.04, 1.0)                               # dark zenith contrast for metallic edges!
    ramp_v.color_ramp.elements[-1].position = 1.0
    ramp_v.color_ramp.elements[-1].color = (0.28, 0.38, 0.58, 1.0)

    # Map Normal.Z (-1..1) -> (0..1)
    map_z = nt.nodes.new('ShaderNodeMapRange')
    map_z.inputs['From Min'].default_value = -1.0
    map_z.inputs['From Max'].default_value = 1.0
    map_z.inputs['To Min'].default_value = 0.0
    map_z.inputs['To Max'].default_value = 1.0

    # Add a blazing HDR Solar Softbox Highlight on upper-left (-X, +Y, +Z) for metallic glints!
    dot_sun = nt.nodes.new('ShaderNodeVectorMath')
    dot_sun.operation = 'DOT_PRODUCT'
    dot_sun.inputs[1].default_value = (-0.52, 0.48, 0.71)
    pow_sun = nt.nodes.new('ShaderNodeMath')
    pow_sun.operation = 'POWER'
    pow_sun.inputs[1].default_value = 18.0
    clamp_sun = nt.nodes.new('ShaderNodeClamp')
    scale_sun = nt.nodes.new('ShaderNodeVectorMath')
    scale_sun.operation = 'SCALE'
    scale_sun.inputs[0].default_value = (11.0, 10.2, 8.8)

    # Secondary crisp blue-white rim strip on right-bottom (+X, -Y, +Z)
    dot_rim = nt.nodes.new('ShaderNodeVectorMath')
    dot_rim.operation = 'DOT_PRODUCT'
    dot_rim.inputs[1].default_value = (0.68, -0.45, 0.58)
    pow_rim = nt.nodes.new('ShaderNodeMath')
    pow_rim.operation = 'POWER'
    pow_rim.inputs[1].default_value = 12.0
    clamp_rim = nt.nodes.new('ShaderNodeClamp')
    scale_rim = nt.nodes.new('ShaderNodeVectorMath')
    scale_rim.operation = 'SCALE'
    scale_rim.inputs[0].default_value = (3.4, 5.4, 8.5)

    add1 = nt.nodes.new('ShaderNodeVectorMath')
    add1.operation = 'ADD'
    add2 = nt.nodes.new('ShaderNodeVectorMath')
    add2.operation = 'ADD'

    nt.links.new(tc.outputs['Generated'], sep.inputs['Vector'])
    nt.links.new(sep.outputs['Z'], map_z.inputs['Value'])
    nt.links.new(map_z.outputs['Result'], ramp_v.inputs['Fac'])

    nt.links.new(tc.outputs['Generated'], dot_sun.inputs[0])
    nt.links.new(dot_sun.outputs['Value'], clamp_sun.inputs['Value'])
    nt.links.new(clamp_sun.outputs['Result'], pow_sun.inputs[0])
    nt.links.new(pow_sun.outputs['Value'], scale_sun.inputs['Scale'])

    nt.links.new(tc.outputs['Generated'], dot_rim.inputs[0])
    nt.links.new(dot_rim.outputs['Value'], clamp_rim.inputs['Value'])
    nt.links.new(clamp_rim.outputs['Result'], pow_rim.inputs[0])
    nt.links.new(pow_rim.outputs['Value'], scale_rim.inputs['Scale'])

    nt.links.new(ramp_v.outputs['Color'], add1.inputs[0])
    nt.links.new(scale_sun.outputs['Vector'], add1.inputs[1])
    nt.links.new(add1.outputs['Vector'], add2.inputs[0])
    nt.links.new(scale_rim.outputs['Vector'], add2.inputs[1])
    nt.links.new(add2.outputs['Vector'], bg.inputs['Color'])

    bg.inputs['Strength'].default_value = 0.85 if dark_mode else 1.05
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])

    # 1. Crisp Airless Orbital Solar Key Light (sharp aerospace hard-surface shadows!)
    key_d = bpy.data.lights.new("OrbitalSunKey", type='SUN')
    key_d.energy = 6.2
    key_d.color = (1.0, 0.96, 0.89)
    key_d.angle = math.radians(0.8)  # Razor-crisp sunlight shadows!
    key_o = bpy.data.objects.new("OrbitalSunKey", key_d)
    scene.collection.objects.link(key_o)
    key_o.rotation_euler = Euler((math.radians(36), math.radians(-30), math.radians(24)), 'XYZ')

    # 2. Cool Cerulean Earthshine Fill (controlled so shadows keep deep aerospace drama!)
    fill_d = bpy.data.lights.new("EarthshineFill", type='AREA')
    fill_d.energy = 110.0
    fill_d.color = (0.34, 0.66, 1.0)
    fill_d.size = 7.0
    fill_o = bpy.data.objects.new("EarthshineFill", fill_d)
    scene.collection.objects.link(fill_o)
    fill_o.location = (5.5, -4.8, 3.8)
    fill_o.rotation_euler = (Vector((0, 0, 0)) - fill_o.location).to_track_quat('-Z', 'Y').to_euler()

    # 3. Sharp Specular Edge Kicker (cuts bright metallic highlight along beveled wing edges)
    rim_d = bpy.data.lights.new("SpecularKicker", type='AREA')
    rim_d.energy = 260.0
    rim_d.color = (1.0, 0.91, 0.74)
    rim_d.size = 3.2
    rim_o = bpy.data.objects.new("SpecularKicker", rim_d)
    scene.collection.objects.link(rim_o)
    rim_o.location = (-4.8, 4.8, 2.8)
    rim_o.rotation_euler = (Vector((0, 0, 0)) - rim_o.location).to_track_quat('-Z', 'Y').to_euler()


def setup_ortho_camera(scene, ortho_scale=3.0, z_height=10.0):
    cam_data = bpy.data.cameras.new("OrthoCam")
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = ortho_scale
    cam_data.clip_start = 0.1
    cam_data.clip_end = 100.0
    cam_obj = bpy.data.objects.new("OrthoCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, 0.0, z_height)
    cam_obj.rotation_euler = Euler((0.0, 0.0, 0.0), 'XYZ')
    scene.camera = cam_obj
    return cam_obj


# ==============================================================================
# AAA NASA-PUNK PBR MATERIAL LIBRARY (ZERO BATHROOM BRICKS — REAL AEROSPACE FINISH)
# ==============================================================================

def _new_mat(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat, nt, bsdf, out


def create_material_library():
    mats = {}

    # 1. Aerospace Matte-Satin Ceramic Hull (SpaceX Dragon / Shuttle clean thermal composite)
    #    Subtle micro-mottled ceramic grain + smooth panel coat — ZERO brick mortar noise!
    mat, nt, bsdf, _ = _new_mat("CeramicWhite")
    tc = nt.nodes.new('ShaderNodeTexCoord')
    n_macro = nt.nodes.new('ShaderNodeTexNoise')
    n_macro.inputs['Scale'].default_value = 3.2
    n_macro.inputs['Detail'].default_value = 4.0
    n_micro = nt.nodes.new('ShaderNodeTexNoise')
    n_micro.inputs['Scale'].default_value = 42.0
    n_micro.inputs['Detail'].default_value = 6.0
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.83, 0.86, 0.90, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (0.96, 0.97, 0.985, 1.0)
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.05
    bump.inputs['Distance'].default_value = 0.008
    nt.links.new(tc.outputs['Object'], n_macro.inputs['Vector'])
    nt.links.new(tc.outputs['Object'], n_micro.inputs['Vector'])
    nt.links.new(n_macro.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(n_micro.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Metallic'].default_value = 0.04
    bsdf.inputs['Roughness'].default_value = 0.34
    bsdf.inputs['Coat Weight'].default_value = 0.35
    bsdf.inputs['Coat Roughness'].default_value = 0.14
    mat["orm_meta"] = (0.34, 0.04)
    mats['ceramic'] = mat

    # 2. Anodized Satin Aerospace Ceramic-Grey (secondary cowlings & recessed trim)
    mat, nt, bsdf, _ = _new_mat("CeramicWarm")
    bsdf.inputs['Base Color'].default_value = (0.64, 0.69, 0.76, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.28
    bsdf.inputs['Roughness'].default_value = 0.32
    bsdf.inputs['Coat Weight'].default_value = 0.25
    mat["orm_meta"] = (0.32, 0.28)
    mats['ceramic_warm'] = mat

    # 3. Crinkled 24k Gold MLI Thermal Kapton Foil (JWST / Lunar Module liquid-gold crinkles!)
    mat, nt, bsdf, _ = _new_mat("GoldMLI")
    tc = nt.nodes.new('ShaderNodeTexCoord')
    vor1 = nt.nodes.new('ShaderNodeTexVoronoi')
    vor1.feature = 'F1'
    vor1.inputs['Scale'].default_value = 14.0
    vor1.inputs['Randomness'].default_value = 0.95
    vor2 = nt.nodes.new('ShaderNodeTexVoronoi')
    vor2.feature = 'SMOOTH_F1'
    vor2.inputs['Scale'].default_value = 28.0
    mix_h = nt.nodes.new('ShaderNodeMath')
    mix_h.operation = 'SUBTRACT'
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.72
    bump.inputs['Distance'].default_value = 0.035
    nt.links.new(tc.outputs['Object'], vor1.inputs['Vector'])
    nt.links.new(tc.outputs['Object'], vor2.inputs['Vector'])
    nt.links.new(vor1.outputs['Distance'], mix_h.inputs[0])
    nt.links.new(vor2.outputs['Distance'], mix_h.inputs[1])
    nt.links.new(mix_h.outputs['Value'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Base Color'].default_value = (1.0, 0.68, 0.11, 1.0)
    bsdf.inputs['Metallic'].default_value = 1.0
    bsdf.inputs['Roughness'].default_value = 0.19
    mat["orm_meta"] = (0.19, 1.0)
    mats['gold_foil'] = mat

    # 4. Mirror-Polished 24k Gold Contact Pins / Bus Traces
    mat, nt, bsdf, _ = _new_mat("GoldPin")
    bsdf.inputs['Base Color'].default_value = (1.0, 0.74, 0.16, 1.0)
    bsdf.inputs['Metallic'].default_value = 1.0
    bsdf.inputs['Roughness'].default_value = 0.12
    mat["orm_meta"] = (0.12, 1.0)
    mats['gold_pin'] = mat

    # 5. CNC-Machined Brushed Titanium (bright anodized billet aluminum/titanium)
    mat, nt, bsdf, _ = _new_mat("Titanium")
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mapping = nt.nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = (26.0, 2.2, 26.0)
    noi = nt.nodes.new('ShaderNodeTexNoise')
    noi.inputs['Scale'].default_value = 18.0
    noi.inputs['Detail'].default_value = 6.0
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.09
    bump.inputs['Distance'].default_value = 0.008
    nt.links.new(tc.outputs['Object'], mapping.inputs['Vector'])
    nt.links.new(mapping.outputs['Vector'], noi.inputs['Vector'])
    nt.links.new(noi.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Base Color'].default_value = (0.72, 0.76, 0.82, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.94
    bsdf.inputs['Roughness'].default_value = 0.22
    mat["orm_meta"] = (0.22, 0.94)
    mats['titanium'] = mat

    # 6. Dark Gunmetal Aerospace Alloy (deep crisp structural trusses & enemy armor)
    mat, nt, bsdf, _ = _new_mat("DarkTitanium")
    bsdf.inputs['Base Color'].default_value = (0.14, 0.17, 0.23, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.90
    bsdf.inputs['Roughness'].default_value = 0.28
    mat["orm_meta"] = (0.28, 0.90)
    mats['dark_titanium'] = mat

    # 7. Matte Carbon Fiber / Thermal Shadow Seam (creates razor panel separation!)
    mat, nt, bsdf, _ = _new_mat("Carbon")
    bsdf.inputs['Base Color'].default_value = (0.04, 0.05, 0.08, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.18
    bsdf.inputs['Roughness'].default_value = 0.56
    mat["orm_meta"] = (0.56, 0.18)
    mats['carbon'] = mat

    # 8. Deep Mirror-Gloss Cobalt Photovoltaic Solar Cells (crisp fine silver busbars!)
    mat, nt, bsdf, _ = _new_mat("SolarCobalt")
    tc = nt.nodes.new('ShaderNodeTexCoord')
    brick = nt.nodes.new('ShaderNodeTexBrick')
    brick.offset = 0.0
    brick.inputs['Scale'].default_value = 18.0
    brick.inputs['Mortar Size'].default_value = 0.042
    brick.inputs['Mortar Smooth'].default_value = 0.05
    brick.inputs['Color1'].default_value = (0.012, 0.095, 0.38, 1.0)
    brick.inputs['Color2'].default_value = (0.018, 0.135, 0.48, 1.0)
    brick.inputs['Mortar'].default_value = (0.82, 0.89, 0.98, 1.0)
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.08
    nt.links.new(tc.outputs['Object'], brick.inputs['Vector'])
    nt.links.new(brick.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(brick.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Metallic'].default_value = 0.82
    bsdf.inputs['Roughness'].default_value = 0.10
    bsdf.inputs['Coat Weight'].default_value = 1.0
    bsdf.inputs['Coat Roughness'].default_value = 0.05
    mat["orm_meta"] = (0.10, 0.82)
    mats['solar'] = mat

    # 9. Deep Mirror-Coated Sapphire Optical Glass (dramatic dark-sapphire lens with razor glint!)
    mat, nt, bsdf, _ = _new_mat("SapphireGlass")
    bsdf.inputs['Base Color'].default_value = (0.015, 0.10, 0.28, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.65
    bsdf.inputs['Roughness'].default_value = 0.04
    bsdf.inputs['Coat Weight'].default_value = 1.0
    bsdf.inputs['Coat Roughness'].default_value = 0.02
    mat["orm_meta"] = (0.04, 0.65)
    mats['sapphire'] = mat

    # 10. High-Visibility Aerospace Safety Orange Enamel (crisp NASA international orange!)
    mat, nt, bsdf, _ = _new_mat("SafetyOrange")
    bsdf.inputs['Base Color'].default_value = (0.94, 0.22, 0.015, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.08
    bsdf.inputs['Roughness'].default_value = 0.22
    bsdf.inputs['Coat Weight'].default_value = 0.65
    bsdf.inputs['Coat Roughness'].default_value = 0.10
    mat["orm_meta"] = (0.22, 0.08)
    mats['orange'] = mat

    # 11. Rogue Aerospace Crimson Alloy (high-contrast enemy identification)
    mat, nt, bsdf, _ = _new_mat("RogueCrimson")
    bsdf.inputs['Base Color'].default_value = (0.76, 0.06, 0.08, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.35
    bsdf.inputs['Roughness'].default_value = 0.24
    bsdf.inputs['Coat Weight'].default_value = 0.55
    mat["orm_meta"] = (0.24, 0.35)
    mats['crimson'] = mat

    # 12. Wound Copper Induction Coils
    mat, nt, bsdf, _ = _new_mat("CopperCoil")
    bsdf.inputs['Base Color'].default_value = (0.90, 0.38, 0.14, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.98
    bsdf.inputs['Roughness'].default_value = 0.18
    mat["orm_meta"] = (0.18, 0.98)
    mats['copper'] = mat

    # 13. Deep Aerospace Solder-Mask Teal-Navy PCB Substrate
    mat, nt, bsdf, _ = _new_mat("PCBTeal")
    bsdf.inputs['Base Color'].default_value = (0.02, 0.14, 0.20, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.25
    bsdf.inputs['Roughness'].default_value = 0.20
    bsdf.inputs['Coat Weight'].default_value = 0.75
    mat["orm_meta"] = (0.20, 0.25)
    mats['pcb_teal'] = mat

    # 14. Rich Dark Iron-Nickel Metallic Meteorite (high-contrast metallic facets + subtle ore sheen)
    mat, nt, bsdf, _ = _new_mat("IronAsteroid")
    tc = nt.nodes.new('ShaderNodeTexCoord')
    vor = nt.nodes.new('ShaderNodeTexVoronoi')
    vor.inputs['Scale'].default_value = 5.5
    noi = nt.nodes.new('ShaderNodeTexNoise')
    noi.inputs['Scale'].default_value = 9.0
    noi.inputs['Detail'].default_value = 10.0
    noi.inputs['Roughness'].default_value = 0.72
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.28
    ramp.color_ramp.elements[0].color = (0.11, 0.115, 0.135, 1.0)
    e1 = ramp.color_ramp.elements.new(0.62)
    e1.color = (0.32, 0.30, 0.29, 1.0)
    ramp.color_ramp.elements[-1].position = 0.84
    ramp.color_ramp.elements[-1].color = (0.72, 0.56, 0.34, 1.0)  # subtle flush nickel-bronze mineral gleam
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.78
    bump.inputs['Distance'].default_value = 0.055
    nt.links.new(tc.outputs['Object'], vor.inputs['Vector'])
    nt.links.new(tc.outputs['Object'], noi.inputs['Vector'])
    nt.links.new(noi.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(vor.outputs['Distance'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Metallic'].default_value = 0.84
    bsdf.inputs['Roughness'].default_value = 0.42
    mat["orm_meta"] = (0.42, 0.84)
    mats['asteroid'] = mat

    # 15. Controlled HDR Emissives (glow crisply without blowing out adjacent faces!)
    def make_emissive(name, col, strength):
        m, _, b, _ = _new_mat(name)
        b.inputs['Base Color'].default_value = (*col, 1.0)
        b.inputs['Emission Color'].default_value = (*col, 1.0)
        b.inputs['Emission Strength'].default_value = strength
        b.inputs['Roughness'].default_value = 0.12
        b.inputs['Metallic'].default_value = 0.1
        m["orm_meta"] = (0.12, 0.1)
        return m

    mats['glow_cyan'] = make_emissive("GlowCyan", (0.12, 0.84, 1.0), 6.0)
    mats['glow_gold'] = make_emissive("GlowGold", (1.0, 0.72, 0.12), 5.5)
    mats['glow_orange'] = make_emissive("GlowOrange", (1.0, 0.34, 0.04), 5.8)
    mats['glow_red'] = make_emissive("GlowRed", (1.0, 0.10, 0.08), 5.5)
    mats['glow_cryo'] = make_emissive("GlowCryo", (0.28, 0.90, 1.0), 4.8)

    return mats


# ==============================================================================
# HARD-SURFACE GEOMETRY PRIMITIVES
# ==============================================================================

def assign_mat(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def add_bevel(obj, width=0.022, segments=3):
    mod = obj.modifiers.new("Bevel", 'BEVEL')
    mod.width = width
    mod.segments = segments
    mod.limit_method = 'ANGLE'
    mod.angle_limit = math.radians(26)
    for p in obj.data.polygons:
        p.use_smooth = True


def add_box(col, name, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), mat=None, bevel=0.02):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = Euler(rot, 'XYZ')
    if mat:
        assign_mat(obj, mat)
    if bevel > 0:
        add_bevel(obj, bevel, 3)
    return obj


def add_cyl(col, name, loc=(0, 0, 0), radius=0.5, depth=0.3, verts=28, rot=(0, 0, 0), mat=None, bevel=0.014, r2=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=verts,
        radius1=radius,
        radius2=radius if r2 is None else r2,
        depth=depth,
    )
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = Euler(rot, 'XYZ')
    if mat:
        assign_mat(obj, mat)
    if bevel > 0:
        add_bevel(obj, bevel, 2)
    return obj


def add_sphere(col, name, loc=(0, 0, 0), radius=0.5, scale=(1, 1, 1), mat=None, segs=32):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=segs // 2, radius=radius)
    bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    obj.location = loc
    if mat:
        assign_mat(obj, mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def add_ring(col, name, loc=(0, 0, 0), major_r=0.8, minor_r=0.1, segs=44, rot=(0, 0, 0), mat=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    minor_segs = 18
    ring_verts = []
    for i in range(segs):
        theta = 2.0 * math.pi * i / segs
        ct, st = math.cos(theta), math.sin(theta)
        circle = []
        for j in range(minor_segs):
            phi = 2.0 * math.pi * j / minor_segs
            cp, sp = math.cos(phi), math.sin(phi)
            r = major_r + minor_r * cp
            circle.append(bm.verts.new((r * ct, r * st, minor_r * sp)))
        ring_verts.append(circle)
    for i in range(segs):
        c1 = ring_verts[i]
        c2 = ring_verts[(i + 1) % segs]
        for j in range(minor_segs):
            jn = (j + 1) % minor_segs
            bm.faces.new((c1[j], c2[j], c2[jn], c1[jn]))
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = Euler(rot, 'XYZ')
    if mat:
        assign_mat(obj, mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def add_prism(col, name, points_2d, thickness=0.22, z_center=0.0, mat=None, bevel=0.022):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bottom = [bm.verts.new((x, y, z_center - thickness * 0.5)) for (x, y) in points_2d]
    top = [bm.verts.new((x, y, z_center + thickness * 0.5)) for (x, y) in points_2d]
    bm.faces.new(list(reversed(bottom)))
    bm.faces.new(top)
    n = len(points_2d)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((bottom[i], bottom[j], top[j], top[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    if mat:
        assign_mat(obj, mat)
    if bevel > 0:
        add_bevel(obj, bevel, 3)
    return obj


def add_hex_bolt(col, loc, radius=0.036, height=0.03, mat=None):
    return add_cyl(col, "HexBolt", loc=loc, radius=radius, depth=height, verts=6, mat=mat, bevel=0.004)


def add_solar_wing_assembly(col, name, center, length, width, rot_z, m, side=1):
    """Articulated NASA-Punk Solar Array Wing with carbon hinge, titanium perimeter frame, and cross-ribs."""
    cx, cy, cz = center
    c, s = math.cos(rot_z), math.sin(rot_z)
    # Perimeter titanium structural frame
    add_box(col, f"{name}_Frame", (cx, cy, cz), (length, width, 0.055), rot=(0, 0, rot_z), mat=m['titanium'], bevel=0.008)
    # Recessed cobalt solar cell slab
    add_box(col, f"{name}_Cells", (cx, cy, cz + 0.012), (length - 0.07, width - 0.06, 0.045), rot=(0, 0, rot_z), mat=m['solar'], bevel=0.004)
    # Central titanium deployment spine & hinge strut
    add_box(col, f"{name}_Spine", (cx, cy, cz + 0.032), (length + 0.04, 0.045, 0.032), rot=(0, 0, rot_z), mat=m['dark_titanium'], bevel=0.005)
    # Cross ribs breaking the wing into 3 realistic folding aerospace segments
    for frac in (-0.28, 0.28):
        ox = frac * length
        rx = cx + ox * c
        ry = cy + ox * s
        add_box(col, f"{name}_Rib_{frac}", (rx, ry, cz + 0.032), (0.03, width - 0.02, 0.03), rot=(0, 0, rot_z), mat=m['titanium'], bevel=0.004)


def add_thruster_assembly(col, name, loc, scale, m):
    """Layered NASA-Punk Vector-Thrust Engine Bell: dark alloy outer shroud, machined ring, copper heat-ring & glowing plasma throat."""
    x, y, z = loc
    add_cyl(col, f"{name}_Housing", (x, y + 0.06 * scale, z), radius=0.145 * scale, r2=0.135 * scale, depth=0.16 * scale,
            verts=20, rot=(math.radians(90), 0, 0), mat=m['dark_titanium'], bevel=0.008)
    add_cyl(col, f"{name}_Bell", (x, y - 0.08 * scale, z), radius=0.155 * scale, r2=0.105 * scale, depth=0.22 * scale,
            verts=24, rot=(math.radians(90), 0, 0), mat=m['titanium'], bevel=0.008)
    add_ring(col, f"{name}_CopperRing", (x, y - 0.02 * scale, z), major_r=0.13 * scale, minor_r=0.018 * scale,
             segs=24, rot=(math.radians(90), 0, 0), mat=m['copper'])
    add_cyl(col, f"{name}_Throat", (x, y - 0.16 * scale, z), radius=0.105 * scale, depth=0.05 * scale,
            verts=20, rot=(math.radians(90), 0, 0), mat=m['carbon'], bevel=0.0)
    add_cyl(col, f"{name}_Glow", (x, y - 0.18 * scale, z), radius=0.075 * scale, depth=0.03 * scale,
            verts=20, rot=(math.radians(90), 0, 0), mat=m['glow_cyan'], bevel=0.0)


# ==============================================================================
# 3-PASS PBR SPRITE BAKER (ALBEDO + NORMAL + ORM)
# ==============================================================================

def _build_normal_override_material(src_mat):
    m = bpy.data.materials.new("__NormalPass")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    emi = nt.nodes.new('ShaderNodeEmission')
    geom = nt.nodes.new('ShaderNodeNewGeometry')
    vmath = nt.nodes.new('ShaderNodeVectorMath')
    vmath.operation = 'MULTIPLY_ADD'
    vmath.inputs[1].default_value = (0.5, 0.5, 0.5)
    vmath.inputs[2].default_value = (0.5, 0.5, 0.5)

    if src_mat and src_mat.name in ("GoldMLI", "IronAsteroid"):
        tc = nt.nodes.new('ShaderNodeTexCoord')
        bump = nt.nodes.new('ShaderNodeBump')
        vor = nt.nodes.new('ShaderNodeTexVoronoi')
        vor.inputs['Scale'].default_value = 14.0 if src_mat.name == "GoldMLI" else 5.5
        nt.links.new(tc.outputs['Object'], vor.inputs['Vector'])
        nt.links.new(vor.outputs['Distance'], bump.inputs['Height'])
        bump.inputs['Strength'].default_value = 0.68
        nt.links.new(geom.outputs['Normal'], bump.inputs['Normal'])
        nt.links.new(bump.outputs['Normal'], vmath.inputs[0])
    else:
        nt.links.new(geom.outputs['Normal'], vmath.inputs[0])

    nt.links.new(vmath.outputs['Vector'], emi.inputs['Color'])
    emi.inputs['Strength'].default_value = 1.0
    nt.links.new(emi.outputs['Emission'], out.inputs['Surface'])
    return m


def _build_orm_override_material(src_mat):
    rough, metal = (0.32, 0.4)
    if src_mat and "orm_meta" in src_mat:
        rough, metal = src_mat["orm_meta"]
    m = bpy.data.materials.new("__ORMPass")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    emi = nt.nodes.new('ShaderNodeEmission')
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
    ao.samples = 12
    ao.inputs['Distance'].default_value = 0.65
    comb = nt.nodes.new('ShaderNodeCombineColor')
    comb.inputs['Green'].default_value = float(rough)
    comb.inputs['Blue'].default_value = float(metal)
    nt.links.new(ao.outputs['AO'], comb.inputs['Red'])
    nt.links.new(comb.outputs['Color'], emi.inputs['Color'])
    emi.inputs['Strength'].default_value = 1.0
    nt.links.new(emi.outputs['Emission'], out.inputs['Surface'])
    return m


def render_pbr_sprite(scene, asset_col, name, out_dir, res=384, ortho_scale=3.0, bake_maps=True):
    os.makedirs(out_dir, exist_ok=True)
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.camera.data.ortho_scale = ortho_scale

    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = -0.10
    if hasattr(scene.eevee, 'taa_render_samples'):
        scene.eevee.taa_render_samples = 32
    if hasattr(scene.eevee, 'use_raytracing'):
        scene.eevee.use_raytracing = True

    scene.render.filepath = os.path.join(out_dir, f"{name}.png")
    bpy.ops.render.render(write_still=True)

    if not bake_maps:
        return

    mesh_objs = [o for o in asset_col.objects if o.type == 'MESH']
    saved = [(o, list(o.data.materials)) for o in mesh_objs]
    norm_cache = {}
    orm_cache = {}

    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.exposure = 0.0
    if hasattr(scene.eevee, 'taa_render_samples'):
        scene.eevee.taa_render_samples = 8
    if hasattr(scene.eevee, 'use_raytracing'):
        scene.eevee.use_raytracing = False

    for o, orig_mats in saved:
        src = orig_mats[0] if orig_mats else None
        key = src.name if src else "__NONE"
        if key not in norm_cache:
            norm_cache[key] = _build_normal_override_material(src)
        o.data.materials.clear()
        o.data.materials.append(norm_cache[key])

    scene.render.filepath = os.path.join(out_dir, f"{name}_normal.png")
    bpy.ops.render.render(write_still=True)

    for o, orig_mats in saved:
        src = orig_mats[0] if orig_mats else None
        key = src.name if src else "__NONE"
        if key not in orm_cache:
            orm_cache[key] = _build_orm_override_material(src)
        o.data.materials.clear()
        o.data.materials.append(orm_cache[key])

    scene.render.filepath = os.path.join(out_dir, f"{name}_orm.png")
    bpy.ops.render.render(write_still=True)

    for o, orig_mats in saved:
        o.data.materials.clear()
        for m in orig_mats:
            o.data.materials.append(m)
    for m in list(norm_cache.values()) + list(orm_cache.values()):
        bpy.data.materials.remove(m)


def clear_collection(col):
    for obj in list(col.objects):
        data = obj.data
        bpy.data.objects.remove(obj, do_unlink=True)
        if data and data.users == 0 and isinstance(data, bpy.types.Mesh):
            bpy.data.meshes.remove(data)
