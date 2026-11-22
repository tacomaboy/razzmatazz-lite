"""Ossar yard tugs and dock frames: two pontoons round an open well. Working machines.

From above a U or a tuning fork: the pontoons run forward from the engine block as twin tool
arms, gantry bridges cross the well, and whatever is being moved sits between them. Every block
is chamfered and the decks step, so it reads as heavy engineering; hazard bands mark the ends
that push."""
from math import cos, pi, sin

from kit import banded, box, exhaust, slab, vox, wall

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


def build(s):
    {'fighter': fighter, 'frigate': frigate, 'cruiser': cruiser}[s.cls](s)
