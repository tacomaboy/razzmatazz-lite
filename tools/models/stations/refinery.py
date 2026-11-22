"""Refinery: a process plant on a floating frame. A central cracking column runs top to bottom (the
landing deck on its crown, a radiator-finned spine and a spire below); a triangular truss frame
round its middle carries three spherical tanks at its corners, three clusters of upright
capsule tanks hanging under it, fat pipe runs to the column, and two flare stacks raking out and up.

Moving parts: a centrifuge turning on the spine, the flare flames flickering (with flame
emitters), and warning lights blinking on the beat."""
from math import cos, pi, radians, sin

from kit import TAU

PAINT = dict(tank='f2f4f7', tank2='ff8c42', pipe='5b6478', accent='ffc43d', stripe='2fb7c4', fin='8c97aa')
GLOW = dict(flare='ff7a2a', flare2='fff0a0', window='ffd890', red='ff4a4a')

DECK = 62
FR = 2                     # frame centre height
CORNERS = [TAU*i/3 + pi/6 for i in range(3)]
STACKS = (pi*0.95 + .1, pi*1.75 - .2)


def build(k, S):
    # Cracking column: banded, flaring into the landing deck.
    for z0, z1, role in ((-12, 20, 'hull'), (20, 24, 'accent'), (24, 36, 'hull'), (36, 40, 'accent'), (40, 50, 'hull')):
        k.cyl(15, z0, z1, role, n=12)
    k.cyl(15.5, 28, 31, 'window', n=12)
    k.cyl(15, 50, DECK - 3, 'hull2', r1=28, n=16, phase=pi/16)
    k.deck_disc(30, DECK, 3, n=32)
    # The spine below: radiator fins, then a tapering spire with a light.
    k.cyl(11, -56, -12, 'pipe', r1=15, n=12)
    for i in range(3):
        a = CORNERS[i] + pi/3
        k.fins(11*cos(a), 11*sin(a), -52, -34, a, 3, 16, 'fin', gap=5)
    k.cyl(12, -36, -32, 'stripe', n=12)
    k.cyl(2, -68, -56, 'pipe', r1=10, n=8)
    k.light(0, 0, -71, 'red', 3)
    # Triangular truss frame round the middle.
    pts = [(62*cos(a), 62*sin(a)) for a in CORNERS]
    for i in range(3):
        (xa, ya), (xb, yb) = pts[i], pts[(i + 1) % 3]
        k.truss((xa, ya, FR), (xb, yb, FR), 6, 'hull2', rungs=4, rung_role='stripe')
        k.truss((0, 0, FR), (xa*.86, ya*.86, FR), 7, 'hull2')
    # Spherical tanks at the corners, astride the frame (half above, half below), striped.
    for a in CORNERS:
        x, y = 62*cos(a), 62*sin(a)
        S.tank(k, x, y, FR, 17, 'tank', band='stripe')
        k.dome(17.2, FR - 1, -14, 'tank2', n=12, steps=3, x=x, y=y)
        k.light(x, y, FR + 17, 'red', 2.8)
        # Pipe run from each tank to the column, high, with an accent collar.
        with k.at(yaw=a):
            k.tube((15, 0, 16), (48, 0, 16), 3, 'pipe', n=8)
            k.tube((28, 0, 16), (32, 0, 16), 4, 'accent', n=8)
    # Upright capsule tanks hanging under the frame's edges, in pairs, with pipes up to the frame.
    for i in range(3):
        a = CORNERS[i] + pi/3
        mx, my = 31*cos(a), 31*sin(a)
        for d in (-9, 9):
            x, y = mx - sin(a)*d, my + cos(a)*d
            k.capsule((x, y, -34), (x, y, FR - 2), 7, 'tank2' if d < 0 else 'tank', n=10, band='stripe')
        k.tube((mx*.5, my*.5, -6), (mx, my, -6), 2.5, 'pipe', n=8)
    # Flare stacks: slim towers raking out and up from the frame, burning at the top.
    for i, a in enumerate(STACKS):
        x0, y0 = 40*cos(a), 40*sin(a)
        x1, y1 = 74*cos(a), 74*sin(a)
        top = DECK - 10 - 6*i
        k.cbox(x0, y0, FR - 4, 9, 9, 8, 'pipe')
        k.tube((x0, y0, FR + 4), (x1, y1, top - 6), 2.4, 'pipe', n=8)
        k.tube((x1, y1, top - 6), (x1*1.02, y1*1.02, top - 1), 2.4, 'flare', r1=3.4, n=8)
        for t in (.3, .6):
            k.tube((x0 + (x1 - x0)*t, y0 + (y1 - y0)*t, FR + 4 + (top - 10 - FR)*t),
                   (x0 + (x1 - x0)*(t + .04), y0 + (y1 - y0)*(t + .04), FR + 4 + (top - 10 - FR)*(t + .04)), 3.4, 'accent', n=8)
    # Loading dock: an arm off the frame with a docking collar and lights.
    with k.at(yaw=pi/2):
        k.truss((14, 0, FR - 6), (70, 0, FR - 6), 6, 'hull2')
        k.tube((68, 0, FR - 6), (80, 0, FR - 6), 9, 'dark', n=12)
        k.tube((70, 0, FR - 6), (82, 0, FR - 6), 6.5, 'accent', n=12)
        for y in (-10, 10):
            k.light(78, y, FR - 4, 'window', 2.4)

    # Moving parts --------------------------------------------------------------------------------
    with k.part('centrifuge', 0, 0, -22, spin=0.7):
        k.ring(17, 24, -3, 3, 'stripe', 24)
        for i in range(4):
            a = TAU*i/4
            k.capsule((24*cos(a) - 5*sin(a), 24*sin(a) + 5*cos(a), 0), (24*cos(a) + 5*sin(a), 24*sin(a) - 5*cos(a), 0), 5, 'tank', n=8)
            k.light(30*cos(a), 30*sin(a), -1.2, 'window', 2.4)
    with k.part('flames', 0, 0, 0, blink=0.23, duty=0.7):
        for i, a in enumerate(STACKS):
            x1, y1 = 74*cos(a)*1.02, 74*sin(a)*1.02
            top = DECK - 10 - 6*i
            k.cyl(3.4, top - 1, top + 5, 'flare2', r1=1.4, n=8, x=x1, y=y1)
    with k.part('warning', 0, 0, 0, beat=True, blink=0.6, duty=0.35):
        for a in CORNERS:
            k.light(62*cos(a), 62*sin(a), FR - 17.5, 'red', 3)
    for i, a in enumerate(STACKS):
        x1, y1 = 74*cos(a)*1.02, 74*sin(a)*1.02
        k.fx('flame', x1, y1, DECK - 10 - 6*i + 3, cos(a)*.3, sin(a)*.3, 1, rate=18)

    # Docking, fitted 2026-11-21 to the half-size station (STATION_SCALE 2.25): each pad takes anything up to
    # a frigate; the berths stand 3 texels off the hull, one low under the tanks, so a cruiser lies
    # clear alongside.
    k.pad('pad1', -25.7, -2.8, DECK, 0)
    k.pad('pad2', 6.3, 25.3, DECK, 0)
    k.berth('berth1', -3.7, -81.8, 6, 0)
    k.berth('berth2', -80.4, 8, 52, radians(-95))
