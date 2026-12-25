"""
Orbital Foundry: Starship Circuit — Shared Blender 5.3 NASA-Punk PBR Library
Provides procedural aerospace materials (ceramic thermal tiles, crinkled gold MLI foil,
brushed titanium, cobalt solar arrays, sapphire glass, aerospace safety orange),
3-pass PBR sprite baking (Albedo + Normal + ORM), and hard-surface geometry helpers.
"""

import bpy
import bmesh
import math
import os
from mathutils import Vector, Euler, Matrix


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.color_depth = '8'
    if hasattr(scene.eevee, 'taa_render_samples'):
        scene.eevee.taa_render_samples = 24
    if hasattr(scene.eevee, 'use_raytracing'):
        scene.eevee.use_raytracing = False
    scene.view_settings.view_transform = 'AgX'
    try:
        scene.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        pass
    scene.view_settings.exposure = 0.2
    return scene


def setup_orbital_lighting(scene, dark_mode=False):
    # Clean orbital daylight world with subtle sky-blue Earthshine fill
    world = bpy.data.worlds.new("OrbitalWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new('ShaderNodeBackground')
    if dark_mode:
        bg.inputs['Color'].default_value = (0.08, 0.11, 0.18, 1.0)
        bg.inputs['Strength'].default_value = 0.55
    else:
        bg.inputs['Color'].default_value = (0.42, 0.62, 0.88, 1.0)
        bg.inputs['Strength'].default_value = 0.72
    out = nt.nodes.new('ShaderNodeOutputWorld')
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])

    # 1. Solar Key Light (crisp warm orbital sunlight from upper-left)
    key_data = bpy.data.lights.new("SunKey", type='SUN')
    key_data.energy = 4.6 if not dark_mode else 3.8
    key_data.color = (1.0, 0.97, 0.91)
    key_data.angle = math.radians(1.5)
    key_obj = bpy.data.objects.new("SunKey", key_data)
    scene.collection.objects.link(key_obj)
    key_obj.rotation_euler = Euler((math.radians(38), math.radians(-26), math.radians(22)), 'XYZ')

    # 2. Earthshine Albedo Fill (cool cerulean bounce from lower-right)
    fill_data = bpy.data.lights.new("EarthFill", type='AREA')
    fill_data.energy = 260.0 if not dark_mode else 160.0
    fill_data.color = (0.48, 0.74, 1.0)
    fill_data.size = 10.0
    fill_obj = bpy.data.objects.new("EarthFill", fill_data)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = (6.0, -5.0, 4.5)
    direction = Vector((0, 0, 0)) - fill_obj.location
    fill_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()

    # 3. Crisp Specular Rim Light (highlights brushed titanium bevels & gold foil crinkles)
    rim_data = bpy.data.lights.new("SpecRim", type='AREA')
    rim_data.energy = 210.0
    rim_data.color = (1.0, 0.94, 0.82)
    rim_data.size = 6.0
    rim_obj = bpy.data.objects.new("SpecRim", rim_data)
    scene.collection.objects.link(rim_obj)
    rim_obj.location = (-5.5, 5.5, 3.2)
    direction = Vector((0, 0, 0)) - rim_obj.location
    rim_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()


def setup_ortho_camera(scene, ortho_scale=3.2, z_height=10.0, tilt_x=0.0):
    cam_data = bpy.data.cameras.new("OrthoCam")
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = ortho_scale
    cam_data.clip_start = 0.1
    cam_data.clip_end = 100.0
    cam_obj = bpy.data.objects.new("OrthoCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, -math.sin(tilt_x) * z_height, math.cos(tilt_x) * z_height)
    cam_obj.rotation_euler = Euler((tilt_x, 0.0, 0.0), 'XYZ')
    scene.camera = cam_obj
    return cam_obj


# ==============================================================================
# NASA-PUNK PROCEDURAL PBR MATERIALS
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

    # 1. Matte White Ceramic Thermal Tiles (NASA Shuttle/Orbital hull)
    mat, nt, bsdf, _ = _new_mat("CeramicWhite")
    tex_coord = nt.nodes.new('ShaderNodeTexCoord')
    brick = nt.nodes.new('ShaderNodeTexBrick')
    brick.inputs['Scale'].default_value = 9.0
    brick.inputs['Mortar Size'].default_value = 0.032
    brick.inputs['Mortar Smooth'].default_value = 0.25
    brick.inputs['Color1'].default_value = (0.93, 0.94, 0.96, 1.0)
    brick.inputs['Color2'].default_value = (0.85, 0.88, 0.91, 1.0)
    brick.inputs['Mortar'].default_value = (0.58, 0.63, 0.70, 1.0)
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 28.0
    noise.inputs['Detail'].default_value = 6.0
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.22
    bump.inputs['Distance'].default_value = 0.02
    nt.links.new(tex_coord.outputs['Object'], brick.inputs['Vector'])
    nt.links.new(tex_coord.outputs['Object'], noise.inputs['Vector'])
    nt.links.new(brick.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(brick.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Metallic'].default_value = 0.06
    bsdf.inputs['Roughness'].default_value = 0.42
    bsdf.inputs['Coat Weight'].default_value = 0.25
    mat["orm_meta"] = (0.42, 0.06)
    mats['ceramic'] = mat

    # 2. Warm Ceramic Off-White (secondary structural hull)
    mat, nt, bsdf, _ = _new_mat("CeramicWarm")
    bsdf.inputs['Base Color'].default_value = (0.82, 0.84, 0.87, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.14
    bsdf.inputs['Roughness'].default_value = 0.38
    mat["orm_meta"] = (0.38, 0.14)
    mats['ceramic_warm'] = mat

    # 3. Crinkled Gold MLI Thermal Foil (iconic NASA-punk Kapton gold foil!)
    mat, nt, bsdf, _ = _new_mat("GoldMLI")
    tc = nt.nodes.new('ShaderNodeTexCoord')
    vor = nt.nodes.new('ShaderNodeTexVoronoi')
    vor.feature = 'F1'
    vor.inputs['Scale'].default_value = 18.0
    vor.inputs['Randomness'].default_value = 0.92
    noi = nt.nodes.new('ShaderNodeTexNoise')
    noi.inputs['Scale'].default_value = 24.0
    noi.inputs['Detail'].default_value = 8.0
    noi.inputs['Roughness'].default_value = 0.65
    mix_h = nt.nodes.new('ShaderNodeMath')
    mix_h.operation = 'ADD'
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.52
    bump.inputs['Distance'].default_value = 0.03
    nt.links.new(tc.outputs['Object'], vor.inputs['Vector'])
    nt.links.new(tc.outputs['Object'], noi.inputs['Vector'])
    nt.links.new(vor.outputs['Distance'], mix_h.inputs[0])
    nt.links.new(noi.outputs['Fac'], mix_h.inputs[1])
    nt.links.new(mix_h.outputs['Value'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Base Color'].default_value = (0.96, 0.72, 0.20, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.96
    bsdf.inputs['Roughness'].default_value = 0.24
    mat["orm_meta"] = (0.24, 0.96)
    mats['gold_foil'] = mat

    # 4. Polished 24k Gold Contact Pins / Traces
    mat, nt, bsdf, _ = _new_mat("GoldPin")
    bsdf.inputs['Base Color'].default_value = (1.0, 0.80, 0.26, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.98
    bsdf.inputs['Roughness'].default_value = 0.16
    mat["orm_meta"] = (0.16, 0.98)
    mats['gold_pin'] = mat

    # 5. Machined Brushed Titanium
    mat, nt, bsdf, _ = _new_mat("Titanium")
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mapping = nt.nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = (18.0, 2.5, 18.0)
    noi = nt.nodes.new('ShaderNodeTexNoise')
    noi.inputs['Scale'].default_value = 16.0
    noi.inputs['Detail'].default_value = 6.0
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.14
    bump.inputs['Distance'].default_value = 0.01
    nt.links.new(tc.outputs['Object'], mapping.inputs['Vector'])
    nt.links.new(mapping.outputs['Vector'], noi.inputs['Vector'])
    nt.links.new(noi.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Base Color'].default_value = (0.62, 0.67, 0.73, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.88
    bsdf.inputs['Roughness'].default_value = 0.28
    mat["orm_meta"] = (0.28, 0.88)
    mats['titanium'] = mat

    # 6. Dark Gunmetal Titanium (structural trusses, enemy chassis, Dark Mode panels)
    mat, nt, bsdf, _ = _new_mat("DarkTitanium")
    bsdf.inputs['Base Color'].default_value = (0.20, 0.24, 0.30, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.86
    bsdf.inputs['Roughness'].default_value = 0.34
    mat["orm_meta"] = (0.34, 0.86)
    mats['dark_titanium'] = mat

    # 7. Deep Carbon Slate (recessed joints, cavities)
    mat, nt, bsdf, _ = _new_mat("Carbon")
    bsdf.inputs['Base Color'].default_value = (0.09, 0.11, 0.15, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.35
    bsdf.inputs['Roughness'].default_value = 0.55
    mat["orm_meta"] = (0.55, 0.35)
    mats['carbon'] = mat

    # 8. Cobalt-Blue Solar Array Cells (with fine silver grid lines)
    mat, nt, bsdf, _ = _new_mat("SolarCobalt")
    tc = nt.nodes.new('ShaderNodeTexCoord')
    brick = nt.nodes.new('ShaderNodeTexBrick')
    brick.offset = 0.0
    brick.inputs['Scale'].default_value = 14.0
    brick.inputs['Mortar Size'].default_value = 0.055
    brick.inputs['Mortar Smooth'].default_value = 0.1
    brick.inputs['Color1'].default_value = (0.04, 0.20, 0.58, 1.0)
    brick.inputs['Color2'].default_value = (0.05, 0.25, 0.66, 1.0)
    brick.inputs['Mortar'].default_value = (0.76, 0.84, 0.94, 1.0)
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.12
    nt.links.new(tc.outputs['Object'], brick.inputs['Vector'])
    nt.links.new(brick.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(brick.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Metallic'].default_value = 0.72
    bsdf.inputs['Roughness'].default_value = 0.16
    bsdf.inputs['Coat Weight'].default_value = 0.7
    mat["orm_meta"] = (0.16, 0.72)
    mats['solar'] = mat

    # 9. Sapphire Optical Canopy / Glass
    mat, nt, bsdf, _ = _new_mat("SapphireGlass")
    bsdf.inputs['Base Color'].default_value = (0.06, 0.32, 0.62, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.18
    bsdf.inputs['Roughness'].default_value = 0.07
    bsdf.inputs['Coat Weight'].default_value = 1.0
    mat["orm_meta"] = (0.07, 0.18)
    mats['sapphire'] = mat

    # 10. Aerospace Safety Orange Accent
    mat, nt, bsdf, _ = _new_mat("SafetyOrange")
    bsdf.inputs['Base Color'].default_value = (0.96, 0.34, 0.05, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.12
    bsdf.inputs['Roughness'].default_value = 0.28
    bsdf.inputs['Coat Weight'].default_value = 0.45
    mat["orm_meta"] = (0.28, 0.12)
    mats['orange'] = mat

    # 11. Crimson Warning Stripe (rogue defense probes & enemy markings)
    mat, nt, bsdf, _ = _new_mat("RogueCrimson")
    bsdf.inputs['Base Color'].default_value = (0.86, 0.12, 0.14, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.20
    bsdf.inputs['Roughness'].default_value = 0.30
    mat["orm_meta"] = (0.30, 0.20)
    mats['crimson'] = mat

    # 12. Copper Induction Coil
    mat, nt, bsdf, _ = _new_mat("CopperCoil")
    bsdf.inputs['Base Color'].default_value = (0.88, 0.44, 0.22, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.94
    bsdf.inputs['Roughness'].default_value = 0.24
    mat["orm_meta"] = (0.24, 0.94)
    mats['copper'] = mat

    # 13. Emerald PCB Substrate (for logic boards)
    mat, nt, bsdf, _ = _new_mat("PCBTeal")
    bsdf.inputs['Base Color'].default_value = (0.06, 0.30, 0.34, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.22
    bsdf.inputs['Roughness'].default_value = 0.26
    bsdf.inputs['Coat Weight'].default_value = 0.5
    mat["orm_meta"] = (0.26, 0.22)
    mats['pcb_teal'] = mat

    # 14. Iron-Nickel Metallic Asteroid
    mat, nt, bsdf, _ = _new_mat("IronAsteroid")
    tc = nt.nodes.new('ShaderNodeTexCoord')
    vor = nt.nodes.new('ShaderNodeTexVoronoi')
    vor.inputs['Scale'].default_value = 6.5
    noi = nt.nodes.new('ShaderNodeTexNoise')
    noi.inputs['Scale'].default_value = 10.0
    noi.inputs['Detail'].default_value = 9.0
    noi.inputs['Roughness'].default_value = 0.72
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.30
    ramp.color_ramp.elements[0].color = (0.24, 0.23, 0.25, 1.0)
    ramp.color_ramp.elements[1].position = 0.72
    ramp.color_ramp.elements[1].color = (0.62, 0.56, 0.48, 1.0)
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.65
    bump.inputs['Distance'].default_value = 0.05
    nt.links.new(tc.outputs['Object'], vor.inputs['Vector'])
    nt.links.new(tc.outputs['Object'], noi.inputs['Vector'])
    nt.links.new(noi.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(vor.outputs['Distance'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Metallic'].default_value = 0.74
    bsdf.inputs['Roughness'].default_value = 0.48
    mat["orm_meta"] = (0.48, 0.74)
    mats['asteroid'] = mat

    # 15. Emissives (Cyan Plasma, Electric Gold, Thermal Amber, Cryo Blue, Rogue Red)
    def make_emissive(name, col, strength):
        m, n, b, _ = _new_mat(name)
        b.inputs['Base Color'].default_value = (*col, 1.0)
        b.inputs['Emission Color'].default_value = (*col, 1.0)
        b.inputs['Emission Strength'].default_value = strength
        b.inputs['Roughness'].default_value = 0.15
        b.inputs['Metallic'].default_value = 0.1
        m["orm_meta"] = (0.15, 0.1)
        return m

    mats['glow_cyan'] = make_emissive("GlowCyan", (0.25, 0.88, 1.0), 4.5)
    mats['glow_gold'] = make_emissive("GlowGold", (1.0, 0.78, 0.18), 4.2)
    mats['glow_orange'] = make_emissive("GlowOrange", (1.0, 0.42, 0.08), 4.5)
    mats['glow_red'] = make_emissive("GlowRed", (1.0, 0.16, 0.14), 4.2)
    mats['glow_cryo'] = make_emissive("GlowCryo", (0.45, 0.92, 1.0), 3.6)

    return mats


# ==============================================================================
# HARD-SURFACE GEOMETRY PRIMITIVES
# ==============================================================================

def assign_mat(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def add_bevel(obj, width=0.025, segments=2):
    mod = obj.modifiers.new("Bevel", 'BEVEL')
    mod.width = width
    mod.segments = segments
    mod.limit_method = 'ANGLE'
    mod.angle_limit = math.radians(28)
    for p in obj.data.polygons:
        p.use_smooth = True


def add_box(col, name, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), mat=None, bevel=0.025):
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
        add_bevel(obj, bevel, 2)
    return obj


def add_cyl(col, name, loc=(0, 0, 0), radius=0.5, depth=0.3, verts=24, rot=(0, 0, 0), mat=None, bevel=0.015, r2=None):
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


def add_sphere(col, name, loc=(0, 0, 0), radius=0.5, scale=(1, 1, 1), mat=None, segs=24):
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


def add_ring(col, name, loc=(0, 0, 0), major_r=0.8, minor_r=0.1, segs=36, rot=(0, 0, 0), mat=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    # Construct torus cleanly in bmesh
    minor_segs = 14
    ring_verts = []
    for i in range(segs):
        theta = 2.0 * math.pi * i / segs
        ct, st = math.cos(theta), math.sin(theta)
        circle = []
        for j in range(minor_segs):
            phi = 2.0 * math.pi * j / minor_segs
            cp, sp = math.cos(phi), math.sin(phi)
            r = major_r + minor_r * cp
            v = bm.verts.new((r * ct, r * st, minor_r * sp))
            circle.append(v)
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


def add_prism(col, name, points_2d, thickness=0.22, z_center=0.0, mat=None, bevel=0.025):
    """Extrude an arbitrary 2D aerospace hull polygon symmetrically around z_center."""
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
        add_bevel(obj, bevel, 2)
    return obj


def add_hex_bolt(col, loc, radius=0.04, height=0.035, mat=None):
    return add_cyl(col, "HexBolt", loc=loc, radius=radius, depth=height, verts=6, mat=mat, bevel=0.005)


# ==============================================================================
# 3-PASS PBR SPRITE BAKER (ALBEDO + NORMAL + ORM)
# ==============================================================================

def _build_normal_override_material(src_mat):
    """Clone bump/normal perturbation from src_mat into a pure view-space Normal RGB emission shader."""
    m = bpy.data.materials.new("__NormalPass")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    emi = nt.nodes.new('ShaderNodeEmission')
    geom = nt.nodes.new('ShaderNodeNewGeometry')
    # Map world normal (-1..1) -> (0..1) cleanly (camera looks down -Z, so world X=right, Y=up, Z=out)
    vmath = nt.nodes.new('ShaderNodeVectorMath')
    vmath.operation = 'MULTIPLY_ADD'
    vmath.inputs[1].default_value = (0.5, 0.5, 0.5)
    vmath.inputs[2].default_value = (0.5, 0.5, 0.5)

    # Preserve procedural bump strength for gold foil & asteroids!
    if src_mat and src_mat.name in ("GoldMLI", "IronAsteroid", "CeramicWhite"):
        tc = nt.nodes.new('ShaderNodeTexCoord')
        bump = nt.nodes.new('ShaderNodeBump')
        if src_mat.name == "GoldMLI":
            vor = nt.nodes.new('ShaderNodeTexVoronoi')
            vor.inputs['Scale'].default_value = 18.0
            nt.links.new(tc.outputs['Object'], vor.inputs['Vector'])
            nt.links.new(vor.outputs['Distance'], bump.inputs['Height'])
            bump.inputs['Strength'].default_value = 0.55
        elif src_mat.name == "IronAsteroid":
            vor = nt.nodes.new('ShaderNodeTexVoronoi')
            vor.inputs['Scale'].default_value = 6.5
            nt.links.new(tc.outputs['Object'], vor.inputs['Vector'])
            nt.links.new(vor.outputs['Distance'], bump.inputs['Height'])
            bump.inputs['Strength'].default_value = 0.65
        else:
            brick = nt.nodes.new('ShaderNodeTexBrick')
            brick.inputs['Scale'].default_value = 9.0
            brick.inputs['Mortar Size'].default_value = 0.032
            nt.links.new(tc.outputs['Object'], brick.inputs['Vector'])
            nt.links.new(brick.outputs['Fac'], bump.inputs['Height'])
            bump.inputs['Strength'].default_value = 0.20
        nt.links.new(geom.outputs['Normal'], bump.inputs['Normal'])
        nt.links.new(bump.outputs['Normal'], vmath.inputs[0])
    else:
        nt.links.new(geom.outputs['Normal'], vmath.inputs[0])

    nt.links.new(vmath.outputs['Vector'], emi.inputs['Color'])
    emi.inputs['Strength'].default_value = 1.0
    nt.links.new(emi.outputs['Emission'], out.inputs['Surface'])
    return m


def _build_orm_override_material(src_mat):
    """Output R = Ambient Occlusion, G = Roughness, B = Metallic."""
    rough, metal = (0.35, 0.4)
    if src_mat and "orm_meta" in src_mat:
        rough, metal = src_mat["orm_meta"]
    m = bpy.data.materials.new("__ORMPass")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    emi = nt.nodes.new('ShaderNodeEmission')
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
    ao.samples = 8
    ao.inputs['Distance'].default_value = 0.7
    comb = nt.nodes.new('ShaderNodeCombineColor')
    comb.inputs['Green'].default_value = float(rough)
    comb.inputs['Blue'].default_value = float(metal)
    nt.links.new(ao.outputs['AO'], comb.inputs['Red'])
    nt.links.new(comb.outputs['Color'], emi.inputs['Color'])
    emi.inputs['Strength'].default_value = 1.0
    nt.links.new(emi.outputs['Emission'], out.inputs['Surface'])
    return m


def render_pbr_sprite(scene, asset_col, name, out_dir, res=256, ortho_scale=3.2, bake_maps=True):
    os.makedirs(out_dir, exist_ok=True)
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.camera.data.ortho_scale = ortho_scale

    # Pass 1: Albedo / Lit PBR Beauty Sprite
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = 0.25
    if hasattr(scene.eevee, 'taa_render_samples'):
        scene.eevee.taa_render_samples = 24
    albedo_path = os.path.join(out_dir, f"{name}.png")
    scene.render.filepath = albedo_path
    bpy.ops.render.render(write_still=True)

    if not bake_maps:
        return

    # Save original material bindings
    mesh_objs = [o for o in asset_col.objects if o.type == 'MESH']
    saved = [(o, list(o.data.materials)) for o in mesh_objs]
    norm_cache = {}
    orm_cache = {}

    # Pass 2: Normal Map (Linear / Standard color space, zero tone-curve distortion!)
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.exposure = 0.0
    if hasattr(scene.eevee, 'taa_render_samples'):
        scene.eevee.taa_render_samples = 8

    for o, orig_mats in saved:
        src = orig_mats[0] if orig_mats else None
        key = src.name if src else "__NONE"
        if key not in norm_cache:
            norm_cache[key] = _build_normal_override_material(src)
        o.data.materials.clear()
        o.data.materials.append(norm_cache[key])

    scene.render.filepath = os.path.join(out_dir, f"{name}_normal.png")
    bpy.ops.render.render(write_still=True)

    # Pass 3: ORM Mask (R=AO, G=Roughness, B=Metallic)
    for o, orig_mats in saved:
        src = orig_mats[0] if orig_mats else None
        key = src.name if src else "__NONE"
        if key not in orm_cache:
            orm_cache[key] = _build_orm_override_material(src)
        o.data.materials.clear()
        o.data.materials.append(orm_cache[key])

    scene.render.filepath = os.path.join(out_dir, f"{name}_orm.png")
    bpy.ops.render.render(write_still=True)

    # Restore original materials and clean temporary override materials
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
        if data and data.users == 0:
            if isinstance(data, bpy.types.Mesh):
                bpy.data.meshes.remove(data)
