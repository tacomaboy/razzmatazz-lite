"""Pirate den: a raider nest bolted onto a hollowed asteroid. A ring of jagged scrap spikes and a
red-and-black hazard collar round the rock, mismatched habitat cans strapped on at odd angles,
a scaffold landing deck on top, a big twin-gun turret, a ram-spiked docking spar, a jagged
antenna cluster and red warning lights. Built at twice the stations' detail (drawn at half
scale), and never tinted: a den has no lawful owner's colours."""
from math import cos, pi, sin

from kit import TAU, rock

PAINT = dict(rock='8a6a56', rock2='6a5246', rust='d0642c', scrap='8a93a3', scrap2='b8a888',
             red='e0303c', hazard='f3c34a', black='22232b')
GLOW = dict(redlight='ff3a2a', window='ffa040', green='9aff6a')

DECK = 46


def build(k):
    # Laid out at full size, then shrunk to the den's old footprint.
    with k.at(scale=.62):
        _build(k)


def spike(k, x, y, z, a, tilt, length, base, role):
    """A four-sided scrap spike from (x, y, z), pointing out along bearing a, raised by tilt."""
    d = (cos(a)*cos(tilt), sin(a)*cos(tilt), sin(tilt))
    s = (-sin(a), cos(a), 0)
    u = (-cos(a)*sin(tilt), -sin(a)*sin(tilt), cos(tilt))
    ring = lambda c, w: [tuple(c[i] + s[i]*sx*w + u[i]*sz*w for i in range(3)) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    p0 = (x, y, z)
    p1 = tuple(p0[i] + d[i]*length for i in range(3))
    k.solid([ring(p0, base/2), ring(p1, 1.4)], role)


def _build(k):
    # The asteroid, and a red-and-black hazard collar bolted round its waist.
    rock(k, 0, 0, 10, 30, 26, 24, 'rock', seed=808, n=14, rings=8, rough=.32, seam=('rock2', 4))
    for i in range(12):
        a0 = TAU*i/12
        k.ring(25, 32, 8, 14, 'red' if i % 2 else 'black', 2, a0, a0 + TAU/12)
    # Jagged spikes round the collar, alternating scrap and rust, raked at different angles.
    for i in range(9):
        a = TAU*i/9 + .2
        spike(k, 30*cos(a), 30*sin(a), 11, a, (-.25, .15, .45)[i % 3], 9 + 4*(i % 2), 6, 'scrap' if i % 2 else 'rust')
    # Bolted-on habitat cans, each a different scrap colour, with lit portholes and strap bands.
    cans = [(-24, -8, 22, 0.3, 'rust', 22), (22, 12, 22, -0.5, 'scrap', 20), (4, -22, 24, 1.2, 'hazard', 18)]
    for x, y, z, yaw, role, length in cans:
        with k.at(x=x, y=y, z=z, yaw=yaw, pitch=pi/2):
            k.cyl(7, -length/2, length/2, role, n=8, phase=pi/8, top='black', bottom='black')
            k.cyl(7.8, -3, 0, 'black', n=8, phase=pi/8)
        with k.at(x=x, y=y, z=z, yaw=yaw):
            for t in (-length/4, length/4):
                k.cbox(t, 0, 6, 3.6, 3, 3, 'window')
    # Scaffold landing deck on top: four struts, a hazard-striped square deck.
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.beam((sx*10, sy*9, 26), (sx*16, sy*16, DECK - 3), 4, 4, 'black')
    k.cbox(0, 0, DECK - 7, 40, 40, 4, 'scrap')
    k.deck_rect(46, 46, DECK, 3, deck='black', mark='hazard', edge='black', band=4)
    for sx, sy, role in ((-1, -1, 'redlight'), (1, 1, 'redlight'), (1, -1, 'green')):
        k.light(sx*24, sy*24, DECK - 2, role, 3.4)
    # Two big raked raider fins on the flanks, red with a black stripe.
    for sy in (-1, 1):
        k.poly([(-20, sy*24), (8, sy*24), (-6, sy*40), (-30, sy*44)], 20, 25, 'red')
        k.poly([(-14, sy*26), (-6, sy*26), (-16, sy*40), (-24, sy*41)], 25, 26.5, 'black')
    # Big twin-gun turret on the rock's flank.
    with k.at(x=26, y=-16, z=26, yaw=-0.6):
        k.cyl(8, 0, 6, 'black', n=8)
        k.cbox(0, 0, 6, 16, 14, 8, 'red')
        k.cbox(0, 0, 14, 10, 10, 2, 'black')
        for y in (-3.5, 3.5):
            k.box(6, 24, y - 2, y + 2, 8, 12, 'black')
            k.box(21, 26, y - 2.6, y + 2.6, 7.4, 12.6, 'scrap2')
    # Jagged antenna cluster with red lights.
    for x, y, h, lean in ((-28, 14, 26, -.3), (-20, 26, 20, -.25)):
        k.beam((x, y, 24), (x + lean*h, y, 24 + h), 3.4, 3.4, 'scrap2')
        k.light(x + lean*h, y, 24 + h, 'redlight', 4)
    # Docking spar with a ram spike and a red light.
    k.beam((24, 18, 10), (38, 26, 8), 5, 5, 'scrap')
    k.cbox(38, 26, 3, 10, 10, 10, 'red')
    spike(k, 42, 28, 8, .55, 0, 8, 7, 'scrap2')
    k.light(38, 26, 13, 'redlight', 4)
    # Under-rock thruster block with a hot glow.
    k.cbox(0, 4, -16, 14, 12, 6, 'black')
    k.light(0, 4, -18, 'window', 4)
