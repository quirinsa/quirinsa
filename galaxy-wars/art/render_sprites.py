"""
Galaxy Wars sprite renderer — turns a 3D model into rotation sprite sheets for the game.

Usage (Blender 4.x, headless):
  blender -b -P art/render_sprites.py -- --model art/models/falcon.glb --name falcon --kind ships
  blender -b -P art/render_sprites.py -- --model art/models/mite.glb --name mite --kind npcs --frames 32

Outputs into client/public/sprites/:
  <name>.png          base color sheet (frames in a grid, transparent background)
  <name>_accent.png   white mask of faction-colored parts (materials named ACCENT*), ships only
  manifest.json       updated entry the game reads at startup

Model conventions (tell the artist / AI tool):
  * glTF/GLB, any scale (auto-fitted), origin roughly at the ship's center
  * NOSE POINTS ALONG +X in Blender, top of the ship faces +Z
  * materials whose name starts with "ACCENT" get the faction color in-game (paint them light gray)
  * engines: an emissive material named "ENGINE*" is fine; the game adds its own glow on top
"""
import argparse
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--model", required=True)
ap.add_argument("--name", required=True)
ap.add_argument("--kind", choices=["ships", "npcs"], default="ships")
ap.add_argument("--frames", type=int, default=64, help="rotation steps (64 = smooth, 32 = smaller)")
ap.add_argument("--size", type=int, default=256, help="frame size in px")
ap.add_argument("--tilt", type=float, default=32.0, help="camera tilt from straight-down, degrees (0 = pure top-down)")
ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "..", "client", "public", "sprites"))
ap.add_argument("--samples", type=int, default=32)
ap.add_argument("--restyle", action="store_true", help='repaint all materials in the "Hard Neon" palette (see art/STYLE.md)')
ap.add_argument("--alien-color", default="#9dff6a", help="base color for --restyle on NPCs (hex)")
args = ap.parse_args(argv)
os.makedirs(args.out, exist_ok=True)

# ---------------------------------------------------------------- scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items.keys() else "BLENDER_EEVEE"
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = args.size
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "Standard"
try:
    scene.eevee.taa_render_samples = args.samples
except AttributeError:
    pass

ext = os.path.splitext(args.model)[1].lower()
if ext in (".glb", ".gltf"):
    bpy.ops.import_scene.gltf(filepath=args.model)
elif ext == ".fbx":
    bpy.ops.import_scene.fbx(filepath=args.model)
elif ext == ".obj":
    bpy.ops.wm.obj_import(filepath=args.model)
else:
    sys.exit(f"unsupported model format: {ext}")

meshes = [o for o in scene.objects if o.type == "MESH"]
if not meshes:
    sys.exit("no meshes in model")

# pivot empty that we rotate per frame; normalize size so the model fits the frame
pivot = bpy.data.objects.new("pivot", None)
scene.collection.objects.link(pivot)
roots = [o for o in scene.objects if o.parent is None and o is not pivot]
for o in roots:
    o.parent = pivot
bpy.context.view_layer.update()
pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
center = (lo + hi) / 2
radius = max((p - center).length for p in pts)
for o in roots:
    o.location -= center
pivot.scale = (1 / radius,) * 3

# camera: orthographic, tilted so the ship reads as 3D, fixed while the ship spins
cam_data = bpy.data.cameras.new("cam")
cam_data.type = "ORTHO"
cam_data.ortho_scale = 2.15
cam = bpy.data.objects.new("cam", cam_data)
scene.collection.objects.link(cam)
tilt = math.radians(args.tilt)
cam.location = (0, -math.sin(tilt) * 10, math.cos(tilt) * 10)
cam.rotation_euler = (tilt, 0, 0)
scene.camera = cam

# fixed studio lighting: warm key from upper-left, cool rim from behind, soft fill
def light(name, kind, energy, rot, color):
    d = bpy.data.lights.new(name, kind)
    d.energy = energy
    d.color = color
    o = bpy.data.objects.new(name, d)
    o.rotation_euler = [math.radians(a) for a in rot]
    scene.collection.objects.link(o)
    return o

light("key", "SUN", 4.0, (40, -20, -35), (1.0, 0.96, 0.9))
light("rim", "SUN", 3.0, (-60, 0, 160), (0.6, 0.8, 1.0))
light("fill", "SUN", 0.8, (70, 30, 120), (0.8, 0.85, 1.0))
world = bpy.data.worlds.new("w")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[1].default_value = 0.25
scene.world = world

# ---------------------------------------------------------------- "Hard Neon" restyle (art/STYLE.md)
def hex_rgb(h):
    h = h.lstrip("#")
    # sRGB hex → linear (Blender works in linear color)
    return tuple(((int(h[i : i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4))

def principled(name, color, metallic=0.6, rough=0.45, emit=None, strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    if emit is not None:
        key = "Emission Color" if "Emission Color" in b.inputs else "Emission"
        b.inputs[key].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = strength
    return m

def luminance(mat):
    try:
        c = mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    except Exception:
        return 0.3

if args.restyle:
    hull_dark, hull_light = hex_rgb("#3A4252"), hex_rgb("#6B778C")
    alien = hex_rgb(args.alien_color)
    cache = {}
    def styled(mat):
        n = (mat.name if mat else "").upper()
        if n.startswith("ACCENT"):
            mat.name = "ACCENT"  # keep for the mask pass
            return principled("ACCENT", hex_rgb("#D0D0D0"), 0.3, 0.4)
        if n.startswith("ENGINE"):
            return cache.setdefault("ENGINE", principled("ENGINE", hex_rgb("#EFFFFF"), 0, 0.3, hex_rgb("#EFFFFF"), 6))
        if n.startswith("GLASS"):
            return cache.setdefault("GLASS", principled("GLASS", hex_rgb("#59D6FF"), 0.1, 0.1, hex_rgb("#1A6A9A"), 0.6))
        if n.startswith("GLOW"):
            return cache.setdefault("GLOW", principled("GLOW", alien, 0, 0.4, alien, 5))
        if n.startswith("PANEL"):
            return cache.setdefault("PANEL", principled("PANEL", hex_rgb("#9AA6BA"), 0.7, 0.35))
        if args.kind == "npcs":
            t = min(1.0, luminance(mat) * 2) if mat else 0.5
            return principled("ALIEN", tuple(c * (0.25 + 0.35 * t) for c in alien), 0.2, 0.5)
        t = min(1.0, luminance(mat) * 2.5) if mat else 0.5
        return principled("HULL", tuple(a + (b - a) * t for a, b in zip(hull_dark, hull_light)), 0.65, 0.42)
    for o in meshes:
        if not o.material_slots:
            o.data.materials.append(None)
        for slot in o.material_slots:
            old = slot.material
            slot.material = styled(old)
            if old and old.name.upper().startswith("ACCENT"):
                slot.material.name = "ACCENT"
        for poly in o.data.polygons:
            poly.use_smooth = False  # faceted look

# ---------------------------------------------------------------- materials for the accent pass
accent_mats = {m for o in meshes for m in o.data.materials if m and m.name.upper().startswith("ACCENT")}

def emission_mat(name, color):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs[0].default_value = (*color, 1)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(em.outputs[0], out.inputs[0])
    return m

black = emission_mat("_mask_black", (0, 0, 0))
white = emission_mat("_mask_white", (1, 1, 1))
original = {o.name: [s.material for s in o.material_slots] for o in meshes}

def set_mask_materials(on):
    for o in meshes:
        for i, slot in enumerate(o.material_slots):
            if on:
                slot.material = white if original[o.name][i] in accent_mats else black
            else:
                slot.material = original[o.name][i]

# ---------------------------------------------------------------- render frames → sheet
cols = int(math.ceil(math.sqrt(args.frames)))
rows = int(math.ceil(args.frames / cols))

def render_sheet(path):
    sheet = np.zeros((rows * args.size, cols * args.size, 4), dtype=np.float32)
    tmp = os.path.join(bpy.app.tempdir or "/tmp", "_gw_frame.png")
    for i in range(args.frames):
        # frame i = heading i/frames * 360°, measured clockwise on screen from +X — the same
        # convention as the game (atan2 with y pointing down). A negative Z spin is clockwise from above.
        pivot.rotation_euler = (0, 0, -2 * math.pi * i / args.frames)
        scene.render.filepath = tmp
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(tmp, check_existing=False)
        px = np.array(img.pixels[:], dtype=np.float32).reshape(args.size, args.size, 4)[::-1]  # flip to top-down rows
        bpy.data.images.remove(img)
        r, c = divmod(i, cols)
        sheet[r * args.size : (r + 1) * args.size, c * args.size : (c + 1) * args.size] = px
        print(f"  frame {i + 1}/{args.frames}", flush=True)
    out = bpy.data.images.new("sheet", cols * args.size, rows * args.size, alpha=True)
    out.pixels = sheet[::-1].ravel()
    out.filepath_raw = path
    out.file_format = "PNG"
    out.save()
    bpy.data.images.remove(out)

base_png = f"{args.name}.png"
print(f"rendering {args.name} base sheet ({args.frames} frames)…")
render_sheet(os.path.join(args.out, base_png))
accent_png = None
if args.kind == "ships" and accent_mats:
    print("rendering accent mask…")
    set_mask_materials(True)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0
    render_sheet(os.path.join(args.out, f"{args.name}_accent.png"))
    accent_png = f"{args.name}_accent.png"
    set_mask_materials(False)

# ---------------------------------------------------------------- manifest
mf_path = os.path.join(args.out, "manifest.json")
manifest = json.load(open(mf_path)) if os.path.exists(mf_path) else {"ships": {}, "npcs": {}}
manifest.setdefault(args.kind, {})[args.name] = {
    "sheet": base_png,
    "accent": accent_png,
    "frames": args.frames,
    "cols": cols,
    "size": args.size,
    # rendered size relative to the game's collision size; tweak if a ship looks too big/small
    "scale": 1.0,
}
json.dump(manifest, open(mf_path, "w"), indent=2)
print(f"done → {args.out}/{base_png}")
