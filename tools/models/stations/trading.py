"""Trading post: a busy hub. A tall drum with the landing deck on top, a broad cargo ring on four
spokes stacked with bright containers, and four docking arms with beacon-lit collars."""
from math import cos, pi, sin

from kit import TAU

PAINT = dict(accent='18b3c4', box1='ff7a2a', box2='2ec4b6', box3='e8457a', box4='ffc83a', box5='6c7cff')
GLOW = dict(beacon='ffb347', window='7ff0ff', green='7dff8a', red='ff4a4a')

DECK = 52        # landing deck top
RING_IN, RING_OUT = 88, 106


def build(k):
    # Hub drum: a tapered foot, the drum with a window band and an accent belt, and a cap under the deck.
    k.cyl(14, -18, 0, 'hull2', r1=26, n=12, phase=pi/12)
    k.cyl(5, -24, -18, 'dark', n=8)
    k.light(0, 0, -27, 'beacon', 3)
    k.cyl(30, 0, 22, 'hull', n=16, phase=pi/16)
    k.cyl(30.6, 22, 26, 'window', n=16, phase=pi/16)
    k.cyl(30, 26, 34, 'hull', n=16, phase=pi/16)
    k.cyl(31, 34, 39, 'accent', n=16, phase=pi/16)
    k.cyl(30, 39, DECK - 3, 'hull2', r1=36, n=16, phase=pi/16)
    k.deck_disc(40, DECK, 3, n=32)
    # Pad beacons: short masts on the deck rim (thin, so they never look like a deck).
    for i in range(4):
        a = TAU*i/4 + pi/4
        x, y = 41.5*cos(a), 41.5*sin(a)
        k.cbox(x, y, DECK-8, 2, 2, 12, 'dark')
        k.light(x, y, DECK+4, 'green' if i % 2 else 'red', 2.6)

    # Cargo ring with a coloured stripe and lit dock windows on its outer face.
    k.ring(RING_IN, RING_OUT, 18, 30, 'hull', 48, top='hull')
    k.ring(RING_IN-1, RING_IN+3, 30, 32, 'accent', 48)
    k.ring(RING_OUT-.4, RING_OUT+.6, 21, 25, 'window', 48)
    k.ring(RING_IN+4, RING_OUT-6, 14, 18, 'hull2', 48)
    # Panel seams across the ring deck, and a cargo crane gantry over each container yard.
    for i in range(24):
        with k.at(yaw=TAU*i/24 + TAU/48):
            k.box(RING_IN + 1, RING_OUT - 1, -1.5, 1.5, 30, 31, 'hull2')
    for i in range(4):
        with k.at(yaw=TAU*i/4 + pi/4):
            for y in (-14, 14):
                k.box(RING_IN - 2, RING_IN + 2, y - 2, y + 2, 30, 44, 'accent')
                k.box(RING_OUT - 4, RING_OUT, y - 2, y + 2, 30, 44, 'accent')
                k.box(RING_IN - 2, RING_OUT, y - 2, y + 2, 44, 47, 'hull2')
            k.light(RING_OUT - 2, -14, 47, 'beacon', 2.6)
            k.light(RING_OUT - 2, 14, 47, 'beacon', 2.6)
    # Spokes: square-section bridges with a light line down the middle.
    for i in range(4):
        a = TAU*i/4
        with k.at(yaw=a):
            k.box(29, RING_IN+1, -6, 6, 20, 30, 'hull2')
            k.box(29, RING_IN+1, -1.2, 1.2, 30, 31.2, 'window')
    # Container stacks between the spokes: blocks of bright boxes on the ring deck.
    colours = ('box1', 'box2', 'box3', 'box4', 'box5')
    for s in range(4):
        for j in range(4):
            a = TAU*s/4 + pi/4 + (j - 1.5)*.15
            with k.at(yaw=a):
                c = colours[(s*4 + j) % 5]
                k.box(RING_IN+2, RING_IN+9, -5, 5, 30, 37, c)
                if j % 2 == 0:
                    k.box(RING_IN+2, RING_IN+9, -5, 5, 37, 43, colours[(s*4 + j + 2) % 5])
                k.box(RING_IN+10, RING_OUT-1, -5, 5, 30, 35 + 3*(j % 2), colours[(s + j*2 + 1) % 5])
    # Docking arms at the diagonals: a girder, a docking collar and beacon lights at the tip.
    for i in range(4):
        a = TAU*i/4 + pi/4
        with k.at(yaw=a):
            k.box(RING_OUT-2, 118, -6, 6, 19, 28, 'hull2')
            k.box(RING_OUT-2, 118, -2, 2, 28, 29.2, 'accent')
            k.box(116, 124, -9, 9, 15, 32, 'dark')
            k.box(118, 125, -6, 6, 18, 29, 'accent')
            for y in (-8, 8):
                k.light(121, y, 32, 'beacon', 2.6)
    # Ring beacons between the stacks.
    for i in range(8):
        a = TAU*i/8 + TAU/16
        k.light((RING_OUT-2)*cos(a), (RING_OUT-2)*sin(a), 30, 'beacon', 2.4)
