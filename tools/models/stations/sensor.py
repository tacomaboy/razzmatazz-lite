"""Sensor array: a tall tapering tower with the landing deck at its crown, three big dishes on
outrigger arms around its middle (tilted out and up), three tall lattice masts above the deck with
cross arrays and glowing tips, and a downward listening dish under the root. Every member is
at least three texels thick so nothing breaks up into specks."""
from math import cos, pi, sin

from kit import TAU

PAINT = dict(dish='f4f7fb', dish2='8fa2c0', accent='2fb0ff', mast='5c6680')
GLOW = dict(tip='ff5ad1', blue='7fe6ff', amber='ffcf5c', red='ff4a4a')

DECK = 190


def dish(k, r, depth, role, rim_role, feed_len, n=16):
    """A bowl opening toward +Z at the local origin, with a feed horn on a tripod."""
    # A shallow two-facet bowl: big flat facets shade evenly (a finely curved shell speckles).
    prof = [(0, 0), (r*.45, depth*.3), (r, depth), (r, depth + 3), (r - 3.5, depth + 3), (r*.45, depth*.3 + 3.5), (0, 3.5)]
    k.lathe(prof, role, n, roles=[role, role, rim_role, rim_role, role, role, role])
    for i in range(3):
        a = TAU*i/3
        k.beam((r*.8*cos(a), r*.8*sin(a), depth*.6 + 2), (0, 0, feed_len), 2.4, 2.4, 'mast')
    k.cyl(3.2, feed_len - 1, feed_len + 4, 'blue', n=8)


def build(k):
    # Root: a downward listening dish and a tapered foot.
    with k.at(z=-14, pitch=pi):
        dish(k, 30, 9, 'dish', 'accent', 22)
    k.cyl(10, -14, 0, 'mast', r1=16, n=8)
    # Tower: tapering octagonal shaft in bands, with lit window strips.
    bands = [(0, 40, 22, 19, 'hull'), (40, 46, 19.5, 19.5, 'accent'), (46, 96, 19, 15, 'hull'),
             (96, 102, 15.5, 15.5, 'accent'), (102, 150, 15, 12, 'hull'), (150, 156, 12.5, 12.5, 'accent'),
             (156, DECK - 14, 12, 12, 'hull')]
    for z0, z1, r0, r1, role in bands:
        k.cyl(r0, z0, z1, role, r1=r1, n=8, phase=pi/8)
    for i in range(4):
        a = TAU*i/4
        with k.at(yaw=a):
            k.box(13.6, 16, -1.6, 1.6, 108, 146, 'blue')
            k.box(17.4, 20, -1.6, 1.6, 52, 92, 'blue')
    # Crown: flares into the deck.
    k.cyl(12, DECK - 14, DECK - 3, 'hull2', r1=34, n=16, phase=pi/16)
    k.deck_disc(36, DECK, 3, n=32)
    # Three outrigger arms with big dishes, tilted out and up.
    for i in range(3):
        a = TAU*i/3
        with k.at(yaw=a):
            k.box(14, 92, -4, 4, 70, 80, 'hull2')
            k.box(14, 92, -1.5, 1.5, 80, 81.6, 'accent')
            k.beam((16, 0, 40), (70, 0, 72), 4, 4, 'mast')
            k.cyl(9, 62, 84, 'mast', n=8, x=98)
            with k.at(x=98, z=84, pitch=0.6):
                dish(k, 36, 11, 'dish', 'accent', 30)
            k.light(98, 0, 60, 'amber', 3)
    # Three lattice masts above the deck (thick members) with cross arrays and glowing tips.
    for i in range(3):
        a = TAU*i/3 + pi/3
        x, y = 28*cos(a), 28*sin(a)
        with k.at(x=x, y=y, yaw=a):
            k.box(-1.5, 1.5, -1.5, 1.5, DECK - 6, DECK + 58, 'mast')
            for j, z in enumerate((DECK + 16, DECK + 32, DECK + 46)):
                w = 22 - 6*j
                k.box(-1.5, 1.5, -w/2, w/2, z, z + 3, 'dish2' if j % 2 else 'accent')
            k.light(0, 0, DECK + 59.5, 'tip', 3)
    # Deck beacons.
    for i in range(6):
        a = TAU*i/6
        k.light(37*cos(a), 37*sin(a), DECK - 5, 'red' if i % 2 else 'amber', 2.6)
