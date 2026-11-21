"""blender --background --factory-startup --python-exit-code 1 --python build.py -- [race [class]]

With no arguments, rebuild the fleet in review order. Ship modules can also be
used in an open file: make_ship(race, cls).object() adds one mesh to the scene.
"""
import argparse
import importlib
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


def make_ship(race, cls):
    ship = Ship(race, cls, LENGTHS[cls], COLORS[race])
    importlib.import_module(race).build(ship)
    return ship


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('race', choices=ORDER, nargs='?')
    parser.add_argument('cls', choices=LENGTHS, nargs='?')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    out = HERE.parent / 'out' / 'ships'
    out.mkdir(parents=True, exist_ok=True)
    for race in (args.race,) if args.race else ORDER:
        for cls in (args.cls,) if args.cls else LENGTHS:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            obj = make_ship(race, cls).object()
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            path = out / f'{race}_{cls}.glb'
            bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB',
                                      use_selection=True, export_yup=True, export_materials='EXPORT')
            print('EXPORTED', path.name, path.stat().st_size, flush=True)


if __name__ == '__main__':
    main()
