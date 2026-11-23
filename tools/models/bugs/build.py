"""blender --background --factory-startup --python-exit-code 1 --python build.py -- [kind] [--out dir]

The bugs of LUMEN SHARD (docs/planet-plan.md, section 2.3), on the ships' shape kit: one GLB per wing
pose (up, mid, down; the lancer's folded dive as well), named bug_<kind>_<pose>.glb, and the
broodmother's gland sac (bug_sac.glb). Each bug also gets bug_<kind>.bounds.json, the union of its
poses' bounds in glTF's frame, so tools/voxelize.mjs voxelizes every pose in one frame and the body
holds still while the wings beat.

1 Blender unit is 1 texel: the lengths are the models' lengths in texels (voxelize.mjs BUG_LENGTH,
bugs.ts BUGS[].texels)."""
import argparse
import json
import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / 'ships'))
from geometry import Ship  # noqa: E402

LENGTHS = dict(skitter=16, spitter=30, lancer=40, brood=140, sac=8)
MODULES = dict(skitter='skitter', spitter='spitter', lancer='lancer', brood='broodmother', sac='sac')
POSES = dict(skitter=('up', 'mid', 'down'), spitter=('up', 'mid', 'down'), lancer=('up', 'mid', 'down', 'fold'),
             brood=('up', 'mid', 'down'), sac=('',))

# Base colours in sRGB, by role (geometry.py: only engine and glow are emissive): hull, light, accent,
# dark, glass, engine (acid sacs and veins), glow (eyes).
ROLES = ('hull', 'light', 'accent', 'dark', 'glass', 'engine', 'glow')
SWATCHES = {
    # Brown-amber gnats with red eyes.
    'skitter': ('6a5236', 'b0905a', 'e0b04a', '2a2018', '8a9890', 'c8ff5a', 'ff6a3a'),
    # Moss-green, its glands acid yellow-green.
    'spitter': ('3e6040', '86a860', 'cce05a', '1c2a1e', 'b0d0b8', 'd8ff5a', 'fff27a'),
    # Violet-black with red bands and rose eyes.
    'lancer': ('3c3456', '7a6e9a', 'd0485a', '18162a', '9890b8', 'ff6a8a', 'ff9ad0'),
    # Deep teal chitin, pale armour, veins of acid light.
    'brood': ('2c4c4c', '7a9a88', 'a8d05a', '141e20', 'a8c8b8', 'b8ff4a', 'fff06a'),
    'sac': ('6fbf3a', 'a8e05a', 'd8ff6a', '1e2a18', 'b8d8a8', 'b8ff4a', 'f0ff9a'),
}
COLORS = {k: dict(zip(ROLES, v)) for k, v in SWATCHES.items()}


class Bug(Ship):
    """A bug's mesh: the ships' Ship (geometry.py) under a bug's name, length and livery."""

    def __init__(self, kind, pose):
        self.race, self.cls = 'bug', f'{kind}_{pose}' if pose else kind
        self.length, self.colors, self.i = LENGTHS[kind], COLORS[kind], 0
        self.vertices, self.faces, self.roles, self.parts = [], [], [], []


def make_bug(kind, pose):
    import importlib
    b = Bug(kind, pose)
    importlib.import_module(MODULES[kind]).build(b, pose or 'mid')
    return b


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('kind', choices=tuple(LENGTHS) + ('all',), nargs='?')
    parser.add_argument('--out')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    out = Path(args.out) if args.out else HERE.parent / 'out' / 'bugs'
    out.mkdir(parents=True, exist_ok=True)
    for kind in (args.kind,) if args.kind not in (None, 'all') else LENGTHS:
        lo, hi = [1e9]*3, [-1e9]*3
        for pose in POSES[kind]:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            b = make_bug(kind, pose)
            # Bounds in glTF's frame (Y up: Blender's x, z, -y).
            for x, y, z in b.vertices:
                for k, v in enumerate((x, z, -y)):
                    lo[k], hi[k] = min(lo[k], v), max(hi[k], v)
            obj = b.object()
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            name = f'bug_{kind}_{pose}' if pose else f'bug_{kind}'
            path = out / f'{name}.glb'
            bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True,
                                      export_yup=True, export_materials='EXPORT')
            print('EXPORTED', path.name, path.stat().st_size, len(b.vertices), flush=True)
        (out / f'bug_{kind}.bounds.json').write_text(json.dumps({'min': lo, 'max': hi}))


main()
