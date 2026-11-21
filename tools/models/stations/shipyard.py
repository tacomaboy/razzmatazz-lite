"""Shipyard: a long, open slipway a capital ship could sit in. Two armoured side walls carry crane
rails, five gantry arches span the slip (two with travelling cranes), and a capital hull is on the
ways: plated and painted at the stern, bare ribs on a keel toward the open bow end, with welding
lights. A control block at the stern end carries the landing deck."""
from math import cos, pi, sin

from kit import TAU

PAINT = dict(accent='ff9f1c', rail='4a5468', cradle='ffd23c', wall='c8d0dc', primer='3fb3a8', rib='e8edf5',
             keel='2c6e8f')
GLOW = dict(slip='6ff3ff', amber='ffb347', red='ff4a4a', green='7dff8a', weld='e6fbff')

L = 262          # overall length (X)
X0, X1 = -L/2, L/2
HALF = 34        # half width to the walls' outer faces
WALL = 11        # wall thickness
TOP = 16         # wall top
DECK = 58        # landing deck on the control block
BLOCK = 58       # control block length (at the +X end)


def build(k):
    slip_end = X1 - BLOCK
    # Side walls: armoured, chamfered at the open (bow) end, with a lit slip-edge line.
    for s in (-1, 1):
        inner, outer = s*(HALF - WALL), s*HALF
        k.poly([(X0 + 14, inner), (slip_end, inner), (slip_end, outer), (X0, outer)], 0, TOP, 'wall', top='hull2')
        k.poly([(X0 + 14, inner), (slip_end, inner), (slip_end, outer), (X0, outer)], TOP, TOP + 2, 'accent')
        k.box(X0 + 16, slip_end, inner, inner - s*2, 6, 10, 'slip')
        # Crane rail on the wall top and buttresses on the outside.
        k.box(X0 + 18, slip_end, s*(HALF - 7), s*(HALF - 3), TOP + 2, TOP + 4, 'rail')
        for x in range(int(X0) + 30, int(slip_end) - 4, 28):
            k.poly([(x - 6, outer), (x + 6, outer), (x + 4, outer + s*7), (x - 4, outer + s*7)], 0, TOP - 6, 'hull2')
            k.light(x, outer + s*6, TOP - 4, 'amber', 2.6)
        # Bow lights at the open end.
        k.light(X0 + 3, s*(HALF - 4), TOP + 2, 'red' if s < 0 else 'green', 3.4)
    # Slip floor: a low open keel trough (dark) with yellow cradle blocks a hull would sit on.
    k.box(X0 + 10, slip_end, -(HALF - WALL), HALF - WALL, -6, 0, 'dark')
    for x in range(int(X0) + 24, int(slip_end) - 8, 22):
        k.box(x - 4, x + 4, -12, 12, 0, 5, 'cradle')
        k.box(x - 4, x + 4, -3, 3, 5, 8, 'rail')
    k.box(X0 + 10, slip_end, -1.5, 1.5, 0, 2, 'slip')
    # The capital hull on the ways, bow toward the open end (-X): an arrowhead plan, two stepped
    # decks with a racing stripe, a bridge tower aft and engine bells at the stern; the bow third is
    # still bare frames over the keel, with weld lights.
    stern = slip_end - 6
    hw = 18
    k.box(X0 + 22, stern, -3, 3, 5, 10, 'keel')
    k.poly([(stern, -hw), (stern, hw), (-30, hw), (-70, 6), (-70, -6), (-30, -hw)], 8, 24, 'primer')
    k.poly([(stern, -hw + .5), (stern, hw - .5), (-30, hw - .5), (-70, 5.5), (-70, -5.5), (-30, -hw + .5)], 14, 18, 'keel')
    k.poly([(stern - 4, -12), (stern - 4, 12), (-24, 12), (-52, 4), (-52, -4), (-24, -12)], 24, 31, 'rib')
    k.box(-52, stern - 4, -2, 2, 31, 32, 'accent')
    k.box(stern - 30, stern - 12, -8, 8, 31, 40, 'rib')
    k.box(stern - 30.6, stern - 29, -6, 6, 35, 38, 'slip')
    for y in (-10, 0, 10):
        k.box(stern, stern + 4, y - 4, y + 4, 12, 20, 'keel')
    for x in range(-80, int(X0) + 26, -12):
        f = max(.35, 1 - (-80 - x)/90)
        w, z = 6*f + 2, 8 + 14*f
        k.box(x - 1.5, x + 1.5, -w, -w + 3, 8, z, 'rib')
        k.box(x - 1.5, x + 1.5, w - 3, w, 8, z, 'rib')
        k.box(x - 1.5, x + 1.5, -w, w, z - 3, z, 'rib')
    for x, y, z in ((-74, -7, 20), (-98, 6, 16), (-66, 8, 24)):
        k.light(x, y, z, 'weld', 3)
    # Three tall gantry cranes straddling the slip: splayed legs on the walls, a cross beam, and a
    # trolley with a hook block over the hull.
    for j, x in enumerate((-96, -38, 20)):
        for sy in (-1, 1):
            k.poly([(x - 7, sy*(HALF - 2)), (x + 7, sy*(HALF - 2)), (x + 4, sy*(HALF - 9)), (x - 4, sy*(HALF - 9))], TOP, TOP + 2, 'rail')
            k.beam((x, sy*(HALF - 5), TOP + 2), (x, sy*(HALF - 7), 44), 5, 5, 'accent')
        k.box(x - 4, x + 4, -HALF + 2, HALF - 2, 44, 50, 'hull2')
        k.box(x - 4.6, x + 4.6, -HALF + 2, HALF - 2, 46, 48, 'accent')
        k.box(x - 6, x + 6, -7 + 9*(j - 1), 7 + 9*(j - 1), 40, 44, 'rail')
        k.box(x - 1.5, x + 1.5, -1.5 + 9*(j - 1), 1.5 + 9*(j - 1), 34, 40, 'rail')
        k.box(x - 3.5, x + 3.5, -3.5 + 9*(j - 1), 3.5 + 9*(j - 1), 30, 34, 'cradle')
        k.light(x, -(HALF - 4), 51, 'amber', 3)
        k.light(x, HALF - 4, 51, 'amber', 3)
    # Control block at the stern end: full width, stepped, window band, landing deck on top.
    k.box(slip_end, X1 - 4, -HALF - 6, HALF + 6, -8, 44, 'hull', top='hull2')
    k.box(slip_end - 1, X1 - 3, -HALF - 6.6, HALF + 6.6, 30, 34, 'slip')
    k.box(slip_end + 4, X1, -HALF + 2, HALF - 2, 44, DECK - 3, 'hull2')
    k.box(X1 - 4, X1, -HALF - 2, HALF + 2, 14, 20, 'accent')
    k.deck_rect(BLOCK - 8, 2*HALF - 6, DECK, 3, x=slip_end + 4 + (BLOCK - 8)/2)
    # Slip-facing control windows on the block.
    k.box(slip_end - 1.4, slip_end, -20, 20, 38, 42, 'slip')
    # Under-keel spine for depth from the side views.
    k.box(X0 + 30, X1 - 20, -14, 14, -14, -6, 'hull2')
    k.box(X0 + 34, X1 - 24, -6, 6, -18, -14, 'rail')
