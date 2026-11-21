"""Research station: a tall spindle. A ring of lab pods with glass observation domes around the
waist, three antenna-array booms, a slender upper column carrying the landing deck, and a glowing
science core hanging in a cage beneath."""
from math import cos, pi, sin

from kit import TAU

PAINT = dict(accent='7a5cff', glass='3fd0e0', lab='f6f2ff', boom='8f9bb3')
GLOW = dict(core='a6fff2', window='bff6ff', tip='ff6ad5', amber='ffcf5c')

DECK = 124
POD_R = 84


def build(k):
    # Lower spindle and the science core in its cage.
    k.cyl(10, -6, 26, 'hull2', r1=22, n=12)
    k.cyl(10, -24, -6, 'accent', n=12)
    k.dome(12, -24, -12, 'core', n=12)          # downward glowing bowl
    k.cyl(13, -38, -24, 'core', n=12, r1=9)
    for i in range(4):
        a = TAU*i/4 + pi/4
        k.beam((14*cos(a), 14*sin(a), -6), (12*cos(a), 12*sin(a), -40), 3, 3, 'dark')
    k.cyl(12, -44, -40, 'dark', n=8)
    # Waist: a broad hub with a window band, carrying the lab ring on six spokes.
    k.cyl(34, 26, 48, 'hull', n=16, phase=pi/16, top='hull2')
    k.cyl(34.6, 34, 38, 'window', n=16, phase=pi/16)
    k.cyl(22, 48, 60, 'accent', r1=14, n=12)
    for i in range(6):
        a = TAU*i/6
        with k.at(yaw=a):
            k.box(32, POD_R - 12, -4, 4, 30, 38, 'boom')
    # Lab pods: six rounded drums in a ring, each with a glass observation dome and a lit band.
    for i in range(6):
        a = TAU*i/6
        x, y = POD_R*cos(a), POD_R*sin(a)
        k.cyl(17, 22, 44, 'lab', n=12, x=x, y=y, r1=19)
        k.cyl(19.6, 33, 36, 'accent', n=12, x=x, y=y)
        k.cyl(14, 14, 22, 'hull2', n=12, x=x, y=y, r1=17)
        k.dome(14, 44, 13, 'glass', n=12, x=x, y=y, base='lab')
        k.light(x, y, 57, 'window', 3)
    # Lab ring linking the pods: a thin connecting torus at the pods' waist.
    k.ring(POD_R - 4, POD_R + 4, 28, 33, 'accent', 36)
    # Upper column with a slim window strip, flaring into the landing deck.
    k.cyl(13, 60, DECK - 12, 'hull', n=12)
    k.box(-1.5, 1.5, -13.4, -12, 64, DECK - 16, 'window')
    k.box(-1.5, 1.5, 12, 13.4, 64, DECK - 16, 'window')
    k.cyl(13, DECK - 12, DECK - 3, 'hull2', r1=30, n=16, phase=pi/16)
    k.deck_disc(32, DECK, 3, n=32)
    # Antenna-array booms between the pods: an outrigger arm and a tall mast with three cross bars.
    for i in range(3):
        a = TAU*i/3 + TAU/12
        with k.at(yaw=a):
            k.box(30, 104, -2, 2, 52, 56, 'boom')
            k.box(98, 108, -5, 5, 46, 56, 'hull2')
            k.box(101.5, 104.5, -1.5, 1.5, 56, 112, 'boom')
            for z, w in ((70, 22), (86, 16), (100, 10)):
                k.box(101, 105, -w/2, w/2, z, z + 3, 'accent')
            k.light(103, 0, 112, 'tip', 3.4)
    # Deck rim lights.
    for i in range(6):
        a = TAU*i/6 + TAU/12
        k.light(33*cos(a), 33*sin(a), DECK - 5, 'amber', 2.6)
