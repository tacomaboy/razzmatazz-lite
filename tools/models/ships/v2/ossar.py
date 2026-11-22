"""Ossar yard tugs and dock frames: two pontoons round an open well. Working machines.

From above a U or a tuning fork: the pontoons run forward from the engine block as twin tool
arms, gantry bridges cross the well, and whatever is being moved sits between them. Every block
is chamfered and the decks step, so it reads as heavy engineering; hazard bands mark the ends
that push."""
from math import cos, pi, sin

from kit import banded, bay, box, exhaust, plug, rod, slab, sweep, vox, wall

STEEL = {'top': 'hull', 'side': 'light', 'belly': 'dark', 'end': 'light'}
DECK = {'top': 'light', 'side': 'hull', 'belly': 'dark', 'end': 'hull'}
HAZARD = ('accent', 'dark')


def pontoon(s, x0, x1, y0, y1, z0, z1, bands=3):
    """One pontoon (mirrored): hazard bands at the pushing end, a stepped deck plate on top."""
    c = vox(s, 1.1)
    d = min(.1, vox(s, 2)*bands)
    banded(s, 'pontoon bow', x0, x0+d, y0, y1, z0, z1, HAZARD, bands, mirror=True)
    box(s, 'pontoon', x0+d, x1, y0, y1, z0, z1, STEEL, chamfer=c, mirror=True)


def claw(s, x0, x1, y0, y1, z0, z1):
    """A pincer on a pontoon's bow: two tines hooked toward each other."""
    m, t = (y0+y1)/2, (y1-y0)*.34
    for a, b in ((y0, y0+t), (y1-t, y1)):
        tip = m + (a+b-2*m)*.18
        slab(s, 'claw', [(x1, a), (x1, b), (x0+(x1-x0)*.4, b), (x0, tip+t*.3), (x0, tip-t*.3), (x0+(x1-x0)*.4, a)],
             z0, z1, {'top': 'accent', 'side': 'dark', 'belly': 'dark'}, mirror=True)


def gantry(s, x, w, y, z0, z1, cab=True):
    """A bridge across the well: a girder, and a yellow trolley on it."""
    box(s, 'gantry', x-w, x+w, -y, y, z0, z1, {'top': 'light', 'side': 'dark', 'belly': 'dark'})
    if cab:
        box(s, 'trolley', x-w*1.3, x+w*1.3, -w*1.6, w*1.6, z1, z1+vox(s, 1.4), 'accent', chamfer=vox(s, .4))


def crane(s, x, y, z, h, reach, mirror=False):
    """A crane standing on a pontoon: a mast, and a jib reaching forward over the well."""
    t = vox(s, .9)
    box(s, 'crane mast', x-t, x+t, y-t, y+t, z, z+h, 'accent', mirror=mirror)
    wall(s, 'crane jib', [(x-reach, z+h*.72), (x+t*3, z+h*.72), (x+t*3, z+h), (x-reach, z+h*.9)],
         y-t*.8, y+t*.8, {'*': 'accent', 'side': 'dark'}, mirror=mirror)


def disc(s, x, y, z, r):
    """A cutting disc flat on its arm."""
    pts = lambda k: [(x + k*r*cos(2*pi*(i+.5)/10), y + k*r*sin(2*pi*(i+.5)/10)) for i in range(10)]
    slab(s, 'cutting disc', pts(1), z-vox(s, .7), z+vox(s, .7), 'dark')
    slab(s, 'disc hub', pts(.5), z-vox(s, 1), z+vox(s, 1), 'accent')


def containers(s, x0, x1, y, z0, z1, n, rows=('light', 'accent', 'hull')):
    """Cargo in the well, a gap of girder between boxes."""
    step = (x1-x0)/n
    for i in range(n):
        box(s, 'container', x0+i*step, x0+(i+.82)*step, -y, y, z0, z1,
            {'top': rows[i % len(rows)], 'side': 'dark', 'belly': 'dark', 'end': 'dark'}, chamfer=vox(s, .5))
    box(s, 'well keel', x0-.01, x1+.01, -vox(s, 1.2), vox(s, 1.2), z0-vox(s, 1.5), z0+vox(s, .5), 'dark')


def fighter(s):
    # A tug: a short wide body, two push-arms, a fat cab.
    # (Heights are picked off the voxel grid's layer boundaries: a 20-voxel hull has no layers to spare.)
    box(s, 'body', .57, .92, -.20, .20, -.04, .024, STEEL, chamfer=.02)
    banded(s, 'push arm tip', 0, .11, .11, .20, -.04, .018, HAZARD, 1, mirror=True)
    box(s, 'push arm', .10, .59, .11, .20, -.04, .018, STEEL, mirror=True)
    box(s, 'cab', .60, .78, -.09, .09, .02, .098, {'top': 'accent', 'side': 'light', 'end': 'light'}, chamfer=.02)
    box(s, 'cab glass', .57, .66, -.06, .06, .035, .08, 'glass')
    exhaust(s, 1.0, .11, -.008, .06, .022, mirror=True)


def frigate(s):
    # A tuning fork: slim tool arms forward of two heavy pontoon hulls, a hazard band on each
    # shoulder where they step out. (All of one thin width, the frame read as a ladder.)
    y0 = .125
    pontoon(s, .075, .50, y0, .170, -.022, .014)
    pontoon(s, .46, .85, y0-.008, .192, -.028, .020, bands=2)
    claw(s, 0, .085, y0-.012, .182, -.02, .008)
    # The decks step up toward the stern.
    box(s, 'pontoon deck', .58, .85, y0+.004, .180, .020, .034, DECK, chamfer=vox(s, .5), mirror=True)
    gantry(s, .155, .015, y0+.01, -.004, .026)
    gantry(s, .45, .012, y0+.01, .004, .032, cab=False)
    containers(s, .64, .85, .058, -.016, .020, 2)
    crane(s, .34, y0+.024, .014, .085, .11, mirror=False)
    # The engine block joins the pontoons; the bridge stands on it.
    box(s, 'engine block', .855, .975, -.176, .176, -.032, .026, STEEL, chamfer=vox(s, 1.5))
    box(s, 'bridge', .855, .93, -.07, .07, .026, .058, DECK, chamfer=vox(s, 1))
    box(s, 'bridge glass', .847, .88, -.045, .045, .036, .050, 'glass')
    banded(s, 'stern band', .955, .975, -.176, .176, -.014, .028, HAZARD, 1)
    exhaust(s, 1.0, .11, -.004, .036, .022, mirror=True)
    exhaust(s, 1.0, 0, -.004, .026, .020)


def cruiser(s):
    # A floating yard frame: the frigate's fork, longer, with a third gantry and a cutting disc.
    y0 = .128
    pontoon(s, .07, .52, y0, .166, -.017, .009, bands=4)
    pontoon(s, .49, .88, y0-.008, .186, -.024, .016, bands=3)
    claw(s, 0, .08, y0-.01, .178, -.016, .008)
    box(s, 'pontoon deck', .74, .88, y0+.002, .176, .016, .026, DECK, chamfer=vox(s, .6), mirror=True)
    # (Gantries stand where the broadside turrets mount: the well gives them no other deck.)
    gantry(s, .125, .012, y0+.01, -.004, .020)
    gantry(s, .35, .010, y0+.01, .004, .022, cab=False)
    gantry(s, .49, .011, y0+.01, .004, .026)
    containers(s, .645, .87, .066, -.014, .016, 2)
    crane(s, .26, y0+.019, .009, .07, .10)
    # A cutting disc on an arm between the bows, off the first gantry.
    box(s, 'tool arm', .045, .125, -.012, .012, -.006, .010, 'dark')
    disc(s, .045, 0, .002, .042)
    box(s, 'engine block', .875, .978, -.186, .186, -.026, .020, STEEL, chamfer=vox(s, 2))
    box(s, 'bridge', .882, .945, -.075, .075, .020, .042, DECK, chamfer=vox(s, 1.2))
    box(s, 'bridge top', .895, .932, -.04, .04, .042, .052, STEEL, chamfer=vox(s, 1))
    box(s, 'bridge glass', .875, .90, -.055, .055, .026, .038, 'glass')
    banded(s, 'stern band', .962, .978, -.186, .186, -.012, .022, HAZARD, 1)
    exhaust(s, 1.0, .125, -.003, .034, .018, mirror=True)
    exhaust(s, 1.0, .035, -.003, .024, .017, mirror=True)


def block(s, x0, w, z0, z1, tiers=2):
    """The engine block that joins the pontoons, a hazard band across its stern, and the bridge
    stepping up on it."""
    x1 = .975 if s.length <= 120 else 1-plug(s)
    box(s, 'engine block', x0, x1, -w, w, z0, z1, STEEL, chamfer=vox(s, 2))
    banded(s, 'stern band', x1-.016, x1, -w, w, z0+(z1-z0)*.3, z1+vox(s, .6), HAZARD, 1)
    a, b, y, z = x0+.007, x1-.03, w*.40, z1
    for i in range(tiers):
        h = .022*(.8**i)
        box(s, 'bridge', a, b, -y, y, z, z+h, DECK if i % 2 == 0 else STEEL, chamfer=vox(s, 1.2))
        if i == 0:
            box(s, 'bridge glass', a-.007, a+.018, -y*.73, y*.73, z+h*.25, z+h*.8, 'glass')
        a, b, y, z = a+.012, b-.012, y*.55, z+h


def steps(s, x0, x1, y0, y1, z, n=1):
    """Deck plates stepping up toward the stern on the after pontoons."""
    for i in range(n):
        a = x0 + (x1-x0)*i/(n+.5)
        box(s, 'pontoon deck', a, x1, y0+.004, y1-.008, z+i*.011, z+(i+1)*.011+.002, DECK, chamfer=vox(s, .6), mirror=True)


def cutters(s, x0, x1, y, z, r):
    """A plasma cutter lying along each pontoon: a dark barrel on two saddles, a yellow muzzle."""
    rod(s, 'cutter', (x0, y, z+r), (x1, y, z+r), r, 'dark', mirror=True)
    rod(s, 'cutter muzzle', (x0, y, z+r), (x0+vox(s, 3), y, z+r), r*1.3, 'accent', mirror=True)
    for x in (x0+(x1-x0)*.35, x1-vox(s, 2)):
        box(s, 'cutter saddle', x-vox(s, 1.2), x+vox(s, 1.2), y-r*1.5, y+r*1.5, z-vox(s, .5), z+r*1.2, 'light', mirror=True)


def bow_tool(s, x, r, gx, y, z0, z1, w=.011):
    """The cutting disc between the bows, on an arm off a gantry at gx (the spinal mount stands here)."""
    gantry(s, gx, w, y, z0, z1)
    box(s, 'tool arm', x, gx, -.012, .012, -.006, .010, 'dark')
    disc(s, x, 0, .002, r)


def sponsons(s, xs, y_in, y_out, z0, z1, w=.016):
    """Gun platforms standing in from each pontoon at a battery's station: the broadside turrets
    mount at .42 to .49 of the half-beam, which is over the well. (A gantry right across at every
    station made the big hulls read as ladders.)"""
    for x in xs:
        box(s, 'sponson', x-w, x+w, y_in, y_out, z0, z1, DECK, chamfer=vox(s, .8), mirror=True)
        box(s, 'sponson edge', x-w, x+w, y_in, y_in+vox(s, 1.2), z0, z1+vox(s, .5), 'accent', mirror=True)


def shuttle(s):
    # A crew bus: two stubby pontoons, a yellow cabin slung between them, the cab on the block.
    box(s, 'body', .68, .92, -.20, .20, -.03, .024, STEEL, chamfer=.02)
    banded(s, 'pontoon tip', 0, .10, .13, .20, -.03, .018, HAZARD, 1, mirror=True)
    box(s, 'pontoon', .09, .70, .13, .20, -.03, .018, STEEL, mirror=True)
    box(s, 'crew cabin', .40, .58, -.07, .07, -.025, .03, {'top': 'accent', 'side': 'light', 'end': 'glass'}, chamfer=.02)
    box(s, 'cabin tie', .45, .53, -.13, .13, -.012, .012, 'dark')
    box(s, 'cab', .72, .86, -.08, .08, .02, .09, {'top': 'light', 'side': 'light', 'end': 'light'}, chamfer=.02)
    box(s, 'cab glass', .69, .76, -.055, .055, .035, .075, 'glass')
    exhaust(s, 1.0, .12, -.008, .06, .022, mirror=True)


def transport(s):
    # A lighter: a longer U with two containers carried in the well.
    banded(s, 'pontoon tip', 0, .08, .14, .20, -.03, .012, HAZARD, 1, mirror=True)
    box(s, 'pontoon', .07, .86, .14, .20, -.03, .012, STEEL, mirror=True)
    containers(s, .42, .76, .07, -.02, .024, 2, rows=('accent', 'light'))
    for x in (.50, .67):
        box(s, 'tie', x-.015, x+.015, -.15, .15, -.01, .01, 'dark')
    box(s, 'engine block', .84, .95, -.20, .20, -.032, .02, STEEL, chamfer=.02)
    box(s, 'cab', .86, .94, -.07, .07, .02, .075, DECK, chamfer=.02)
    box(s, 'cab glass', .84, .88, -.05, .05, .03, .06, 'glass')
    exhaust(s, 1.0, .12, -.006, .055, .022, mirror=True)


def freighter(s):
    # A container hauler: five boxes down the well, the forward bay open, a crane to work them.
    y0 = .13
    pontoon(s, .0, .86, y0, .176, -.022, .012, bands=2)
    gantry(s, .14, .014, y0+.01, -.004, .024)
    containers(s, .30, .84, .07, -.016, .022, 4)
    gantry(s, .56, .010, y0+.01, 0, .030, cab=False)
    crane(s, .30, y0+.023, .012, .09, .11)
    block(s, .86, .176, -.026, .018, tiers=1)
    exhaust(s, 1.0, .11, -.006, .04, .024, mirror=True)


def destroyer(s):
    # The fork, with a drill between its bows and a gantry for every gun.
    y0 = .125
    pontoon(s, .075, .50, y0, .168, -.020, .012)
    pontoon(s, .46, .86, y0-.008, .190, -.026, .018, bands=2)
    claw(s, 0, .085, y0-.012, .180, -.018, .008)
    gantry(s, .125, .014, y0+.01, -.004, .024)
    box(s, 'tool arm', .06, .125, -.012, .012, -.006, .010, 'dark')
    sweep(s, 'drill', [(.085, 0, .002), (.06, 0, .002), (.005, 0, .002)], [.016, .03, vox(s, .4)], ('accent', 'dark'), 8)
    gantry(s, .375, .011, y0+.01, .004, .028)
    containers(s, .64, .85, .06, -.014, .018, 2)
    crane(s, .28, y0+.02, .012, .085, .11)
    block(s, .86, .176, -.030, .022)
    exhaust(s, 1.0, .115, -.005, .036, .022, mirror=True)
    exhaust(s, 1.0, 0, -.005, .028, .020)


def battlecruiser(s):
    # A breaker: the cutting disc, a plasma cutter along each pontoon, gun sponsons, a gantry, a crane.
    y0 = .13
    pontoon(s, .07, .52, .124, .160, -.017, .009, bands=4)
    pontoon(s, .49, .885, .118, .182, -.026, .016, bands=3)
    claw(s, 0, .08, .114, .172, -.016, .008)
    bow_tool(s, .045, .042, .10, y0, -.006, .018)
    cutters(s, .16, .47, .150, .010, .007)
    sponsons(s, (.325, .475), .066, .13, -.008, .010)
    sponsons(s, (.625,), .066, .13, -.008, .016)
    gantry(s, .40, .009, y0, .004, .022)
    containers(s, .69, .875, .058, -.014, .016, 2)
    crane(s, .24, .136, .010, .065, .09)
    block(s, .88, .180, -.028, .020, tiers=2)
    exhaust(s, 1.0, .135, -.006, .034, .020, mirror=True)
    exhaust(s, 1.0, .045, -.006, .026, .019, mirror=True)


def carrier(s):
    # A dry dock: the after half of the well is floored with a flight deck, bays along both sides.
    y0 = .13
    pontoon(s, .06, .50, .124, .158, -.017, .009, bands=4)
    pontoon(s, .47, .89, .120, .178, -.024, .014, bands=3)
    claw(s, 0, .07, .114, .170, -.016, .008)
    gantry(s, .12, .009, y0, -.004, .018)
    sponsons(s, (.30, .45), .066, .13, -.008, .010)
    box(s, 'flight deck', .56, .89, -y0, y0, -.014, -.006, {'top': 'light', 'side': 'dark', 'belly': 'dark', 'end': 'dark'})
    banded(s, 'runway', .61, .88, -.010, .010, -.008, -.003, HAZARD, 8)
    for i in range(3):
        x = .615 + i*.09
        bay(s, x, x+.06, .045, .112, -.006, mirror=True)

    crane(s, .36, .136, .010, .06, .08)
    block(s, .885, .176, -.026, .018, tiers=2)
    exhaust(s, 1.0, .135, -.006, .032, .019, mirror=True)
    exhaust(s, 1.0, .045, -.006, .024, .018, mirror=True)


def dreadnought(s):
    # The floating shipyard: gun sponsons down both pontoons, a hull on the slip, cutters, a crane.
    y0 = .128
    pontoon(s, .065, .50, .120, .160, -.020, .010, bands=5)
    pontoon(s, .47, .895, .114, .184, -.030, .018, bands=4)
    claw(s, 0, .075, .114, .172, -.016, .008)
    bow_tool(s, .045, .040, .105, y0, -.006, .016, w=.008)
    cutters(s, .15, .40, .150, .010, .007)
    sponsons(s, (.275, .375), .068, .13, -.006, .010, w=.011)
    sponsons(s, (.61, .725), .068, .13, -.006, .018, w=.011)
    gantry(s, .50, .007, y0, -.002, .022, cab=False)
    gantry(s, .43, .007, y0, -.002, .020)

    # A hull on the slip: a keel and ribs between two gantries.
    box(s, 'slip keel', .40, .59, -.006, .006, -.012, .004, 'dark')
    for i in range(4):
        x = .415 + i*.05
        k = 1 - abs(i-1.5)/3.5
        box(s, 'slip rib', x, x+.008, -.05*k, .05*k, -.010, .010*k, 'light' if i % 2 else 'accent')
    containers(s, .80, .885, .066, -.016, .018, 1)
    crane(s, .22, .136, .010, .055, .08)
    block(s, .89, .180, -.030, .022, tiers=3)
    exhaust(s, 1.0, .135, -.006, .034, .020, mirror=True)
    exhaust(s, 1.0, .045, -.006, .026, .019, mirror=True)

ALL = dict(fighter=fighter, shuttle=shuttle, transport=transport, freighter=freighter, frigate=frigate,
           destroyer=destroyer, cruiser=cruiser, battlecruiser=battlecruiser, carrier=carrier,
           dreadnought=dreadnought)


def build(s):
    ALL[s.cls](s)
