"""Refinery: a cracking tower crowned by the landing deck, rising from an octagonal process
platform ringed by three big spherical tanks and two banks of upright tanks, fat pipe runs
between them, and two tall flare stacks burning off gas."""
from math import cos, pi, sin

from kit import TAU

PAINT = dict(floor='8c97aa', tank='f2f4f7', tank2='ff8c42', pipe='5b6478', accent='ffc43d', stripe='2fb7c4')
GLOW = dict(flare='ff7a2a', flare2='fff0a0', window='ffd890', red='ff4a4a')

DECK = 62
PLAT = 8


def build(k):
    # Process platform: an octagon slab with a darker underside and a keel.
    k.cyl(76, 0, PLAT, 'hull2', n=8, phase=pi/8, top='floor')
    k.cyl(76.6, PLAT - 3, PLAT - 1, 'stripe', n=8, phase=pi/8)
    k.cyl(48, -12, 0, 'dark', r1=72, n=8, phase=pi/8)
    k.cyl(16, -18, -12, 'pipe', r1=22, n=8, phase=pi/8)
    # Cracking tower: banded column flaring into the landing deck.
    for z0, z1, role in ((PLAT, 20, 'hull'), (20, 24, 'accent'), (24, 36, 'hull'), (36, 40, 'accent'), (40, 50, 'hull')):
        k.cyl(15, z0, z1, role, n=12)
    k.cyl(15.5, 28, 31, 'window', n=12)
    k.cyl(15, 50, DECK - 3, 'hull2', r1=28, n=16, phase=pi/16)
    k.deck_disc(30, DECK, 3, n=32)
    # Three big spherical tanks on legs with pipe runs to the tower.
    for i in range(3):
        a = TAU*i/3 + pi/6
        x, y = 50*cos(a), 50*sin(a)
        k.cyl(9, PLAT, PLAT + 8, 'pipe', n=8, x=x, y=y)
        k.dome(17, PLAT + 20, 16, 'tank', n=16, x=x, y=y)
        k.dome(17, PLAT + 20, -14, 'tank2', n=16, x=x, y=y)
        k.cyl(17.4, PLAT + 18, PLAT + 22, 'stripe', n=16, x=x, y=y)
        k.light(x, y, PLAT + 37, 'red', 2.8)
        with k.at(yaw=a):
            k.box(14, 36, -3, 3, PLAT + 10, PLAT + 16, 'pipe')
            k.box(14, 36, -3.4, 3.4, PLAT + 2, PLAT + 6, 'accent')
    # Two banks of upright tanks between the spheres.
    for i in range(3):
        a = TAU*i/3 + pi/6 + pi/3
        with k.at(yaw=a):
            for dx, dy in ((40, -10), (40, 10), (58, -10), (58, 10)):
                k.cyl(7, PLAT, PLAT + 22, 'tank2' if (dx + dy) % 4 else 'tank', n=10, x=dx, y=dy, top='pipe')
                k.cyl(7.4, PLAT + 15, PLAT + 17.5, 'tank', n=10, x=dx, y=dy)
            k.box(16, 62, -2, 2, PLAT + 22, PLAT + 25, 'pipe')
    # Flare stacks: the tallest things after the deck tower, burning at the top (kept under the
    # deck's height and slim, so the docking autopilot never takes one for a pad).
    for i, a in enumerate((pi*0.95, pi*1.75)):
        x, y = 66*cos(a), 66*sin(a)
        top = DECK - 6 - 6*i
        k.cbox(x, y, PLAT, 9, 9, 10, 'pipe')
        k.cyl(2.4, PLAT + 10, top - 6, 'pipe', n=8, x=x, y=y)
        for z in (PLAT + 18, PLAT + 32):
            k.cyl(3.2, z, z + 3, 'accent', n=8, x=x, y=y)
        k.cyl(2.4, top - 6, top - 2, 'flare', r1=3.4, n=8, x=x, y=y)
        k.cyl(3.4, top - 2, top + 3, 'flare2', r1=1.6, n=8, x=x, y=y)
    # Loading dock on one side, edge lights.
    with k.at(yaw=-pi/2):
        k.box(70, 88, -14, 14, 0, PLAT + 2, 'hull')
        k.box(72, 86, -11, 11, PLAT + 2, PLAT + 3, 'accent')
        for y in (-12, -4, 4, 12):
            k.light(87, y, PLAT + 3, 'window', 2.4)
