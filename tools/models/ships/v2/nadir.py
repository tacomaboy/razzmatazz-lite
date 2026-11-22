"""Nadir void tenders: modules clamped along a truss spine. Function over form.

From above a ladder: a blunt docking collar, a pressure-sphere cabin, then a spine with gaps
where only the girder shows, between cylinders, sphere tanks, a habitat drum and radiator panels
set square to the keel. Nothing is swept and nothing is pointed."""
from kit import banded, blob, box, exhaust, rod, sweep, truss, vox

SKIN = {'top': 'hull', 'side': 'hull', 'belly': 'light', 'end': 'light'}
BLOCK = {'top': 'light', 'side': 'hull', 'belly': 'dark', 'end': 'dark'}
SLATS = ('accent', 'dark')


def collar(s, r, x1):
    """The docking collar: a short open-ended tube with a flange, flat across the bow."""
    rod(s, 'docking collar', (0, 0, 0), (x1, 0, 0), r, {'*': 'light', 'top': 'hull', 'end': 'dark'})
    rod(s, 'collar flange', (x1*.5, 0, 0), (x1, 0, 0), r*1.28, 'accent')


def cabin(s, x, r, z=0.0):
    """The pressure sphere, a window band across its forward face."""
    blob(s, 'cabin sphere', (x, 0, z), r, SKIN)
    blob(s, 'cabin window', (x-r*.52, 0, z+r*.34), (r*.42, r*.72, r*.36), 'glass')


def module(s, x0, x1, y, z, r, band='accent', mirror=True):
    """A pressure cylinder along the keel, banded at its ends, with a dark end cap."""
    d = min((x1-x0)*.22, vox(s, 2))
    paint = lambda tag, x, k=0: (band if x < x0+d else 'light' if x > x1-d else SKIN.get(tag, 'hull'))
    sweep(s, 'module', [(x0, y, z), (x0+d, y, z), (x1-d, y, z), (x1, y, z)], r, paint, mirror=mirror)


def tank(s, x, y, z, r, mirror=True):
    blob(s, 'tank', (x, y, z), r, {'top': 'light', 'side': 'hull', 'belly': 'dark'}, mirror=mirror)
    blob(s, 'tank band', (x, y, z), (r*.3, r*1.06, r*1.06), 'accent', mirror=mirror)


def clamp(s, x, y, z0, z1, w):
    """A yoke across the spine holding a row of modules to it (and joining them into one hull)."""
    box(s, 'clamp', x-w, x+w, -y, y, z0, z1, 'dark')


def radiators(s, x0, x1, y0, y1, z, n):
    """A square radiator pair on struts: violet slats, a frame along the outer edge."""
    t = vox(s, .8)
    banded(s, 'radiator', x0, x1, y0, y1, z-t, z+t, SLATS, n, mirror=True)
    box(s, 'radiator frame', x0, x1, y1-vox(s, .2), y1+vox(s, 1.1), z-t*1.3, z+t*1.3, 'light', mirror=True)
    box(s, 'radiator strut', (x0+x1)/2-vox(s, .8), (x0+x1)/2+vox(s, .8), 0, y0+vox(s), z-t, z+t, 'dark', mirror=True)


def drive(s, x0, w, h, outlets):
    """The engine block: a plain chamfered box, a lit step on its back, outlets across the stern."""
    box(s, 'engine block', x0, .975, -w, w, -h, h, BLOCK, chamfer=vox(s, 1.2))
    box(s, 'engine deck', x0+.02, .95, -w*.55, w*.55, h, h+vox(s, 1.2), 'accent')
    for y, r in outlets:
        exhaust(s, 1.0, y, 0, r, r*.9, mirror=y > 0)


def mast(s, x, z, h):
    """An antenna mast with a dish: the one thing that stands up."""
    rod(s, 'mast', (x, 0, z), (x, 0, z+h), vox(s, .8), 'light', sides=4)
    blob(s, 'dish', (x, 0, z+h), (vox(s, 2.2), vox(s, 2.2), vox(s, .9)), 'accent', sides=8)


def fighter(s):
    # A lander: collar, sphere, a stub of spine through a radiator pair, an engine block.
    rod(s, 'docking collar', (0, 0, 0), (.12, 0, 0), .07, {'*': 'light', 'top': 'accent', 'end': 'dark'})
    cabin(s, .23, .12, .0)
    banded(s, 'spine', .30, .82, -.045, .045, -.04, .04, ('dark', 'light'), 5)
    banded(s, 'radiator', .61, .77, .04, .31, -.025, .025, SLATS, 2, mirror=True)
    box(s, 'engine block', .81, .96, -.12, .12, -.045, .045, BLOCK, chamfer=.03)
    exhaust(s, 1.0, 0, 0, .10, .04)


def frigate(s):
    collar(s, .048, .055)
    rod(s, 'neck', (.05, 0, 0), (.10, 0, 0), .024, 'dark')
    cabin(s, .145, .058, .004)
    truss(s, 'spine', .19, .87, 0, 0, .032, .022)
    # First row: a pair of cylinders and a shorter one riding on top, so the side view stacks.
    module(s, .255, .43, .074, 0, .030)
    module(s, .27, .39, 0, .046, .024, band='light', mirror=False)
    clamp(s, .34, .08, -.012, .012, .009)
    tank(s, .495, .066, 0, .035)
    # The habitat drum, then a gap, then the radiators.
    module(s, .565, .64, 0, 0, .072, mirror=False)
    rod(s, 'drum windows', (.595, 0, 0), (.61, 0, 0), .077, 'glass')
    radiators(s, .70, .80, .05, .25, 0, 4)
    mast(s, .74, .026, .06)
    drive(s, .87, .070, .040, [(.036, .028)])


def cruiser(s):
    collar(s, .046, .050)
    rod(s, 'neck', (.05, 0, 0), (.075, 0, 0), .016, 'dark')
    cabin(s, .112, .046, .004)
    truss(s, 'spine', .15, .88, 0, 0, .027, .020)
    # Row one: two cylinders a side of different lengths, yoked to the spine.
    module(s, .19, .345, .060, 0, .025)
    module(s, .235, .31, .108, 0, .017, band='light')
    module(s, .20, .30, 0, .042, .020, band='light', mirror=False)
    clamp(s, .27, .115, -.007, .007, .005)
    # A small radiator pair, then four sphere tanks round the spine.
    radiators(s, .38, .425, .04, .15, 0, 3)
    tank(s, .475, .058, 0, .032)
    tank(s, .475, 0, .042, .024, mirror=False)
    # The habitat drum.
    module(s, .535, .60, 0, 0, .066, mirror=False)
    rod(s, 'drum windows', (.562, 0, 0), (.573, 0, 0), .070, 'glass')
    # Row two: one long pair, a dorsal module, and the main radiators outboard of them.
    module(s, .64, .78, .054, 0, .023)
    module(s, .66, .76, 0, .040, .019, band='light', mirror=False)
    radiators(s, .69, .765, .08, .225, 0, 4)
    mast(s, .83, .020, .06)
    drive(s, .885, .062, .036, [(.042, .018), (0, .022)])


def build(s):
    {'fighter': fighter, 'frigate': frigate, 'cruiser': cruiser}[s.cls](s)
