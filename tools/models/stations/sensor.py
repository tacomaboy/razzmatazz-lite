"""Sensor array: a floating spine. A banded octagonal shaft, widest at its waist where three
outrigger arms carry big tilted dishes, tapering up to the landing deck at the crown (three lattice
masts above it with cross arrays and glowing tips) and down to a downward-facing listening dish
with an antenna spike through it. Every member is at least three texels thick.

Moving parts: the three big dishes pan slowly back and forth, and the mast tips blink on the beat."""
from math import cos, pi, radians, sin

from kit import TAU

PAINT = dict(dish='f4f7fb', dish2='8fa2c0', accent='2fb0ff', mast='5c6680', solar='2d4fd6', gold='ffb020')
GLOW = dict(tip='ff5ad1', blue='7fe6ff', amber='ffcf5c', red='ff4a4a')

DECK = 190
ARM_Z = 76


def dish(k, r, depth, role, rim_role, feed_len, n=16):
    """A bowl opening toward +Z at the local origin, with a feed horn on a tripod."""
    prof = [(0, 0), (r*.45, depth*.3), (r*.72, depth*.62), (r, depth), (r, depth + 3), (r - 3.5, depth + 3), (r*.45, depth*.3 + 3.5), (0, 3.5)]
    k.lathe(prof, role, n, roles=[role, 'dish2', role, rim_role, rim_role, role, role, role])
    for i in range(3):
        a = TAU*i/3
        k.beam((r*.8*cos(a), r*.8*sin(a), depth*.6 + 2), (0, 0, feed_len), 2.4, 2.4, 'mast')
    k.cyl(3.2, feed_len - 1, feed_len + 4, 'blue', n=8)


def build(k, S):
    # Shaft: narrow at the root, widest at the arms' waist, tapering to the crown.
    bands = [(0, 30, 10, 18, 'hull'), (30, 36, 18.5, 18.5, 'accent'), (36, 66, 18, 22, 'hull'),
             (66, 88, 22, 22, 'hull2'), (88, 96, 22, 19, 'hull'), (96, 102, 19.5, 19.5, 'accent'),
             (102, 150, 19, 13, 'hull'), (150, 156, 13.5, 13.5, 'accent'), (156, DECK - 14, 13, 12, 'hull')]
    for z0, z1, r0, r1, role in bands:
        k.cyl(r0, z0, z1, role, r1=r1, n=8, phase=pi/8)
    for i in range(4):
        with k.at(yaw=TAU*i/4):
            k.box(14.6, 17, -1.6, 1.6, 108, 146, 'blue')
            k.box(19.4, 22, -1.6, 1.6, 40, 62, 'blue')
    # Gold collars and red marker lights up the shaft, so it reads in bands at a distance.
    for z0, r in ((10, 13.5), (56, 21.2), (138, 15)):
        k.cyl(r + .6, z0, z0 + 4, 'gold', n=8, phase=pi/8)
    for i in range(4):
        with k.at(yaw=TAU*i/4 + pi/4):
            for z, r in ((24, 16.6), (112, 18.2), (168, 12.6)):
                k.light(r, 0, z, 'red', 2.6)
    # Root: a downward listening dish, an antenna spike through it, a light at its point.
    with k.at(z=-2, pitch=pi):
        dish(k, 30, 9, 'dish', 'accent', 22)
    k.cyl(1.6, -48, -24, 'mast', r1=4, n=8)
    k.cyl(4.5, -36, -33, 'accent', n=8)
    k.light(0, 0, -51, 'red', 3)
    # Crown: flares into the deck.
    k.cyl(12, DECK - 14, DECK - 3, 'hull2', r1=34, n=16, phase=pi/16)
    k.deck_disc(36, DECK, 3, n=32)
    # Three outrigger arms with dish mounts, braced from below.
    for i in range(3):
        with k.at(yaw=TAU*i/3):
            k.box(18, 92, -4, 4, ARM_Z - 6, ARM_Z + 4, 'hull2')
            k.box(18, 92, -1.5, 1.5, ARM_Z + 4, ARM_Z + 5.6, 'accent')
            k.beam((14, 0, 20), (70, 0, ARM_Z - 6), 4, 4, 'mast')
            k.cyl(9, ARM_Z - 14, ARM_Z + 8, 'mast', n=8, x=98)
            k.cyl(2, ARM_Z - 34, ARM_Z - 14, 'mast', r1=6, n=8, x=98)
            k.light(98, 0, ARM_Z - 37, 'amber', 3)
    # Three solar wings between the arms, high on the shaft, gold-framed; a gold band under them.
    for i in range(3):
        with k.at(yaw=TAU*i/3 + pi/3):
            k.solar((14, 0, 128), (74, 0, 128), 16, 'solar', 'gold', cells=4, thick=2.4)
            k.light(75, 0, 129, 'amber', 2.4)
    k.cyl(16.5, 120, 124, 'gold', r1=16, n=8, phase=pi/8)
    # Three lattice masts above the deck with cross arrays.
    for i in range(3):
        a = TAU*i/3 + pi/3
        x, y = 28*cos(a), 28*sin(a)
        with k.at(x=x, y=y, yaw=a):
            k.box(-1.5, 1.5, -1.5, 1.5, DECK - 6, DECK + 44, 'mast')
            for j, z in enumerate((DECK + 12, DECK + 24, DECK + 36)):
                w = 22 - 6*j
                k.box(-1.5, 1.5, -w/2, w/2, z, z + 3, 'dish2' if j % 2 else 'accent')
    for i in range(6):
        a = TAU*i/6
        k.light(37*cos(a), 37*sin(a), DECK - 5, 'red' if i % 2 else 'amber', 2.6)

    # Moving parts --------------------------------------------------------------------------------
    # The dishes: built facing up; the game tips each 0.6 rad out from the spine (its local -Y
    # points outward: turned a quarter past the arm) and pans it.
    for i in range(3):
        with k.at(yaw=TAU*i/3):
            with k.part(f'dish{i}', 98, 0, ARM_Z + 8, yaw=pi/2, tilt=0.6, sweep=0.5, period=14, phase=i/3):
                k.cyl(5, 0, 4, 'mast', n=8)
                with k.at(z=3):
                    dish(k, 36, 11, 'dish', 'accent', 30)
    with k.part('tips', 0, 0, DECK + 44, beat=True, blink=0.6, duty=0.45):
        for i in range(3):
            a = TAU*i/3 + pi/3
            k.light(28*cos(a), 28*sin(a), 0, 'tip', 3.4)

    # Docking, fitted 2026-11-21 to the half-size station (STATION_SCALE 2.25): three pads, each taking anything
    # up to a frigate; three berths 3 texels out from the hull at mid-height, so a cruiser lies clear alongside.
    k.pad('pad1', 30.4, -7, DECK, 0)
    k.pad('pad2', -13.6, -29, DECK, radians(-45))
    k.pad('pad3', -13.6, 29, DECK, radians(-45))
    k.berth('berth1', -87.1, -102.5, 84, radians(-45))
    k.berth('berth2', -87.1, 102.5, 84, radians(-135))
    k.berth('berth3', 133.6, 20.8, 84, radians(100))
