"""Research station: a tall spindle hanging in space. A ring of six lab capsules with glass
observation domes round the waist (round-bottomed, each with a sensor spike below), three
antenna-array masts, a slender column up to the landing deck, and underneath, a glowing science
core in an open cage above a long instrument spire.

Moving parts: a sensor ring turning slowly round the lower spindle, the domes' lights blinking on
the beat, and the core crystal turning and bobbing in its cage."""
from math import cos, pi, radians, sin

from kit import TAU

PAINT = dict(accent='7a5cff', glass='3fd0e0', lab='f6f2ff', boom='8f9bb3')
GLOW = dict(core='a6fff2', window='bff6ff', tip='ff6ad5', amber='ffcf5c')

DECK = 124
POD_R = 84


def build(k, S):
    # Lower spindle, the open core cage, and the instrument spire below it.
    k.cyl(10, -6, 18, 'hull2', r1=22, n=12)
    k.cyl(14, -12, -6, 'accent', n=12, r1=10)
    for i in range(4):
        a = TAU*i/4 + pi/4
        k.beam((13*cos(a), 13*sin(a), -12), (13*cos(a), 13*sin(a), -44), 3, 3, 'dark')
    k.ring(9, 15, -48, -44, 'accent', 12)
    k.cyl(9, -58, -48, 'hull2', r1=6, n=12)
    k.cyl(1.6, -80, -58, 'boom', r1=5, n=8)
    for z in (-66, -74):
        k.cyl(4, z - 2.5, z, 'accent', n=8, r1=4.6)
    k.light(0, 0, -83, 'tip', 3)
    # Waist hub (bevelled underneath) with a window band, carrying the lab ring on six spokes.
    k.cyl(22, 18, 26, 'hull2', r1=34, n=16, phase=pi/16)
    k.cyl(34, 26, 48, 'hull', n=16, phase=pi/16, top='hull2')
    k.cyl(34.6, 34, 38, 'window', n=16, phase=pi/16)
    k.cyl(22, 48, 60, 'accent', r1=14, n=12)
    for i in range(6):
        with k.at(yaw=TAU*i/6):
            k.box(32, POD_R - 12, -4, 4, 30, 38, 'boom')
    # Lab capsules: round-bottomed drums with a glass dome on top and a sensor spike under.
    for i in range(6):
        a = TAU*i/6
        x, y = POD_R*cos(a), POD_R*sin(a)
        k.cyl(17, 22, 44, 'lab', n=12, x=x, y=y, r1=19)
        k.cyl(19.6, 33, 36, 'accent', n=12, x=x, y=y)
        k.dome(17, 22, -12, 'hull2', n=12, x=x, y=y)
        k.cyl(1.5, -2, 12, 'boom', r1=3, n=6, x=x, y=y)
        k.dome(14, 44, 13, 'glass', n=12, x=x, y=y, base='lab')
    k.ring(POD_R - 4, POD_R + 4, 28, 33, 'accent', 36)
    # Upper column with slim window strips, flaring into the landing deck.
    k.cyl(13, 60, DECK - 12, 'hull', n=12)
    k.box(-1.5, 1.5, -13.4, -12, 64, DECK - 16, 'window')
    k.box(-1.5, 1.5, 12, 13.4, 64, DECK - 16, 'window')
    k.cyl(13, DECK - 12, DECK - 3, 'hull2', r1=30, n=16, phase=pi/16)
    k.deck_disc(32, DECK, 3, n=32)
    # Antenna-array masts between the pods on outrigger arms, a down-spike under each.
    for i in range(3):
        with k.at(yaw=TAU*i/3 + TAU/12):
            k.box(30, 104, -2, 2, 52, 56, 'boom')
            k.cyl(5, 36, 56, 'hull2', r1=7, n=8, x=103)
            k.cyl(1.5, 18, 36, 'boom', r1=4, n=6, x=103)
            k.box(101.5, 104.5, -1.5, 1.5, 56, 112, 'boom')
            for z, w in ((70, 22), (86, 16), (100, 10)):
                k.box(101, 105, -w/2, w/2, z, z + 3, 'accent')
            k.light(103, 0, 112, 'tip', 3.4)
    for i in range(6):
        a = TAU*i/6 + TAU/12
        k.light(33*cos(a), 33*sin(a), DECK - 5, 'amber', 2.6)

    # Moving parts --------------------------------------------------------------------------------
    with k.part('ring', 0, 0, 2, spin=0.3):
        k.ring(40, 52, -3, 3, 'accent', 36)
        k.ring(52, 53, -1.5, 1.5, 'window', 36)
        for i in range(3):
            a = TAU*i/3
            k.cyl(5, -4, 4, 'lab', n=8, x=55*cos(a), y=55*sin(a))
            k.light(58*cos(a), 58*sin(a), -1.2, 'tip', 2.4)
        for i in range(6):
            a = TAU*i/6 + pi/6
            k.beam((15*cos(a), 15*sin(a), 0), (41*cos(a), 41*sin(a), 0), 3, 3, 'boom')
    with k.part('domelights', 0, 0, 58, beat=True, blink=0.6, duty=0.5):
        for i in range(6):
            a = TAU*i/6
            k.light(POD_R*cos(a), POD_R*sin(a), -1, 'window', 3.4)
    with k.part('core', 0, 0, -28, spin=0.8, bob=2.5, period=4):
        k.cyl(1, -10, 0, 'core', r1=8, n=6)
        k.cyl(8, 0, 10, 'core', r1=1, n=6)

    # Docking, fitted 2026-11-21 to the half-size station (STATION_SCALE 2.25): each pad takes anything up to
    # a frigate; the berths stand 2 texels off the ring so a cruiser lies clear alongside.
    k.pad('pad1', -25, 13.2, DECK, 0)
    k.pad('pad2', 25, 13.2, DECK, 0)
    k.berth('berth1', -95.8, 58.3, 58, radians(-125))
    k.berth('berth2', 95.8, 58.3, 58, radians(125))
