"""Pirate den: a hollowed asteroid bristling with bolted-on scrap, built to look like a spiked mine.
A furnace-lit maw ringed with bone-pale teeth and two red-lit ports above it (a skull face) on one
flank, a hangar mouth on the other, a red-and-black hazard collar, eight long scrap spikes, two
engine nacelles raking aft, a scrap landing deck turned diamond-wise on its crown, and underneath,
glowing thruster bells and a hanging antenna. Built at twice the stations' detail (drawn at half
scale), never tinted.

Moving parts: a twin-gun turret sweeping, a searchlight sweeping the other way, and the red
warning lights blinking on the beat; exhaust flames from the nacelles and bells."""
from math import cos, pi, radians, sin

from kit import TAU, rock

PAINT = dict(rock='b48c68', rock2='6a5246', rust='d0642c', scrap='8a93a3', scrap2='b8a888',
             red='e0303c', hazard='f3c34a', black='22232b')
GLOW = dict(redlight='ff3a2a', window='ffa040', green='9aff6a', cave='ff7a1a', lamp='fff6c0')

DECK = 51


def build(k, S):
    # Laid out at full size, then shrunk to the den's footprint.
    with k.at(scale=.54):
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
    # The asteroid: the den's bulk. A red-and-black hazard collar bolted round its waist.
    rock(k, 0, 0, 4, 36, 31, 28, 'rock', seed=808, n=16, rings=9, rough=.3, seam=('rock2', 5))
    for i in range(12):
        a0 = TAU*i/12
        k.ring(33, 41, 0, 8, 'red' if i % 2 else 'black', 2, a0, a0 + TAU/12)
    # The maw: a big dark hollow in the +Y flank, furnace-lit inside, ringed with bone-pale teeth, two
    # red-lit ports above it like eyes: the den looks back at whoever comes in.
    k.cbox(0, 31, -10, 30, 12, 22, 'black')
    k.cbox(0, 30, -6, 22, 11, 14, 'cave')
    for x in (-10, -3.5, 3.5, 10):
        spike(k, x, 37, 10, pi/2, -.9, 9, 5, 'scrap2')
    for x in (-7, 0, 7):
        spike(k, x, 37, -9, pi/2, .9, 8, 5, 'scrap2')
    for x in (-9, 9):
        k.cbox(x, 33.5, 17, 7, 4, 5, 'black')
        k.cbox(x, 34.5, 18, 4.4, 3, 3, 'redlight')
    # A smaller hangar mouth on the far flank, with a hazard-striped lip.
    k.cbox(0, -31, -6, 20, 10, 14, 'black')
    k.cbox(0, -29.5, -3, 14, 9, 8, 'window')
    for j, x in enumerate((-9, -3, 3, 9)):
        k.cbox(x, -36, 8, 6, 3, 3.4, 'hazard' if j % 2 == 0 else 'black')
    # Big jagged spikes round the collar, scrap and rust, raked every which way (clear of the mouths).
    for i, (a, tilt, length) in enumerate(((.25, .1, 30), (.95, -.3, 26), (2.25, .3, 30), (3.3, -.1, 30),
                                           (3.95, .35, 26), (5.55, -.25, 30), (4.75, .1, 28), (6.1, .5, 22))):
        spike(k, 34*cos(a), 34*sin(a), 4, a, tilt, length, 9, 'scrap' if i % 2 else 'rust')
    for a, tilt, z in ((.4, .8, 30), (2.9, .75, 28)):
        spike(k, 20*cos(a), 20*sin(a), z, a, tilt, 18, 7, 'rust')
    # Scrap deck bolted to the crown: a tapered scrap block under a hazard-striped square deck.
    k.cyl(12, 30, DECK - 7, 'scrap', r1=22, n=8, phase=pi/8)
    with k.at(yaw=pi/4):
        k.cbox(0, 0, DECK - 7, 46, 46, 4, 'black')
        k.deck_rect(52, 52, DECK, 3, deck='black', mark='hazard', edge='black', band=6, stripe=8)
    # Underneath: three big thruster bells raking out and down, glowing, and a hanging antenna.
    k.cyl(10, -32, -22, 'black', r1=15, n=8)
    for i in range(3):
        a = TAU*i/3 + .5
        k.tube((7*cos(a), 7*sin(a), -28), (15*cos(a), 15*sin(a), -40), 4.5, 'scrap', r1=7, n=8)
        k.tube((15*cos(a), 15*sin(a), -40), (16*cos(a), 16*sin(a), -41.5), 6.4, 'window', n=8)
        k.fx('flame', 16.5*cos(a), 16.5*sin(a), -43, .55*cos(a), .55*sin(a), -1, rate=9)
    k.cyl(1.6, -48, -32, 'scrap2', r1=3.4, n=6)
    k.light(0, 0, -51, 'redlight', 3.4)
    # Two big engine nacelles strapped to the flanks, bells glowing, exhaust streaming aft (-X).
    for sy in (-1, 1):
        y = sy*31
        k.tube((-16, y, 22), (-42, y, 30), 5, 'black', n=8)
        k.tube((-16, y, 22), (-28, y, 25.7), 5.6, 'red', n=8)
        k.tube((-42, y, 30), (-48, y, 31.4), 5, 'scrap', r1=7.5, n=8)
        k.tube((-48, y, 31.4), (-49.5, y, 31.8), 6.8, 'window', n=8)
        k.fx('flame', -49, y, 32, -1, 0, .2, rate=10)
    # Jagged antenna mast with a light.
    k.beam((-20, -22, 26), (-28, -28, 50), 3.4, 3.4, 'scrap2')
    k.light(-28, -28, 50, 'redlight', 4)

    # Moving parts --------------------------------------------------------------------------------
    with k.part('turret', 28, 4, 26, yaw=-0.6, sweep=0.7, period=6):
        k.cyl(8, -1, 4, 'black', n=8)
        k.cbox(0, 0, 4, 16, 14, 8, 'red')
        k.cbox(0, 0, 12, 10, 10, 2, 'black')
        for y in (-3.5, 3.5):
            k.box(6, 26, y - 2, y + 2, 6, 10, 'black')
            k.box(22, 28, y - 2.6, y + 2.6, 5.4, 10.6, 'scrap2')
    with k.part('searchlight', -26, 10, 22, yaw=2.4, sweep=0.9, period=7.5, phase=.5):
        k.cyl(4, -1, 5, 'black', n=8)
        k.tube((-3, 0, 8), (6, 0, 9), 6, 'scrap', n=8)
        k.tube((6, 0, 9), (8, 0, 9.2), 5.2, 'lamp', n=8)
    with k.part('warning', 0, 0, 0, beat=True, blink=0.6, duty=0.4):
        for sx, sy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            k.light(sx*36, sy*36, DECK - 2, 'redlight', 3.4)

    # Docking, fitted 2026-11-21 to the half-size den (STATION_SCALE 2.25 at twice the detail): one pad, in
    # this frame's units (the den is built at .54), taking up to a transport; bigger light hulls
    # overhang it. The berth stands 3 texels off the flank so a destroyer lies clear alongside.
    k.pad('pad1', -2.4, -8, DECK, 0)
    k.berth('berth1', 23.3, 22.4, 50.6, radians(140))
