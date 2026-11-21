"""
The jump gate, built in Blender (run headless; see tools/models/README.md):

    blender --background --python tools/models/jump_gate.py

Two parts, exported separately so the game can turn one inside the other:
  - the frame (out/jump_gate_frame.glb): a faceted outer ring with eight clamp pylons, panelling,
    running lights and radiator fins. It stays still.
  - the ring (out/jump_gate_ring.glb): twelve emitter segments with violet emitter crystals facing
    the opening and cyan light strips on both faces. The game spins it about the through-axis.

One Blender unit is one voxel texel in the game (tools/voxelize.mjs voxelizes both at 1 texel per
unit, so they stay aligned), drawn at GATE_SCALE (2.9 world units per texel, src/game/world.ts). The
ring lies in Blender's X-Z plane and ships pass along Y. Both parts are symmetric about the origin,
which the voxelizer takes as each model's pivot. The opening is ~74 texels in radius (~215 world
units: the game's GATE_OPEN is 205), and the frame reaches ~141 (as the original gate did).

Also writes out/jump_gate.blend (the ring keyframed through one turn, to look at in Blender) and
out/jump_gate_preview.png.
"""
import math
import os

import bmesh
import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def srgb(c):
    """sRGB 0..255 -> linear 0..1 (Blender colours are linear)."""
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def material(name, rgb, emit=None, strength=0.0, metal=0.55, rough=0.45):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*[srgb(v) for v in rgb], 1.0)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*[srgb(v) for v in emit], 1.0)
        b.inputs["Emission Strength"].default_value = strength
    return m


HULL = material("gate_hull", (92, 100, 116))
PANEL = material("gate_panel", (148, 156, 170), rough=0.35)
TRIM = material("gate_trim", (44, 48, 58), metal=0.7)
HAZARD = material("gate_hazard", (214, 150, 40), metal=0.2, rough=0.6)
RING = material("ring_metal", (176, 182, 196), rough=0.3)
RING_DARK = material("ring_dark", (60, 64, 78), metal=0.7)
CYAN = material("light_cyan", (60, 220, 255), emit=(90, 230, 255), strength=6.0)
AMBER = material("light_amber", (255, 150, 40), emit=(255, 160, 50), strength=6.0)
VIOLET = material("light_violet", (190, 120, 255), emit=(200, 140, 255), strength=8.0)


def collection(name):
    c = bpy.data.collections.new(name)
    scene.collection.children.link(c)
    return c


def link(coll, name, bm, mat):
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(mat)
    coll.objects.link(ob)
    return ob


def sweep(coll, name, profile, a0, a1, steps, mat):
    """A closed (r, y) profile swept about the Y axis from angle a0 to a1 (radians)."""
    bm = bmesh.new()
    full = abs((a1 - a0) - 2 * math.pi) < 1e-6
    count = steps if full else steps + 1
    rings = []
    for i in range(count):
        a = a0 + (a1 - a0) * i / steps
        ca, sa = math.cos(a), math.sin(a)
        rings.append([bm.verts.new((r * ca, y, r * sa)) for (r, y) in profile])
    n = len(profile)
    for i in range(steps):
        A = rings[i]
        B = rings[(i + 1) % count] if full else rings[i + 1]
        for k in range(n):
            k2 = (k + 1) % n
            bm.faces.new((A[k], A[k2], B[k2], B[k]))
    if not full:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    return link(coll, name, bm, mat)


def arcs(coll, name, profile, count, span, mat, offset=0.0, steps=4):
    """`count` arcs of `span` radians, evenly spaced (the first centred on `offset`)."""
    for i in range(count):
        mid = offset + i * 2 * math.pi / count
        sweep(coll, f"{name}_{i:02d}", profile, mid - span / 2, mid + span / 2, steps, mat)


def block(coll, name, r, a, y, size, mat):
    """A box at radius r, angle a (radians), depth y; size = (radial, depth, tangential)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    ca, sa = math.cos(a), math.sin(a)
    rot = Matrix(((ca, 0.0, -sa, 0.0), (0.0, 1.0, 0.0, 0.0), (sa, 0.0, ca, 0.0), (0.0, 0.0, 0.0, 1.0)))
    bmesh.ops.transform(bm, matrix=rot, verts=bm.verts)
    bmesh.ops.translate(bm, vec=(r * ca, y, r * sa), verts=bm.verts)
    return link(coll, name, bm, mat)


deg = math.radians

# ------------------------------------------------------------------------------------------------
# Frame
# ------------------------------------------------------------------------------------------------
frame = collection("Frame")

# The main ring: a chamfered section, faceted (32 sides) so it reads crisply as voxels.
sweep(frame, "hull", [(96, -20), (102, -28), (124, -28), (128, -22), (128, 22), (124, 28), (102, 28), (96, 20)],
      0, 2 * math.pi, 32, HULL)
# A darker collar inside it, behind the turning ring.
sweep(frame, "collar", [(92, -13), (96, -13), (96, 13), (92, 13)], 0, 2 * math.pi, 32, TRIM)
# Raised panels on both faces, between the pylons.
for side, (y0, y1) in (("front", (28, 30)), ("back", (-30, -28))):
    arcs(frame, f"panel_{side}", [(106, y0), (121, y0), (121, y1), (106, y1)], 16, deg(17), PANEL, offset=deg(11.25))
    # Running lights round the inner edge: 32 dashes of cyan.
    arcs(frame, f"lights_{side}", [(98.5, y0), (101, y0), (101, y1 + 0.6 * (1 if y1 > 0 else -1)), (98.5, y1 + 0.6 * (1 if y1 > 0 else -1))],
         32, deg(6), CYAN, offset=deg(5.625), steps=2)

# Eight clamp pylons: the four cardinal ones heavier, with hazard bands and amber tip lights.
for k in range(8):
    a = deg(45 * k)
    heavy = k % 2 == 0
    w, d = (26, 92) if heavy else (18, 76)
    block(frame, f"pylon_{k}", 128, a, 0, (24, d, w), HULL)
    block(frame, f"pylon_cap_{k}", 139, a, 0, (4, d - 14, w - 6), TRIM)
    for s in (1, -1):
        block(frame, f"pylon_band_{k}_{s}", 128, a, s * (d / 2 - 6), (25, 3, w + 1), HAZARD)
        block(frame, f"pylon_light_{k}_{s}", 139.5, a, s * (d / 2 - 2), (3, 3, 4 if heavy else 3), AMBER)
    if not heavy:
        # Sensor spines on the diagonal pylons, reaching out along the through-axis.
        for s in (1, -1):
            block(frame, f"spine_{k}_{s}", 132, a, s * 46, (4, 20, 4), TRIM)
            block(frame, f"spine_tip_{k}_{s}", 132, a, s * 56.5, (3, 3, 3), CYAN)

# Radiator fins round the outer rim, three between each pair of pylons.
for k in range(8):
    for j in (-1, 0, 1):
        block(frame, f"fin_{k}_{j + 1}", 130, deg(45 * k + 22.5 + 9 * j), 0, (5, 34, 2.5), TRIM)

# ------------------------------------------------------------------------------------------------
# Ring (turns)
# ------------------------------------------------------------------------------------------------
ring = collection("Ring")
SEG = 12
for i in range(SEG):
    mid = deg(15 + 30 * i)  # gaps at 0, 30, 60... degrees
    sweep(ring, f"segment_{i:02d}", [(79, -14), (81, -17), (89, -17), (91, -14), (91, 14), (89, 17), (81, 17), (79, 14)],
          mid - deg(13), mid + deg(13), 6, RING)
    # The emitter crystal facing the opening, set in a dark housing.
    block(ring, f"housing_{i:02d}", 77.5, mid, 0, (4, 18, 12), RING_DARK)
    block(ring, f"crystal_{i:02d}", 74.5, mid, 0, (4, 10, 7), VIOLET)
    # Light strips on both faces, off-centre so the turning reads at a glance.
    for s in (1, -1):
        sweep(ring, f"strip_{i:02d}_{'f' if s > 0 else 'b'}", [(84, s * 17), (87, s * 17), (87, s * 18.6), (84, s * 18.6)],
              mid - deg(11), mid + deg(4), 3, CYAN)
    # A latch block at one end of each segment.
    block(ring, f"latch_{i:02d}", 85, mid + deg(10), 0, (10, 36, 4), RING_DARK)


# ------------------------------------------------------------------------------------------------
# Export
# ------------------------------------------------------------------------------------------------
def export(coll, path):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in coll.objects:
        ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True,
                              export_yup=True, export_materials="EXPORT")
    print("EXPORTED", path, os.path.getsize(path))


export(frame, os.path.join(OUT, "jump_gate_frame.glb"))
export(ring, os.path.join(OUT, "jump_gate_ring.glb"))

# ------------------------------------------------------------------------------------------------
# A .blend to look at (the ring turning once over 10 s) and a still preview
# ------------------------------------------------------------------------------------------------
pivot = bpy.data.objects.new("RingPivot", None)
scene.collection.objects.link(pivot)
for ob in ring.objects:
    ob.parent = pivot
scene.frame_start, scene.frame_end = 1, 240
pivot.rotation_euler = (0, 0, 0)
pivot.keyframe_insert("rotation_euler", frame=1)
pivot.rotation_euler = (0, 2 * math.pi, 0)
pivot.keyframe_insert("rotation_euler", frame=241)
for fc in pivot.animation_data.action.fcurves if hasattr(pivot.animation_data.action, "fcurves") else []:
    for kp in fc.keyframe_points:
        kp.interpolation = "LINEAR"
pivot.rotation_euler = (0, deg(8), 0)

world = bpy.data.worlds.new("Space")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.004, 0.004, 0.012, 1)
scene.world = world
sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
sun.data.energy = 4.0
sun.rotation_euler = (deg(50), deg(10), deg(35))
scene.collection.objects.link(sun)
cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
cam.data.lens = 45
scene.collection.objects.link(cam)
cam.location = (260, -330, 170)
direction = -cam.location.normalized()
cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
scene.camera = cam
scene.render.resolution_x, scene.render.resolution_y = 1200, 900
for engine in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT", "BLENDER_WORKBENCH"):
    try:
        scene.render.engine = engine
        break
    except TypeError:
        continue
scene.render.filepath = os.path.join(OUT, "jump_gate_preview.png")
try:
    bpy.ops.render.render(write_still=True)
    print("RENDERED", scene.render.engine, scene.render.filepath)
except Exception as ex:  # noqa: BLE001 - a preview is a nice-to-have
    print("RENDER FAILED", ex)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "jump_gate.blend"))
print("SAVED", os.path.join(OUT, "jump_gate.blend"))
