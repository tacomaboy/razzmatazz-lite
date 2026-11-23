"""blender --background --factory-startup --python-exit-code 1 --python build.py -- [race [class]] [--redesign] [--out dir]

With no arguments, rebuild the fleet in review order. race may be 'all', class a comma list.
Ship modules can also be used in an open file: make_ship(race, cls).object() adds one mesh to
the scene.

--redesign builds the ships listed in redesign.json from their race's new generator
(v2/<race>.py on kit.py, see REDESIGN.md) and everything else from the sleek one, so a race
can be rebuilt a class at a time. Without it every ship is today's published design.
"""
import argparse
import importlib
import json
import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from geometry import Ship
from liveries import COLORS

LENGTHS = dict(fighter=20, shuttle=22, transport=30, freighter=52, frigate=72,
               destroyer=84, cruiser=120, battlecruiser=180, carrier=260, dreadnought=340)
ORDER = ('helios', 'vex', 'ossar', 'morvak', 'kaelos', 'thyren', 'nadir', 'dreyne', 'ixara')


REDESIGNED = json.loads((HERE / 'redesign.json').read_text())


def make_ship(race, cls, redesign=True):
    ship = Ship(race, cls, LENGTHS[cls], COLORS[race])
    new = redesign and cls in REDESIGNED.get(race, ())
    importlib.import_module(f'v2.{race}' if new else race).build(ship)
    return ship


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('race', choices=ORDER + ('all',), nargs='?')
    parser.add_argument('cls', nargs='?')
    parser.add_argument('--redesign', action='store_true')
    parser.add_argument('--out')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    out = Path(args.out) if args.out else HERE.parent / 'out' / 'ships'
    out.mkdir(parents=True, exist_ok=True)
    classes = args.cls.split(',') if args.cls else LENGTHS
    assert all(c in LENGTHS for c in classes), f'unknown class in {classes}'
    for race in (args.race,) if args.race not in (None, 'all') else ORDER:
        for cls in classes:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            obj = make_ship(race, cls, args.redesign).object()
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            path = out / f'{race}_{cls}.glb'
            bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB',
                                      use_selection=True, export_yup=True, export_materials='EXPORT')
            print('EXPORTED', path.name, path.stat().st_size, flush=True)


if __name__ == '__main__':
    main()
