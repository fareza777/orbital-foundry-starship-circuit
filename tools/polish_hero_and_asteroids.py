"""
Fast 25-second Flagship Polish Pass:
  1. Re-bakes asteroid_1..3 without protruding peg boxes (pure jagged metallic iron-nickel + flush gold ore glint).
  2. Re-renders bg_orbit_light.jpg, splash_orbital_hero.jpg, and Adaptive App Icon (1024x1024 master + fg + bg)
     with vivid sunlit cobalt-to-cerulean high-altitude orbital horizon, crisp sunlit cumulus cloud decks,
     luminous atmospheric Rayleigh limb halo, zero ship-on-planet shadow, and dazzling NASA-punk gold/ceramic contrast!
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
    render_pbr_sprite,
    clear_collection,
    assign_mat,
)
from bake_sprites import build_ship_delta_interceptor

SPRITE_DIR = r"c:\Orbital Foundry\public\assets\sprites"
BG_DIR = r"c:\Orbital Foundry\public\assets\bg"
BRAND_DIR = r"c:\Orbital Foundry\public\assets\brand"


def build_clean_asteroid(col, m, seed=1):
    rng = random.Random(seed * 7919)
    mesh = bpy.data.meshes.new(f"AsteroidClean_{seed}")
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
        # Add sharp crater dimple
        c_dir = Vector((0.35 * (1 if seed % 2 else -1), 0.25, 0.9)).normalized()
        cd = max(0.0, n.dot(c_dir) - 0.72)
        disp -= cd * 0.65
        v.co = Vector((co.x * disp, co.y * disp * rng.uniform(0.92, 1.08), co.z * disp * 0.62))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(f"AsteroidClean_{seed}", mesh)
    col.objects.link(obj)
    assign_mat(obj, m['asteroid'])


def create_vivid_orbital_earth_mat():
    mat = bpy.data.materials.new("VividSunlitEarth")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    emi = nt.nodes.new('ShaderNodeEmission')  # Self-lit sunlit orbital albedo so ship never casts shadow onto Earth!
    tc = nt.nodes.new('ShaderNodeTexCoord')
    geom = nt.nodes.new('ShaderNodeNewGeometry')

    # Multi-scale swirl cumulus cloud systems over rich sunlit cerulean-cobalt orbital ocean
    n1 = nt.nodes.new('ShaderNodeTexNoise')
    n1.inputs['Scale'].default_value = 3.2
    n1.inputs['Detail'].default_value = 12.0
    n1.inputs['Roughness'].default_value = 0.66
    n1.inputs['Distortion'].default_value = 1.35

    n2 = nt.nodes.new('ShaderNodeTexNoise')
    n2.inputs['Scale'].default_value = 9.5
    n2.inputs['Detail'].default_value = 9.0
    n2.inputs['Roughness'].default_value = 0.60

    mix_n = nt.nodes.new('ShaderNodeMix')
    mix_n.data_type = 'FLOAT'
    mix_n.inputs['Factor'].default_value = 0.38

    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.34
    ramp.color_ramp.elements[0].color = (0.04, 0.28, 0.68, 1.0)    # deep orbital sunlit ocean blue
    e1 = ramp.color_ramp.elements.new(0.47)
    e1.color = (0.14, 0.52, 0.86, 1.0)                              # turquoise atmospheric haze
    e2 = ramp.color_ramp.elements.new(0.56)
    e2.color = (0.76, 0.89, 0.98, 1.0)                              # soft cloud shelf
    ramp.color_ramp.elements[-1].position = 0.64
    ramp.color_ramp.elements[-1].color = (1.0, 1.0, 1.0, 1.0)       # brilliant sunlit cumulus cloud tops

    # Crisp Rayleigh atmosphere blue-white limb scatter at horizon edge (using Layer Weight Facing)
    lw = nt.nodes.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.32
    mix_limb = nt.nodes.new('ShaderNodeMix')
    mix_limb.data_type = 'RGBA'
    mix_limb.inputs['B'].default_value = (0.62, 0.86, 1.0, 1.0)

    # Subtle sunlit directional gradient (brighter upper-left, deeper lower-right)
    dot = nt.nodes.new('ShaderNodeVectorMath')
    dot.operation = 'DOT_PRODUCT'
    dot.inputs[1].default_value = (-0.35, -0.45, 0.82)
    mrange = nt.nodes.new('ShaderNodeMapRange')
    mrange.inputs['From Min'].default_value = -0.2
    mrange.inputs['From Max'].default_value = 0.9
    mrange.inputs['To Min'].default_value = 0.68
    mrange.inputs['To Max'].default_value = 1.15

    scale_c = nt.nodes.new('ShaderNodeVectorMath')
    scale_c.operation = 'SCALE'

    nt.links.new(tc.outputs['Object'], n1.inputs['Vector'])
    nt.links.new(tc.outputs['Object'], n2.inputs['Vector'])
    nt.links.new(n1.outputs['Fac'], mix_n.inputs['A'])
    nt.links.new(n2.outputs['Fac'], mix_n.inputs['B'])
    nt.links.new(mix_n.outputs['Result'], ramp.inputs['Fac'])
    nt.links.new(lw.outputs['Facing'], mix_limb.inputs['Factor'])
    nt.links.new(ramp.outputs['Color'], mix_limb.inputs['A'])
    nt.links.new(geom.outputs['Normal'], dot.inputs[0])
    nt.links.new(dot.outputs['Value'], mrange.inputs['Value'])
    nt.links.new(mix_limb.outputs['Result'], scale_c.inputs[0])
    nt.links.new(mrange.outputs['Result'], scale_c.inputs['Scale'])
    nt.links.new(scale_c.outputs['Vector'], emi.inputs['Color'])
    emi.inputs['Strength'].default_value = 1.02
    nt.links.new(emi.outputs['Emission'], out.inputs['Surface'])
    return mat


def create_vivid_sky_backdrop_plane(col, z_y=28.0, dark_top=False):
    """True camera-aligned sunlit high-altitude orbital sky gradient plane (never washed out!)."""
    mat = bpy.data.materials.new("OrbitalSkyGradient")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    emi = nt.nodes.new('ShaderNodeEmission')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    if dark_top:
        # Icon sky: luminous cerulean horizon fading to rich royal orbital sapphire at top
        ramp.color_ramp.elements[0].position = 0.15
        ramp.color_ramp.elements[0].color = (0.58, 0.84, 1.0, 1.0)
        e1 = ramp.color_ramp.elements.new(0.55)
        e1.color = (0.10, 0.36, 0.78, 1.0)
        ramp.color_ramp.elements[-1].position = 0.96
        ramp.color_ramp.elements[-1].color = (0.02, 0.10, 0.32, 1.0)
    else:
        # Light Mode sunlit high-altitude sky: bright airy parchment-sky horizon into crisp aerospace azure
        ramp.color_ramp.elements[0].position = 0.12
        ramp.color_ramp.elements[0].color = (0.82, 0.93, 1.0, 1.0)
        e1 = ramp.color_ramp.elements.new(0.52)
        e1.color = (0.36, 0.64, 0.92, 1.0)
        ramp.color_ramp.elements[-1].position = 0.95
        ramp.color_ramp.elements[-1].color = (0.09, 0.25, 0.56, 1.0)
    nt.links.new(tc.outputs['Generated'], sep.inputs['Vector'])
    nt.links.new(sep.outputs['Y'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], emi.inputs['Color'])
    emi.inputs['Strength'].default_value = 1.05
    nt.links.new(emi.outputs['Emission'], out.inputs['Surface'])

    # Large vertical quad behind Earth
    mesh = bpy.data.meshes.new("SkyBackdrop")
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=42.0)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("SkyBackdrop", mesh)
    col.objects.link(obj)
    obj.location = (0, z_y, 3.0)
    obj.rotation_euler = Euler((math.radians(90), 0, 0), 'XYZ')
    assign_mat(obj, mat)
    return obj


def main():
    # 1. Re-bake clean asteroids (zero protruding peg boxes!)
    scene = clear_scene()
    setup_orbital_lighting(scene, dark_mode=False)
    setup_ortho_camera(scene, ortho_scale=2.45, z_height=10.0)
    mats = create_material_library()
    # Deepen iron-nickel asteroid richness
    col = bpy.data.collections.new("AstTemp")
    scene.collection.children.link(col)
    for idx in (1, 2, 3):
        clear_collection(col)
        build_clean_asteroid(col, mats, idx)
        render_pbr_sprite(scene, col, f"asteroid_{idx}", SPRITE_DIR, res=256, ortho_scale=2.45, bake_maps=True)
        print(f"[POLISH] asteroid_{idx} clean rebake OK")

    # 2. Re-render bg_orbit_light.jpg + splash_orbital_hero.jpg
    scene = clear_scene()
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 93
    scene.render.resolution_x = 720
    scene.render.resolution_y = 1280
    if hasattr(scene.eevee, 'taa_render_samples'):
        scene.eevee.taa_render_samples = 28
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = -0.15

    setup_orbital_lighting(scene, dark_mode=False)
    mats = create_material_library()
    # Punch up safety orange & gold MLI saturation for flagship hero renders
    mats['orange'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.98, 0.24, 0.01, 1.0)
    mats['gold_foil'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (1.0, 0.66, 0.09, 1.0)
    mats['gold_pin'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (1.0, 0.74, 0.14, 1.0)

    cam_d = bpy.data.cameras.new("HeroCam")
    cam_d.lens = 38.0
    cam_o = bpy.data.objects.new("HeroCam", cam_d)
    scene.collection.objects.link(cam_o)
    cam_o.location = (0, -8.5, 2.0)
    cam_o.rotation_euler = Euler((math.radians(80), 0, 0), 'XYZ')
    scene.camera = cam_o

    create_vivid_sky_backdrop_plane(scene.collection, z_y=36.0, dark_top=False)
    earth_mat = create_vivid_orbital_earth_mat()
    earth = add_sphere(scene.collection, "VividEarth", loc=(2.4, 14.5, -14.8), radius=16.8, mat=earth_mat, segs=96)
    earth.rotation_euler = Euler((0.22, 0.42, 0.18), 'XYZ')

    # Render clean Daylight Combat Backdrop
    scene.render.filepath = os.path.join(BG_DIR, "bg_orbit_light.jpg")
    bpy.ops.render.render(write_still=True)
    print("[POLISH] bg_orbit_light.jpg vivid orbital daylight OK")

    # Add Hero 3D Spacecraft + Gold Telemetry Rings + Plasma Plumes for Splash 1
    hero_col = bpy.data.collections.new("HeroShip")
    scene.collection.children.link(hero_col)
    build_ship_delta_interceptor(hero_col, mats)
    # Add prominent twin cobalt solar wing arrays on hero craft for unmistakable silhouette!
    for s in (-1, 1):
        add_box(hero_col, f"HeroSolarWing_{s}", (s * 1.18, -0.45, 0.02), (0.66, 0.56, 0.04), rot=(0, 0, s * -0.18), mat=mats['solar'], bevel=0.008)
        add_box(hero_col, f"HeroSolarSpar_{s}", (s * 1.18, -0.45, 0.05), (0.68, 0.06, 0.04), rot=(0, 0, s * -0.18), mat=mats['titanium'], bevel=0.004)
    pivot = bpy.data.objects.new("HeroPivot", None)
    hero_col.objects.link(pivot)
    for o in list(hero_col.objects):
        if o is not pivot:
            o.parent = pivot
    pivot.location = (0.0, -2.5, 0.48)
    pivot.scale = (1.12, 1.12, 1.12)
    pivot.rotation_euler = Euler((math.radians(56), math.radians(-20), math.radians(-26)), 'XYZ')
    for s in (-1, 1):
        p = add_cyl(hero_col, f"Plume_{s}", (s * 0.22, -1.55, 0.0), radius=0.03, r2=0.17, depth=0.95,
                    verts=16, rot=(math.radians(90), 0, 0), mat=mats['glow_cyan'], bevel=0.0)
        p.parent = pivot
    add_ring(hero_col, "GoldRing1", (0.0, -2.1, 0.52), major_r=1.88, minor_r=0.024, segs=64,
             rot=(math.radians(72), math.radians(-18), 0), mat=mats['gold_pin'])
    add_ring(hero_col, "TitRing2", (0.0, -2.1, 0.52), major_r=2.24, minor_r=0.015, segs=64,
             rot=(math.radians(66), math.radians(22), 0), mat=mats['titanium'])

    scene.render.filepath = os.path.join(BRAND_DIR, "splash_orbital_hero.jpg")
    bpy.ops.render.render(write_still=True)
    print("[POLISH] splash_orbital_hero.jpg OK")

    # 3. Re-render Flagship Adaptive App Icon (1024x1024 master + fg + bg)
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 1024
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    if hasattr(scene.eevee, 'taa_render_samples'):
        scene.eevee.taa_render_samples = 32
    cam_d.lens = 52.0
    cam_o.location = (0, -5.8, 1.15)
    cam_o.rotation_euler = Euler((math.radians(79), 0, 0), 'XYZ')

    # Replace sky with richer icon cobalt-to-cerulean gradient
    sky_old = bpy.data.objects.get("SkyBackdrop")
    if sky_old:
        bpy.data.objects.remove(sky_old, do_unlink=True)
    icon_sky = create_vivid_sky_backdrop_plane(scene.collection, z_y=36.0, dark_top=True)
    earth.location = (1.6, 13.5, -15.4)

    # Pose craft cleanly inside Android adaptive icon 66% safe zone!
    pivot.location = (0.04, -0.55, 0.05)
    pivot.scale = (0.86, 0.86, 0.86)
    pivot.rotation_euler = Euler((math.radians(60), math.radians(-16), math.radians(-38)), 'XYZ')
    for rn in ("GoldRing1", "TitRing2"):
        ro = bpy.data.objects.get(rn)
        if ro:
            bpy.data.objects.remove(ro, do_unlink=True)
    icon_ring = add_ring(hero_col, "IconGoldRing", (0.0, -0.30, 0.08), major_r=1.28, minor_r=0.045, segs=64,
                         rot=(math.radians(78), math.radians(-10), 0), mat=mats['gold_pin'])

    # Save master combined icon
    scene.render.film_transparent = False
    scene.render.filepath = os.path.join(BRAND_DIR, "app_icon_master.png")
    bpy.ops.render.render(write_still=True)

    # Save pure background layer
    for o in hero_col.objects:
        o.hide_render = True
    scene.render.filepath = os.path.join(BRAND_DIR, "ic_launcher_background.png")
    bpy.ops.render.render(write_still=True)

    # Save pure transparent foreground layer
    for o in hero_col.objects:
        o.hide_render = False
    earth.hide_render = True
    icon_sky.hide_render = True
    scene.render.film_transparent = True
    scene.render.filepath = os.path.join(BRAND_DIR, "ic_launcher_foreground.png")
    bpy.ops.render.render(write_still=True)
    print("[POLISH] Adaptive App Icon (master + fg + bg) OK")


if __name__ == "__main__":
    main()
