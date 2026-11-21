"""Military outpost: an armoured, stepped octagonal keep with the landing deck on its crown, four
heavy bastion arms ending in twin-gun battery towers, hangar mouths lit along the keep's flanks,
red armour bands and an armoured keel below."""
from math import cos, pi, sin

from kit import TAU

PAINT = dict(armour='c63c3c', gun='3b4252', plate='7d8798')
GLOW = dict(red='ff4040', hangar='ffb347', amber='ffd166', window='9fe8ff')

DECK = 118
OCT = pi/8   # flat faces toward the axes


def build(k):
    # Keel: an inverted, stepped octagonal pyramid with a red beacon at the bottom.
    k.cyl(18, -34, -18, 'plate', r1=44, n=8, phase=OCT)
    k.cyl(44, -18, 0, 'hull2', r1=64, n=8, phase=OCT)
    k.light(0, 0, -37, 'red', 4)
    # Keep: three stepped armoured tiers with red bands and window slits.
    k.cyl(66, 0, 34, 'hull', r1=62, n=8, phase=OCT, top='plate')
    k.cyl(67, 14, 20, 'armour', n=8, phase=OCT)
    k.cyl(54, 34, 70, 'hull', r1=50, n=8, phase=OCT, top='plate')
    k.cyl(51.5, 56, 60, 'window', n=8, phase=OCT)
    k.cyl(42, 70, DECK - 14, 'hull', r1=38, n=8, phase=OCT)
    # Upper tier: armour ribs up each face and a lit command-window band.
    for i in range(8):
        with k.at(yaw=TAU*i/8):
            k.beam((39.6, 0, 72), (35.6, 0, DECK - 16), 5, 5, 'plate')
    k.cyl(40.6, 88, 92, 'window', r1=39.8, n=8, phase=OCT)
    k.cyl(39.8, DECK - 22, DECK - 18, 'armour', r1=39, n=8, phase=OCT)
    k.cyl(39, DECK - 14, DECK - 3, 'armour', r1=44, n=4, phase=pi/4)
    k.deck_rect(58, 58, DECK, 3)
    # Corner beacon masts at the deck's corners (thin).
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.cbox(sx*32.5, sy*32.5, DECK-10, 3, 3, 14, 'gun')
            k.light(sx*32.5, sy*32.5, DECK+4, 'red', 3)
    # Bastion arms on the four axes: a tapered armoured wing, a battery tower at the end.
    for i in range(4):
        with k.at(yaw=TAU*i/4):
            k.poly([(50, -24), (88, -16), (88, 16), (50, 24)], 2, 30, 'hull2', top='plate')
            k.poly([(50, -24), (88, -16), (88, 16), (50, 24)], 30, 33, 'armour')
            # Hangar mouth on the keep's lower tier, under the arm's root: dark bay, lit threshold.
            # (on the diagonal faces instead, see below)
            # Battery tower: octagonal drum with a turret on top.
            k.cyl(22, -10, 34, 'hull', n=8, x=98, phase=OCT, top='plate')
            k.cyl(23, 8, 13, 'armour', n=8, x=98, phase=OCT)
            k.cyl(16, 34, 42, 'gun', n=8, x=98, phase=OCT)
            k.cbox(98, 0, 42, 20, 22, 12, 'plate')
            k.cbox(98, 0, 54, 14, 14, 2, 'armour')
            for y in (-6, 6):
                k.box(106, 126, y-2, y+2, 45, 49, 'gun')
                k.box(121, 127, y-2.5, y+2.5, 44.5, 49.5, 'plate')
            k.light(98, -12, 50, 'amber', 2.6)
            k.light(98, 12, 50, 'amber', 2.6)
    # Hangar mouths on the four diagonal faces of the lower tier: a dark recess with a lit lip.
    for i in range(4):
        a = TAU*i/4 + pi/4
        with k.at(yaw=a):
            k.box(57, 66, -16, 16, 3, 24, 'dark')
            k.box(60, 69, -18, 18, 2, 4, 'hangar')
            k.box(60, 69, -18, -16, 4, 26, 'gun')
            k.box(60, 69, 16, 18, 4, 26, 'gun')
            k.box(60, 69, -18, 18, 24, 27, 'gun')
    # Point-defence turrets on the middle tier's diagonals.
    for i in range(4):
        a = TAU*i/4 + pi/4
        with k.at(yaw=a):
            k.cyl(7, 70, 76, 'gun', n=8, x=44)
            k.cbox(44, 0, 76, 10, 10, 6, 'plate')
            for y in (-2.5, 2.5):
                k.box(48, 60, y-1.2, y+1.2, 78, 80.4, 'gun')
