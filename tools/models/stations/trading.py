"""Trading post: a busy docking hub hanging in space. A drum hub with the landing deck on top and a
long docking spire underneath; a broad cargo wheel on four spokes and four under-braces, stacked
with bright containers; four docking arms with beacon-lit collars.

Moving parts: a docking ring turning round the hub's waist with cargo pods on its arms, guide
lights running up the hub toward the pad, and the spire's beacon flashing on the beat."""
from math import cos, pi, radians, sin

from kit import TAU

PAINT = dict(accent='18b3c4', box1='ff7a2a', box2='2ec4b6', box3='e8457a', box4='ffc83a', box5='6c7cff')
GLOW = dict(beacon='ffb347', window='7ff0ff', green='7dff8a', red='ff4a4a')

DECK = 52        # landing deck top
RING_IN, RING_OUT = 88, 106
COLOURS = ('box1', 'box2', 'box3', 'box4', 'box5')


def build(k, S):
    # Hub drum: window band, accent belt, flaring into the deck.
    S.drum(k, 30, 0, 22, 'hull')
    S.drum(k, 30.6, 22, 26, 'window')
    S.drum(k, 30, 26, 34, 'hull')
    S.drum(k, 31, 34, 39, 'accent')
    S.drum(k, 30, 39, DECK - 3, 'hull2', r1=36)
    k.deck_disc(40, DECK, 3, n=32)
    for i in range(4):
        a = TAU*i/4 + pi/4
        x, y = 41.5*cos(a), 41.5*sin(a)
        k.cbox(x, y, DECK-8, 2, 2, 12, 'dark')
        k.light(x, y, DECK+4, 'green' if i % 2 else 'red', 2.6)
    # Underside: the hub tapers into a docking collar and a long spire with antenna fins.
    S.drum(k, 18, -30, 0, 'hull2', r1=30)
    S.drum(k, 21, -34, -30, 'accent')
    S.drum(k, 12, -40, -34, 'dark', r1=16)
    k.cyl(1.4, -84, -40, 'hull2', r1=10, n=8)
    for z in (-52, -66):
        k.cyl(6, z - 3, z, 'accent', n=8, r1=7.4)
    for i in range(3):
        a = TAU*i/3
        k.beam((5*cos(a), 5*sin(a), -60), (16*cos(a), 16*sin(a), -76), 3, 3, 'hull2')
        k.light(16*cos(a), 16*sin(a), -78, 'beacon', 2.4)

    # Cargo wheel: a ring with a stripe, lit dock windows, panel seams, crane gantries over the yards.
    S.ring(k, RING_IN, RING_OUT, 18, 30, 'hull', 48, top='hull')
    k.ring(RING_IN-1, RING_IN+3, 30, 32, 'accent', 48)
    k.ring(RING_OUT-.4, RING_OUT+.6, 21, 25, 'window', 48)
    k.lathe([(RING_IN+4, 18), (RING_OUT-4, 18), (RING_OUT-8, 12), (RING_IN+8, 12)], 'hull2', 48)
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
    # Spokes on top, and under-braces from the hub's collar up to the wheel (it hangs, nothing under it).
    for i in range(4):
        with k.at(yaw=TAU*i/4):
            k.box(29, RING_IN+1, -6, 6, 20, 30, 'hull2')
            k.box(29, RING_IN+1, -1.2, 1.2, 30, 31.2, 'window')
            k.beam((20, 0, -30), (RING_IN + 4, 0, 14), 4, 4, 'accent')
    # Container stacks between the spokes.
    for s in range(4):
        for j in range(4):
            a = TAU*s/4 + pi/4 + (j - 1.5)*.15
            with k.at(yaw=a):
                c = COLOURS[(s*4 + j) % 5]
                k.box(RING_IN+2, RING_IN+9, -5, 5, 30, 37, c)
                if j % 2 == 0:
                    k.box(RING_IN+2, RING_IN+9, -5, 5, 37, 43, COLOURS[(s*4 + j + 2) % 5])
                k.box(RING_IN+10, RING_OUT-1, -5, 5, 30, 35 + 3*(j % 2), COLOURS[(s + j*2 + 1) % 5])
    # Docking arms at the diagonals: a girder, a round docking collar, beacons at the tip.
    for i in range(4):
        with k.at(yaw=TAU*i/4 + pi/4):
            k.box(RING_OUT-2, 116, -6, 6, 19, 28, 'hull2')
            k.box(RING_OUT-2, 116, -2, 2, 28, 29.2, 'accent')
            k.tube((115, 0, 23.5), (124, 0, 23.5), 10, 'dark', n=12)
            k.tube((117, 0, 23.5), (125, 0, 23.5), 7, 'accent', n=12)
            for y in (-8, 8):
                k.light(121, y, 34, 'beacon', 2.6)
    for i in range(8):
        a = TAU*i/8 + TAU/16
        k.light((RING_OUT-2)*cos(a), (RING_OUT-2)*sin(a), 30, 'beacon', 2.4)

    # Moving parts --------------------------------------------------------------------------------
    # The docking ring round the hub's waist, turning, with cargo pods on four arms.
    with k.part('dockring', 0, 0, -12, spin=0.22):
        k.ring(31, 40, -3, 3, 'accent', 32)
        k.ring(40, 41, -1.5, 1.5, 'window', 32)
        for i in range(4):
            with k.at(yaw=TAU*i/4 + pi/8):
                k.box(39, 62, -3, 3, -2, 2, 'hull2')
                k.capsule((64, -11, 0), (64, 11, 0), 6, COLOURS[i], n=10, end='hull')
                k.light(70.5, 0, 0, 'beacon', 2.4)
    # Guide lights running up the hub toward the pad.
    with k.part('guides', 0, 0, 1, slide=(0, 0, 34), chase=True, period=1.8):
        for i in range(8):
            a = TAU*i/8
            k.cbox(31.6*cos(a), 31.6*sin(a), -1.5, 3, 3, 3, 'green')
    # The spire's beacon, flashing on the beat.
    with k.part('beacon', 0, 0, -86, beat=True, blink=0.6, duty=0.3):
        k.light(0, 0, -1.5, 'red', 4.4)

    # Docking, fitted 2026-11-21 to the half-size station (STATION_SCALE 2.25): four pads round the
    # hub deck's rim, each taking anything up to a frigate, and a berth off the ring between each pair
    # of spokes, 3 texels out, so a cruiser lies clear alongside.
    k.pad('pad1', -4, -36, DECK, radians(-45))
    k.pad('pad2', 36, -4, DECK, 0)
    k.pad('pad3', -36, 4, DECK, 0)
    k.pad('pad4', 4, 36, DECK, radians(-45))
    k.berth('berth1', 90.5, 90.5, 30.8, radians(135))
    k.berth('berth2', -90.5, 90.5, 30.8, radians(-135))
    k.berth('berth3', -90.5, -90.5, 30.8, radians(-45))
    k.berth('berth4', 90.5, -90.5, 30.8, radians(45))
