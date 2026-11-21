"""blender --background --factory-startup --python-exit-code 1 --python build.py -- [type ...]

Builds the eight station types (one module each) and exports
tools/models/out/stations/station_<type>.glb, voxelized by tools/voxelize.mjs at one texel per
Blender unit. With no arguments, builds them all. In an open Blender file:
make('trading').object() adds one station to the scene.
"""
import importlib
import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from kit import BASE, PAD_GLOW, Kit

TYPES = ('trading', 'military', 'research', 'shipyard', 'refinery', 'sensor', 'mining', 'den')


def make(kind):
    mod = importlib.import_module(kind)
    importlib.reload(mod)
    kit = Kit(f'station_{kind}', {**BASE, **mod.PAINT}, {**mod.GLOW, 'pad': PAD_GLOW})
    mod.build(kit)
    return kit


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = HERE.parent / 'out' / 'stations'
    out.mkdir(parents=True, exist_ok=True)
    for kind in args or TYPES:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        obj = make(kind).object()
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        path = out / f'station_{kind}.glb'
        bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True,
                                  export_yup=True, export_materials='EXPORT')
        d = obj.dimensions
        print(f'EXPORTED {path.name} {d.x:.0f}x{d.y:.0f}x{d.z:.0f} faces={len(obj.data.polygons)}', flush=True)


if __name__ == '__main__':
    main()
