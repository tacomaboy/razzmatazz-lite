"""Mining platform: a long gantry bridge straddling a captured asteroid held by four grapple
claws, a drill rig bored into the rock with a hot glowing bit, ore conveyors running out to two
hoppers on legs at the ends, and the control house with the landing deck at the middle top."""
from math import cos, pi, sin

from kit import TAU, rock

PAINT = dict(rock='a5826a', rock2='7d6252', accent='ffb020', belt='3a3f4c', hopper='4ad8a0', claw='596278')
GLOW = dict(ore='6ff0ff', hot='ffb040', amber='ffe08a', red='ff4a4a')

DECK = 54
BRIDGE = 36      # bridge top


def build(k):
    # The captured asteroid, with ore seams, and two smaller rocks.
    rock(k, 0, 0, 2, 34, 30, 22, 'rock', seed=7, n=14, rings=7, rough=.3, seam=('ore', 7))
    rock(k, -6, 22, -4, 14, 12, 10, 'rock2', seed=11, n=10, rings=5, rough=.35, seam=('ore', 9))
    rock(k, 10, -24, -6, 12, 11, 9, 'rock2', seed=19, n=10, rings=5, rough=.35)
    # Grapple claws: four arms from the bridge clamping the rock's flanks.
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.beam((sx*22, sy*12, BRIDGE - 4), (sx*30, sy*26, 12), 5, 5, 'claw')
            k.beam((sx*30, sy*26, 12), (sx*22, sy*24, -4), 4.5, 4.5, 'accent')
    # Gantry bridge: a long box girder on two A-frame legs.
    k.box(-78, 78, -9, 9, BRIDGE - 8, BRIDGE, 'hull', top='hull2')
    k.box(-78, 78, -9.6, 9.6, BRIDGE - 5, BRIDGE - 3, 'accent')
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.beam((sx*44, sy*8, BRIDGE - 8), (sx*44, sy*22, -16), 5, 5, 'hull2')
        k.box(sx*44 - 4, sx*44 + 4, -24, 24, -20, -15, 'claw')
    # Drill rig: a housing under the control house driving a bit down into the rock.
    k.cyl(10, 4, BRIDGE - 8, 'claw', n=8, phase=pi/8)
    k.cyl(10.6, 14, 18, 'accent', n=8, phase=pi/8)
    k.cyl(5, -6, 4, 'hot', r1=9, n=8)
    # Control house with the landing deck on top.
    k.cbox(0, 0, BRIDGE, 46, 36, DECK - 3 - BRIDGE, 'hull')
    k.box(-23.6, 23.6, -18.6, 18.6, BRIDGE + 6, BRIDGE + 9, 'amber')
    k.deck_rect(52, 42, DECK, 3)
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.light(sx*27, sy*22, DECK - 4, 'red', 3)
    # Ore conveyors along the bridge top, out to the hoppers.
    for s in (-1, 1):
        k.box(s*22, s*64, -4, 4, BRIDGE, BRIDGE + 3, 'belt')
        for x in range(26, 64, 8):
            k.box(s*x - 1.5, s*x + 1.5, -4, 4, BRIDGE + 3, BRIDGE + 5, 'ore')
        # Hopper on four legs at the bridge end: a tapered bin full of glowing ore.
        hx = s*68
        for lx in (-7, 7):
            for ly in (-7, 7):
                k.box(hx + lx - 1.5, hx + lx + 1.5, ly - 1.5, ly + 1.5, -18, 24, 'claw')
        k.cyl(13, 24, 44, 'hopper', r1=15, n=4, x=hx, phase=pi/4)
        k.cyl(13.6, 30, 33, 'accent', n=4, x=hx, phase=pi/4)
        k.cyl(9, 4, 24, 'hopper', r1=13, n=4, x=hx, phase=pi/4)
        k.cyl(11, 43, 45, 'ore', n=4, x=hx, phase=pi/4)
        k.light(hx + s*12, 0, 46, 'amber', 2.6)
