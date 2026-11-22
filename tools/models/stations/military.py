"""Military outpost: a fortress in orbit. A stepped, armoured octagonal keep with the landing deck on
its crown and a long armoured keel spike underneath, so it hangs like a double-ended citadel; four
bastion wings taper out to battery pods (two twin-gun turrets, two missile batteries), each pod
coming to a point below; lit hangar mouths on the diagonals; red armour bands.

Moving parts: the two gun turrets sweep their arcs, a radar turns on a mast off the keep, and the
keel's warning light flashes on the beat."""
from math import cos, pi, radians, sin

from kit import TAU

PAINT = dict(armour='c63c3c', gun='3b4252', plate='7d8798')
GLOW = dict(red='ff4040', hangar='ffb347', amber='ffd166', window='9fe8ff')

DECK = 118
OCT = pi/8   # flat faces toward the axes


def octa(k, r0, z0, z1, role, r1=None, top=None):
    k.cyl(r0, z0, z1, role, r1=r1, n=8, phase=OCT, top=top)


def turret(k):
    """A twin-gun turret about its own origin (the ring it turns on), guns along +X."""
    k.cyl(9, -2, 2, 'gun', n=8)
    k.cbox(0, 0, 0, 20, 22, 11, 'plate')
    k.cbox(-1, 0, 11, 14, 14, 2.4, 'armour')
    for y in (-6, 6):
        k.box(8, 30, y - 2, y + 2, 3, 7, 'gun')
        k.box(26, 31, y - 2.6, y + 2.6, 2.4, 7.6, 'plate')
    k.light(-6, -12, 7, 'amber', 2.6)
    k.light(-6, 12, 7, 'amber', 2.6)


def build(k, S):
    # Keel: the keep's underside steps in to an armoured spike, red bands, a beacon at the point.
    octa(k, 44, -18, 0, 'hull2', r1=64)
    octa(k, 45, -16, -12, 'armour', r1=48)
    octa(k, 26, -40, -18, 'plate', r1=44)
    octa(k, 14, -62, -40, 'hull2', r1=26)
    octa(k, 15, -50, -46, 'armour')
    k.cyl(2, -96, -62, 'gun', r1=12, n=8, phase=OCT)
    for i in range(4):
        with k.at(yaw=TAU*i/4 + pi/4):
            k.beam((14, 0, -44), (30, 0, -74), 4, 4, 'gun')
            k.light(30, 0, -77, 'red', 2.6)
    # Keep: three stepped armoured tiers with red bands and window slits.
    octa(k, 66, 0, 34, 'hull', r1=62, top='plate')
    octa(k, 67, 14, 20, 'armour')
    octa(k, 54, 34, 70, 'hull', r1=50, top='plate')
    octa(k, 51.5, 56, 60, 'window')
    octa(k, 42, 70, DECK - 14, 'hull', r1=38)
    k.cyl(40.6, 88, 92, 'window', r1=39.8, n=8, phase=OCT)
    octa(k, 39.8, DECK - 22, DECK - 18, 'armour', r1=39)
    k.cyl(39, DECK - 14, DECK - 3, 'armour', r1=44, n=4, phase=pi/4)
    k.deck_rect(58, 58, DECK, 3)
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.cbox(sx*32.5, sy*32.5, DECK-10, 3, 3, 14, 'gun')
            k.light(sx*32.5, sy*32.5, DECK+4, 'red', 3)
    # Bastion wings: tapered in plan and in section (thin at the tip, sloping underneath).
    for i in range(4):
        with k.at(yaw=TAU*i/4):
            k.solid([[(50, -24, 2), (50, 24, 2), (50, 24, 30), (50, -24, 30)],
                     [(84, -15, 18), (84, 15, 18), (84, 15, 30), (84, -15, 30)]], 'hull2')
            k.poly([(50, -24), (84, -15), (84, 15), (50, 24)], 30, 33, 'armour')
            k.box(52, 82, -1.5, 1.5, 33, 34, 'window')
            # Battery pod: an armoured octagonal drum, pointed below, a red band.
            k.cyl(22, 12, 34, 'hull', n=8, x=98, phase=OCT, top='plate')
            k.cyl(23, 18, 23, 'armour', n=8, x=98, phase=OCT)
            k.cyl(3, -26, 12, 'hull2', r1=22, n=8, x=98, phase=OCT)
            k.cyl(14, -2, 2, 'armour', n=8, x=98, phase=OCT, r1=16)
            k.light(98, 0, -29, 'red', 2.6)
            k.cyl(16, 34, 40, 'gun', n=8, x=98, phase=OCT)
            if i % 2:
                # Missile battery: two racks of tubes with red caps.
                for y in (-7, 7):
                    k.cbox(98, y, 40, 14, 10, 10, 'plate')
                    for dx in (-3.5, 3.5):
                        for dy in (-2.5, 2.5):
                            k.cbox(98 + dx, y + dy, 50, 3.4, 3.4, 1.6, 'armour')
                k.light(98, 0, 46, 'amber', 2.6)
    # Window slits round the lower and middle tiers, and plate seams on the upper tier.
    for i in range(16):
        with k.at(yaw=TAU*i/16 + TAU/32):
            k.box(64.2, 66.6, -2.5, 2.5, 25, 29, 'window')
            k.box(51.4, 53.4, -2, 2, 42, 46, 'window')
    k.cyl(41.2, 80, 82, 'plate', r1=40.8, n=8, phase=OCT)
    k.cyl(39.6, 98, 100, 'plate', r1=39.4, n=8, phase=OCT)
    # Hangar mouths on the four diagonal faces of the lower tier: a dark recess with a lit lip.
    for i in range(4):
        with k.at(yaw=TAU*i/4 + pi/4):
            k.box(57, 66, -16, 16, 3, 24, 'dark')
            k.box(60, 69, -18, 18, 2, 4, 'hangar')
            k.box(60, 69, -18, -16, 4, 26, 'gun')
            k.box(60, 69, 16, 18, 4, 26, 'gun')
            k.box(60, 69, -18, 18, 24, 27, 'gun')
    # Point-defence turrets on three of the middle tier's diagonals; a radar mast on the fourth.
    for i in range(3):
        with k.at(yaw=TAU*i/4 + pi/4):
            k.cyl(7, 70, 76, 'gun', n=8, x=44)
            k.cbox(44, 0, 76, 10, 10, 6, 'plate')
            for y in (-2.5, 2.5):
                k.box(48, 60, y-1.2, y+1.2, 78, 80.4, 'gun')
    with k.at(yaw=-pi/4):
        k.cyl(6, 70, 74, 'gun', n=8, x=46)
        k.cbox(46, 0, 74, 3, 3, 16, 'plate')

    # Moving parts --------------------------------------------------------------------------------
    for i in (0, 2):
        with k.at(yaw=TAU*i/4):
            with k.part(f'turret{i // 2}', 98, 0, 40, sweep=0.55, period=9, phase=i*.18):
                turret(k)
    with k.at(yaw=-pi/4):
        with k.part('radar', 46, 0, 90, spin=0.9):
            k.cbox(0, 0, -1, 5, 5, 4, 'gun')
            k.solid([[(-3, -14, 2), (1, -14, 2), (1, 14, 2), (-3, 14, 2)],
                     [(-1, -16, 12), (3, -16, 12), (3, 16, 12), (-1, 16, 12)]], 'plate')
            k.box(1, 3.4, -12, 12, 6, 8, 'armour')
            k.light(-1, 0, 12, 'red', 2.4)
    with k.part('beacon', 0, 0, -98, beat=True, blink=0.6, duty=0.3):
        k.light(0, 0, -2, 'red', 4.4)

    # Docking, fitted 2026-11-21 to the half-size station (STATION_SCALE 2.25): four pads on the
    # flight deck, one to a quarter, each taking anything up to a frigate; a berth 3 texels off the
    # tip of each X arm, low down, so a cruiser lies clear alongside.
    k.pad('pad1', -18, -24, DECK, radians(-45))
    k.pad('pad2', -24, 20, DECK, 0)
    k.pad('pad3', 26, -18, DECK, 0)
    k.pad('pad4', 20, 26, DECK, radians(-45))
    k.berth('berth1', 118.5, 10.4, 7, radians(-85))
    k.berth('berth2', -117.6, 10.3, 7, radians(-95))
