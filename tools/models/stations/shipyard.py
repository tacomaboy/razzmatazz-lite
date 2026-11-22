"""Shipyard: an open space dock. A long cage of gantries floating in space (four longerons, square
bulkhead frames, X-braced flanks, open at the bow end), a capital hull under construction held in
it by cradle arms (plated and painted at the stern, bare ribs toward the bow), and the dock's
control block at the stern with the landing deck on top and a docking spire hanging under it.

Moving parts: two gantry cranes running up and down the frame's top rails, and the weld lights on
the bare ribs flickering (with spark emitters there)."""
from math import cos, pi, radians, sin

from kit import TAU

PAINT = dict(accent='ff9f1c', rail='4a5468', cradle='ffd23c', frame='c8d0dc', primer='3fb3a8', rib='e8edf5',
             keel='2c6e8f')
GLOW = dict(slip='6ff3ff', amber='ffb347', red='ff4a4a', green='7dff8a', weld='e6fbff')

X0, X1 = -125, 125
HW = 34          # half width to the longerons' centres
ZT, ZB = 26, -22  # top and bottom longerons' centres
BLOCK = 80       # control block from here to X1
DECK = 50
FRAMES = (-118, -78, -38, 2, 42)


def build(k, S):
    # Longerons: four girders the length of the dock, rails on the top two.
    for y in (-HW, HW):
        k.truss((X0 + 4, y, ZT), (BLOCK + 2, y, ZT), 5, 'accent')
        k.truss((X0 + 4, y, ZB), (BLOCK + 2, y, ZB), 5, 'frame')
        k.box(X0 + 6, BLOCK, y - 1.5, y + 1.5, ZT + 2.5, ZT + 3.5, 'rail')
    # Bulkhead frames, with lights at their top corners; X-braces down the flanks and under.
    for x in FRAMES:
        for y in (-HW, HW):
            k.beam((x, y, ZB), (x, y, ZT), 5, 5, 'frame')
            k.light(x, y, ZT + 3.5, 'amber', 2.6)
        k.beam((x, -HW, ZT), (x, HW, ZT), 5, 5, 'frame')
        k.beam((x, -HW, ZB), (x, HW, ZB), 5, 5, 'frame')
    for xa, xb in zip(FRAMES, FRAMES[1:] + (BLOCK,)):
        for y in (-HW, HW):
            k.beam((xa + 2, y, ZB + 2), (xb - 2, y, ZT - 2), 3, 3, 'rail')
        k.beam((xa + 2, -HW + 2, ZB), (xb - 2, HW - 2, ZB), 3, 3, 'rail')
    # Bow end: navigation lights on the open frame.
    k.light(X0 + 4, -HW, ZT - 1.5, 'red', 3.4)
    k.light(X0 + 4, HW, ZT - 1.5, 'green', 3.4)
    k.light(X0 + 4, -HW, ZB - 1.5, 'red', 3.4)
    k.light(X0 + 4, HW, ZB - 1.5, 'green', 3.4)

    # The capital hull under construction, bow toward the open end: arrowhead plan, stepped decks,
    # a racing stripe, a bridge tower and engine bells; the bow third still bare ribs on a keel.
    stern, hw = 64, 18
    k.box(-104, stern, -3, 3, -14, -9, 'keel')
    k.poly([(stern, -hw), (stern, hw), (-24, hw), (-60, 6), (-60, -6), (-24, -hw)], -10, 6, 'primer')
    k.poly([(stern, -hw + .5), (stern, hw - .5), (-24, hw - .5), (-60, 5.5), (-60, -5.5), (-24, -hw + .5)], -4, 0, 'keel')
    k.poly([(stern - 4, -12), (stern - 4, 12), (-18, 12), (-44, 4), (-44, -4), (-18, -12)], 6, 12, 'rib')
    k.box(-44, stern - 4, -2, 2, 12, 13, 'accent')
    k.box(stern - 28, stern - 10, -8, 8, 12, 20, 'rib')
    k.box(stern - 28.6, stern - 27, -6, 6, 15, 18, 'slip')
    k.solid([[(-24, -hw, -10), (stern, -hw, -10), (stern, hw, -10), (-24, hw, -10)],
              [(-14, -8, -16), (stern - 6, -8, -16), (stern - 6, 8, -16), (-14, 8, -16)]], 'primer')
    for y in (-10, 0, 10):
        k.tube((stern, y, -2), (stern + 7, y, -2), 4, 'keel', r1=5.5, n=8)
    for x in range(-68, -104, -10):
        f = max(.4, 1 - (-68 - x)/60)
        w, z = 6*f + 3, -6 + 14*f
        k.box(x - 1.5, x + 1.5, -w, -w + 3, -10, z, 'rib')
        k.box(x - 1.5, x + 1.5, w - 3, w, -10, z, 'rib')
        k.box(x - 1.5, x + 1.5, -w, w, z - 3, z, 'rib')
    # Cradle arms from the bottom longerons to the keel, and hold-down struts from the top.
    for x in (-50, 0, 44):
        for s in (-1, 1):
            k.beam((x, s*HW, ZB), (x, s*8, -15), 3.4, 3.4, 'cradle')
    for x in (-86, -20):
        k.beam((x, -HW, ZT), (x, -6, 4 if x > -60 else -2), 3, 3, 'cradle')

    # Control block at the stern: window bands, the deck on top, tapering underneath to a spire.
    k.box(BLOCK + 2, X1 - 1, -HW - 2, HW + 2, 6, DECK - 6, 'hull', top='hull2')
    k.box(BLOCK + 1, X1, -HW - 2.6, HW + 2.6, 28, 32, 'slip')
    k.box(BLOCK + .6, BLOCK + 2, -20, 20, 36, 40, 'slip')
    k.box(BLOCK + 4, X1 - 3, -HW + 2, HW - 2, DECK - 6, DECK - 3, 'hull2')
    k.box(X1 - 3, X1 + 1, -HW - 2, HW + 2, 12, 18, 'accent')
    k.deck_rect(X1 - BLOCK - 8, 2*HW - 4, DECK, 3, x=(BLOCK + 4 + X1 - 3)/2)
    k.solid([[(BLOCK + 2, -HW - 2, 6), (X1 - 1, -HW - 2, 6), (X1 - 1, HW + 2, 6), (BLOCK + 2, HW + 2, 6)],
             [(BLOCK + 12, -14, -24), (X1 - 9, -14, -24), (X1 - 9, 14, -24), (BLOCK + 12, 14, -24)]], 'hull2')
    cx = (BLOCK + X1)/2 + 1
    k.cyl(10, -30, -24, 'accent', n=10, x=cx, r1=12)
    k.cyl(2, -56, -30, 'rail', r1=8, n=8, x=cx)
    k.light(cx, 0, -59, 'red', 3)
    for s in (-1, 1):
        k.light(X1 - 1, s*(HW + 1), DECK - 8, 'amber', 3)

    # Block detail: dark panel bays with window rows down both flanks, an orange stripe, hatch frames.
    for sy in (-1, 1):
        y = sy*(HW + 2)
        for x0 in (BLOCK + 6, BLOCK + 20, X1 - 16):
            k.box(x0, x0 + 10, y - sy*.6, y + sy*.8, 10, 24, 'rail')
            for z in (13, 18):
                k.box(x0 + 2, x0 + 8, y + sy*.6, y + sy*1.2, z, z + 2.4, 'slip')
        k.box(BLOCK + 2, X1 - 1, y - sy*.4, y + sy*1, 36, 40, 'accent')
    for x0 in (BLOCK + 8, BLOCK + 26):
        k.box(x0, x0 + 12, -10, 10, 5.4, 6, 'rail')
    # Hull plates and containers stacked on the bottom girders, waiting to go on.
    cols = ('accent', 'primer', 'cradle', 'keel')
    for j, x in enumerate((-110, -100, -16, -6, 28)):
        for sy in (-1, 1):
            k.box(x - 4, x + 4, sy*HW - 6, sy*HW + 6, ZB + 2.5, ZB + 9, cols[(j + (sy > 0)) % 4])
            if j % 2 == 0:
                k.box(x - 4, x + 4, sy*HW - 5, sy*HW + 5, ZB + 9, ZB + 14, cols[(j + 2) % 4])
    # Moving parts --------------------------------------------------------------------------------
    for i, (x, run, period, phase) in enumerate(((-96, 58, 16, 0), (-26, 64, 13, .45))):
        with k.part(f'crane{i}', x, 0, ZT + 3.5, slide=(run, 0, 0), period=period, phase=phase):
            # A gantry: legs on the rails, a yellow bridge across, a trolley and hook block.
            for s in (-1, 1):
                k.cbox(0, s*HW, 0, 12, 7, 3.5, 'rail')
                k.solid([[(-5, s*HW - 2.5, 3.5), (5, s*HW - 2.5, 3.5), (5, s*HW + 2.5, 3.5), (-5, s*HW + 2.5, 3.5)],
                         [(-3, s*HW - 2, 16), (3, s*HW - 2, 16), (3, s*HW + 2, 16), (-3, s*HW + 2, 16)]], 'accent')
                k.light(0, s*(HW + 3), 18, 'amber', 2.6)
            k.box(-4, 4, -HW - 3, HW + 3, 16, 21, 'cradle')
            k.box(-4.6, 4.6, -HW + 4, HW - 4, 17.5, 19.5, 'rail')
            yt = 8*(1 - 2*i)
            k.cbox(0, yt, 13, 9, 9, 3, 'rail')
            k.cbox(0, yt, -10, 2, 2, 23, 'rail')
            k.cbox(0, yt, -15, 7, 7, 5, 'cradle')
    with k.part('weld', 0, 0, 0, blink=0.17, duty=0.45):
        for x, y, z in ((-72, -7, 2), (-90, 6, -2), (-62, 8, 4)):
            k.light(x, y, z, 'weld', 3)
    for x, y, z in ((-72, -7, 3), (-90, 6, -1)):
        k.fx('sparks', x, y, z, 0, 0, 1, rate=16)

    # Docking, fitted 2026-11-21 to the half-size station (STATION_SCALE 2.25): each pad takes anything up to
    # a frigate; one berth 3 texels off the frame's side, one off its closed end, so a cruiser lies
    # clear alongside: there is no longer room for one down each side.
    k.pad('pad1', 92.7, -27, DECK, 0)
    k.pad('pad2', 92.7, 27, DECK, 0)
    k.berth('berth1', 1.6, 38, 34, pi)
    k.berth('berth2', -123.3, 0, 30, -pi/2)
