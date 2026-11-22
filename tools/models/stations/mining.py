"""Mining platform: a rig clamped round a free-floating asteroid. An octagonal clamp collar girds
the rock's waist, grapple claws biting in above and below it, and three cage arms reach under the
rock to a thruster pod and beacon spire; from the collar, four struts lift the control house with
the landing deck clear of the rock. A drill rig on the collar bores into the rock's flank, two ore
barges are docked at the collar's sides, their mooring lights pulsing.

Moving parts: the drill bit spinning, the two barges riding gently at their moorings, and the
mooring lights pulsing on the beat; ore dust sprays from the drill."""
from math import cos, pi, radians, sin

from kit import TAU, rock

PAINT = dict(rock='a5826a', rock2='7d6252', accent='ffb020', belt='3a3f4c', hopper='4ad8a0', claw='596278',
             barge='e2e6ec')
GLOW = dict(ore='6ff0ff', hot='ffb040', amber='ffe08a', red='ff4a4a')

DECK = 68
COL = 4          # collar centre height
CR = 47          # collar radius (centre of its section)


def barge(k):
    """An ore barge along X about its origin: a blunt hull, three glowing ore bins, an engine block."""
    k.solid([[(-24, -8, -5), (20, -8, -5), (20, 8, -5), (-24, 8, -5)],
             [(-24, -9, 4), (24, -9, 4), (24, 9, 4), (-24, 9, 4)]], 'barge')
    k.box(-22, 22, -9.4, 9.4, -1, 1.5, 'accent')
    for x in (-14, -2, 10):
        k.cbox(x, 0, 4, 10, 14, 6, 'hopper')
        k.cbox(x, 0, 10, 7, 10, 1, 'ore')
    k.cbox(-27, 0, -4, 6, 12, 8, 'claw')
    for y in (-4, 4):
        k.tube((-30, y, 0), (-34, y, 0), 2.4, 'hot', r1=3.2, n=8)
    k.light(24, 0, 4, 'amber', 2.4)


def build(k, S):
    # The asteroid, with glowing ore seams.
    rock(k, 0, 0, 0, 41, 37, 31, 'rock', seed=7, n=16, rings=9, rough=.3, seam=('ore', 4), patches=('rock2', 3))
    # Clamp collar: an octagonal girder ring with a hazard band and lights.
    k.ring(CR - 5, CR + 4, COL - 4, COL + 4, 'claw', 8, top='accent')
    k.ring(CR + 3.6, CR + 4.6, COL - 2, COL + 2, 'accent', 8)
    for i in range(8):
        a = TAU*i/8 + pi/8
        k.light((CR + 4)*cos(a), (CR + 4)*sin(a), COL + 4, 'amber', 2.4)
    # Grapple claws: pincers biting the rock above and below the collar.
    for i in range(6):
        a = TAU*i/6 + pi/6
        c, s = cos(a), sin(a)
        k.beam((CR*c, CR*s, COL + 3), (33*c, 30*s, 20), 4, 4, 'accent')
        k.beam((CR*c, CR*s, COL - 3), (35*c, 32*s, -14), 4, 4, 'accent')
    # Cage arms under the rock to a thruster pod with a beacon spire: the rig's keel.
    for i in range(3):
        a = TAU*i/3 + pi/2
        k.beam(((CR - 2)*cos(a), (CR - 2)*sin(a), COL - 4), (28*cos(a), 28*sin(a), -28), 4.4, 4.4, 'claw')
        k.beam((28*cos(a), 28*sin(a), -28), (6*cos(a), 6*sin(a), -38), 4.4, 4.4, 'claw')
    k.cyl(9, -40, -30, 'claw', n=8, r1=7)
    k.cyl(10, -36, -33, 'accent', n=8)
    k.cyl(1.6, -62, -40, 'belt', r1=6, n=8)
    for i in range(3):
        a = TAU*i/3
        k.tube((7*cos(a), 7*sin(a), -40), (11*cos(a), 11*sin(a), -47), 3.4, 'claw', r1=5, n=8)
        k.tube((11*cos(a), 11*sin(a), -47), (11.6*cos(a), 11.6*sin(a), -48.4), 4.6, 'hot', n=8)
        k.fx('flame', 12*cos(a), 12*sin(a), -49, .5*cos(a), .5*sin(a), -1, rate=8)
    k.light(0, 0, -65, 'red', 3)
    # The rig's spine runs right through the rock: it comes out of the top as a banded column, and
    # the control module with the deck sits on it (nothing stands on the rock).
    k.cyl(9, 22, 44, 'claw', n=8, phase=pi/8)
    k.cyl(10, 30, 33, 'accent', n=8, phase=pi/8)
    k.cyl(12, 18, 24, 'claw', n=8, phase=pi/8, r1=10)
    k.solid([[(-6, -5, 40), (6, -5, 40), (6, 5, 40), (-6, 5, 40)],
             [(-17, -14, 52), (17, -14, 52), (17, 14, 52), (-17, 14, 52)]], 'hull2')
    k.cbox(0, 0, 52, 34, 28, DECK - 3 - 52, 'hull')
    k.box(-17.6, 17.6, -14.6, 14.6, 56, 59, 'amber')
    k.deck_rect(46, 38, DECK, 3)
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.light(sx*24, sy*20, DECK - 4, 'red', 3)
    # Drill rig on the collar's +X side: a housing on the collar, the bit (a part) boring inward.
    k.cbox(CR + 8, 0, COL - 7, 14, 16, 14, 'claw')
    k.cbox(CR + 8, 0, COL + 7, 10, 12, 3, 'accent')
    k.beam((CR + 8, 0, COL + 10), (CR + 8, 0, COL + 22), 3, 3, 'claw')
    k.light(CR + 8, 0, COL + 22, 'amber', 2.6)
    # Barge moorings: docking arms out of the collar's sides.
    with k.at(yaw=-pi/3):
        for s in (-1, 1):
            k.box(-4, 4, s*(CR + 2), s*(CR + 10), COL - 3, COL + 3, 'claw')
            k.box(-8, 8, s*(CR + 8), s*(CR + 11), COL - 5, COL + 5, 'accent')
    # (No loose rocks: anything off on its own reads as debris.)

    # Moving parts --------------------------------------------------------------------------------
    # The drill bit along local X (pointing -X, into the rock), spinning about its own axis.
    with k.part('drill', CR - 2, 0, COL, axis='x', spin=-4.5):
        k.tube((0, 0, 0), (-10, 0, 0), 5, 'claw', r1=5, n=8)
        k.tube((-10, 0, 0), (-22, 0, 0), 5, 'hot', r1=1.4, n=8)
        for i in range(3):
            a = TAU*i/3
            k.beam((-6, 4*cos(a), 4*sin(a)), (-19, 1.6*cos(a), 1.6*sin(a)), 2.2, 2.2, 'accent')
    with k.at(yaw=-pi/3):
        for i, s in enumerate((-1, 1)):
            with k.part(f'barge{i}', 0, s*(CR + 20), COL, bob=1.4, period=5.5, phase=i*.5):
                barge(k)
        with k.part('moorings', 0, 0, 0, beat=True, blink=0.6, duty=0.5):
            for s in (-1, 1):
                for x in (-6, 6):
                    k.light(x, s*(CR + 9.5), COL + 5, 'ore', 3)
    k.fx('dust', CR - 12, 0, COL, 1, 0, .4, rate=10)

    # Docking, fitted 2026-11-21 to the half-size station (STATION_SCALE 2.25): each pad takes anything up to
    # a frigate; the berths stand 3 texels off the hull so a cruiser lies clear alongside.
    k.pad('pad1', 18.9, -11, DECK, 0)
    k.pad('pad2', -17.1, -11, DECK, 0)
    k.berth('berth1', -84.8, -7.8, 6, radians(-85))
    k.berth('berth2', 80.2, 20.4, 10, radians(105))
