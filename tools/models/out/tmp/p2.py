p = 'tools/models/ships/kit.py'
s = open(p, encoding='utf8').read()
a = s.index("    path, radii = [], []\n    for i in range(n):\n        a = pi*(i+.35)")
b = s.index("    sweep(s, name, path, radii, paint, sides, mirror=mirror)\n\n\ndef box")
s = s[:a] + """    path, radii = [], []
    for i in range(n):
        a = pi*(i+.5)/n
        ca, k = cos(a), sin(a)**(2/power)
        path.append((c[0] - rx*(abs(ca)**(2/power))*(1 if ca > 0 else -1), c[1], c[2]))
        radii.append((ry*k, rz*k))
""" + s[b:]
open(p, 'w', encoding='utf8', newline='\n').write(s)

p = 'tools/models/ships/build.py'
s = open(p, encoding='utf8').read()
s = s.replace('''"""blender --background --factory-startup --python-exit-code 1 --python build.py -- [race [class]]

With no arguments, rebuild the fleet in review order. Ship modules can also be
used in an open file: make_ship(race, cls).object() adds one mesh to the scene.
"""
import argparse
import importlib
''', '''"""blender --background --factory-startup --python-exit-code 1 --python build.py -- [race [class]] [--redesign] [--out dir]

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
''')
s = s.replace('''def make_ship(race, cls):
    ship = Ship(race, cls, LENGTHS[cls], COLORS[race])
    importlib.import_module(race).build(ship)
    return ship
''', '''REDESIGNED = json.loads((HERE / 'redesign.json').read_text())


def make_ship(race, cls, redesign=True):
    ship = Ship(race, cls, LENGTHS[cls], COLORS[race])
    new = redesign and cls in REDESIGNED.get(race, ())
    importlib.import_module(f'v2.{race}' if new else race).build(ship)
    return ship
''')
s = s.replace('''    parser.add_argument('race', choices=ORDER, nargs='?')
    parser.add_argument('cls', choices=LENGTHS, nargs='?')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    out = HERE.parent / 'out' / 'ships'
    out.mkdir(parents=True, exist_ok=True)
    for race in (args.race,) if args.race else ORDER:
        for cls in (args.cls,) if args.cls else LENGTHS:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            obj = make_ship(race, cls).object()''', '''    parser.add_argument('race', choices=ORDER + ('all',), nargs='?')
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
            obj = make_ship(race, cls, args.redesign).object()''')
assert '--redesign' in s and 'REDESIGNED' in s and "ORDER + ('all',)" in s
open(p, 'w', encoding='utf8', newline='\n').write(s)
