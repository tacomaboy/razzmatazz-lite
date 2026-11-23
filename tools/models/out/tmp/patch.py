"""Scratch helper: py patch.py <race> <file with new class functions> [old=>new replacements file]
Replaces everything from 'def build(s):' on with the new functions plus the ALL table, and lists
the race's ten classes in redesign.json."""
import json
import sys

race, new = sys.argv[1], open(sys.argv[2], encoding='utf8').read()
p = f'tools/models/ships/v2/{race}.py'
t = open(p, encoding='utf8').read()
i = t.index('\ndef build(s):') if '\nALL = dict(' not in t else t.index('\nALL = dict(')
tail = '''

ALL = dict(fighter=fighter, shuttle=shuttle, transport=transport, freighter=freighter, frigate=frigate,
           destroyer=destroyer, cruiser=cruiser, battlecruiser=battlecruiser, carrier=carrier,
           dreadnought=dreadnought)


def build(s):
    ALL[s.cls](s)
'''
t = t[:i].rstrip('\n') + '\n\n\n' + new.strip('\n') + tail
open(p, 'w', encoding='utf8').write(t)
p = 'tools/models/ships/redesign.json'
j = json.load(open(p))
j[race] = ['fighter', 'shuttle', 'transport', 'freighter', 'frigate', 'destroyer', 'cruiser', 'battlecruiser',
           'carrier', 'dreadnought']
lines = ['{'] + [f'  "{k}": {json.dumps(v)},' for k, v in j.items()]
lines[-1] = lines[-1].rstrip(',')
open(p, 'w').write('\n'.join(lines) + '\n}\n')
