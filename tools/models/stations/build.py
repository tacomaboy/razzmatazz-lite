"""blender --background --factory-startup --python-exit-code 1 --python build.py -- [type[:style] ...]

Builds the eight station types (one module each, laid out there, drawn through a style.Style) and
exports tools/models/out/stations/station_<type>.glb, voxelized by tools/voxelize.mjs at one texel
per Blender unit. Moving parts (kit.part) are exported as station_<type>_<part>.glb, and
station_<type>.parts.json lists them (pivot and turn in the station's Blender frame, motion) with
the particle emitters (kit.fx); the voxelizer turns that into the game's sidecar. With no
arguments, builds them all. In an open Blender file: make('trading').object() adds one station.
"""
import importlib
import json
import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from kit import BASE, PAD_GLOW, Kit
from style import STYLES

TYPES = ('trading', 'military', 'research', 'shipyard', 'refinery', 'sensor', 'mining', 'den')


def make(kind, style='default'):
    mod = importlib.import_module(kind)
    importlib.reload(mod)
    S = STYLES[style]
    name = f'station_{kind}' if style == 'default' else f'station_{kind}_{style}'
    kit = Kit(name, {**BASE, **mod.PAINT, **S.paint}, {**mod.GLOW, **S.glow, 'pad': PAD_GLOW})
    mod.build(kit, S)
    return kit


def export(obj, path):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True,
                              export_yup=True, export_materials='EXPORT')


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = HERE.parent / 'out' / 'stations'
    out.mkdir(parents=True, exist_ok=True)
    for spec in args or TYPES:
        kind, _, style = spec.partition(':')
        bpy.ops.wm.read_factory_settings(use_empty=True)
        kit = make(kind, style or 'default')
        obj = kit.object()
        export(obj, out / f'{kit.name}.glb')
        d = obj.dimensions
        parts = []
        for p in kit.parts:
            pid = f"{kit.name}_{p['name']}"
            export(kit.part_object(p), out / f'{pid}.glb')
            parts.append(dict(model=pid, at=p['at'], yaw=p['yaw'], motion=p['motion']))
        pts = [dict(name=pt['name'], at=pt['at'][:], cap=pt['cap'], yaw=pt['yaw'], app=pt['app']) for pt in kit.points]
        (out / f'{kit.name}.parts.json').write_text(json.dumps(dict(parts=parts, fx=kit.emitters, points=pts), indent=1))
        print(f'EXPORTED {kit.name}.glb {d.x:.0f}x{d.y:.0f}x{d.z:.0f} faces={len(obj.data.polygons)} '
              f'parts={len(parts)} fx={len(kit.emitters)} points={len(pts)}', flush=True)


if __name__ == '__main__':
    main()
