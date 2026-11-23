"""Nadir void tenders: modules clamped along a truss spine. Function over form.

From above a ladder: a blunt docking collar, a pressure-sphere cabin, then a spine with gaps
where only the girder shows, between cylinders, sphere tanks, a habitat drum and radiator panels
set square to the keel. Nothing is swept and nothing is pointed."""
from kit import banded, bay, blob, box, exhaust, plug, rod, sweep, truss, vox

SKIN = {'top': 'hull', 'side': 'hull', 'belly': 'light', 'end': 'light'}
BLOCK = {'top': 'light', 'side': 'hull', 'belly': 'dark', 'end': 'dark'}
SLATS = ('accent', 'dark')
# A small hull's radiator, one violet panel: two-tone slats at this size read as noise.
PANEL = {'top': 'accent', 'side': 'dark', 'belly': 'dark', 'end': 'dark'}
# The small hulls' engine block, read from behind: a pale frame round twin square outlets.
REAR = {'top': 'light', 'side': 'hull', 'belly': 'dark', 'end': 'light'}


def collar(s, r, x1):
    """The docking collar: a short open-ended tube with a flange, flat across the bow."""
    rod(s, 'docking collar', (0, 0, 0), (x1, 0, 0), r*1.15, {'*': 'light', 'top': 'hull', 'end': 'dark'})
    rod(s, 'collar flange', (x1*.45, 0, 0), (x1, 0, 0), r*1.5, 'accent')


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
    # (On the long hulls the block runs back to where the outlets start, or they hang loose.)
    box(s, 'engine block', x0, .975 if s.length <= 120 else 1-plug(s), -w, w, -h, h, BLOCK, chamfer=vox(s, 1.2))
    box(s, 'engine deck', x0+.02, .95, -w*.55, w*.55, h, h+vox(s, 1.2), 'accent')
    for y, r in outlets:
        exhaust(s, 1.0, y, 0, r, r*.9, mirror=y > 0)


def mast(s, x, z, h):
    """An antenna mast with a dish: the one thing that stands up."""
    rod(s, 'mast', (x, 0, z), (x, 0, z+h), vox(s, .8), 'light', sides=4)
    blob(s, 'dish', (x, 0, z+h), (vox(s, 2.2), vox(s, 2.2), vox(s, .9)), 'accent', sides=8)


def fighter(s):
    # A lander: collar, sphere, a stub of spine through a radiator pair, an engine block.
    # (A pair of sphere tanks yoked behind the cabin: without them the plan is a bare cross.)
    rod(s, 'docking collar', (0, 0, 0), (.10, 0, 0), .085, {'*': 'accent', 'top': 'accent', 'end': 'dark'})
    cabin(s, .23, .11, .0)
    banded(s, 'spine', .30, .82, -.045, .045, -.04, .04, ('dark', 'light'), 3)
    blob(s, 'tank', (.47, .11, 0), .056, {'top': 'light', 'side': 'hull', 'belly': 'dark'}, mirror=True)
    box(s, 'radiator', .64, .78, .04, .27, -.025, .025, PANEL, mirror=True)
    box(s, 'engine block', .81, .96, -.12, .12, -.06, .06, REAR, chamfer=.035)
    box(s, 'engine deck', .82, .93, -.06, .06, .06, .10, 'accent', chamfer=.02)
    exhaust(s, 1.0, .058, 0, .05, .045, mirror=True, sides=4, depth=.04)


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


def drum(s, x0, x1, r):
    """The habitat drum: a fat cylinder on the keel with a band of windows."""
    module(s, x0, x1, 0, 0, r, mirror=False)
    m = (x0+x1)/2
    rod(s, 'drum windows', (m-vox(s, .9), 0, 0), (m+vox(s, .9), 0, 0), r*1.07, 'glass')


def guns(s, x0, x1, y, r, yokes, z=0.0):
    """Gun tubes slung outboard of the forward modules: long dark barrels with a violet muzzle
    ring, yoked to the spine. They stop short of the collar, which stays the bow."""
    rod(s, 'gun tube', (x0, y, z), (x1, y, z), r, 'dark', mirror=True)
    rod(s, 'muzzle', (x0, y, z), (x0+vox(s, 2.5), y, z), r*1.35, 'accent', mirror=True)
    for x in yokes:
        clamp(s, x, y+r, z-r*.7, z+r*.7, max(vox(s, .8), r*.5))


def shuttle(s):
    # A crew bus: collar, sphere, one fat passenger drum on the spine, small radiators, the block.
    rod(s, 'docking collar', (0, 0, 0), (.10, 0, 0), .092, {'*': 'accent', 'top': 'accent', 'end': 'dark'})
    cabin(s, .22, .108, .0)
    banded(s, 'spine', .30, .84, -.04, .04, -.04, .04, ('dark', 'light'), 5)
    module(s, .43, .66, 0, 0, .086, mirror=False)
    rod(s, 'drum windows', (.51, 0, 0), (.57, 0, 0), .099, 'glass')
    box(s, 'radiator', .70, .80, .04, .31, -.02, .02, PANEL, mirror=True)
    box(s, 'engine block', .83, .96, -.10, .10, -.05, .05, REAR, chamfer=.035)
    box(s, 'engine deck', .83, .93, -.055, .055, .055, .095, 'accent', chamfer=.02)
    exhaust(s, 1.0, .056, 0, .048, .042, mirror=True, sides=4, depth=.036)


def transport(s):
    # A lighter: a pair of cargo cylinders yoked to the spine, a radiator pair, the block.
    rod(s, 'docking collar', (0, 0, 0), (.085, 0, 0), .072, {'*': 'accent', 'top': 'accent', 'end': 'dark'})
    cabin(s, .19, .095, .0)
    banded(s, 'spine', .26, .86, -.032, .032, -.032, .032, ('dark', 'light'), 7)
    module(s, .36, .62, .09, 0, .05)
    box(s, 'clamp', .47, .51, -.09, .09, -.016, .016, 'dark')
    box(s, 'radiator', .69, .80, .03, .27, -.02, .02, PANEL, mirror=True)
    box(s, 'engine block', .84, .965, -.095, .095, -.05, .05, REAR, chamfer=.03)
    box(s, 'engine deck', .845, .94, -.05, .05, .05, .08, 'accent', chamfer=.015)
    exhaust(s, 1.0, .05, 0, .04, .036, mirror=True, sides=4, depth=.03)


def freighter(s):
    # A tanker: rows of sphere tanks and cylinders down the truss, gaps between rows.
    collar(s, .052, .06)
    rod(s, 'neck', (.055, 0, 0), (.10, 0, 0), .026, 'dark')
    cabin(s, .15, .062, .004)
    truss(s, 'spine', .20, .87, 0, 0, .034, .024)
    tank(s, .295, .078, 0, .046)
    tank(s, .295, 0, .05, .03, mirror=False)
    module(s, .385, .56, .072, 0, .036)
    module(s, .40, .54, 0, .05, .026, band='light', mirror=False)
    clamp(s, .47, .08, -.012, .012, .01)
    tank(s, .655, .078, 0, .046)
    radiators(s, .735, .81, .05, .21, 0, 3)
    drive(s, .87, .075, .042, [(.04, .03)])


def destroyer(s):
    # The frigate's ladder with gun tubes slung outboard of the first row.
    collar(s, .046, .052)
    rod(s, 'neck', (.05, 0, 0), (.09, 0, 0), .022, 'dark')
    cabin(s, .135, .054, .004)
    truss(s, 'spine', .18, .87, 0, 0, .030, .021)
    module(s, .24, .40, .062, 0, .027)
    module(s, .26, .37, 0, .044, .022, band='light', mirror=False)
    guns(s, .075, .40, .108, .013, (.27, .37))
    tank(s, .46, .064, 0, .033)
    drum(s, .525, .595, .070)
    radiators(s, .655, .75, .05, .24, 0, 4)
    module(s, .775, .85, .058, 0, .022, band='light')
    mast(s, .70, .026, .06)
    drive(s, .87, .072, .040, [(.038, .028)])


def battlecruiser(s):
    # A long tender armed like a battery: two pairs of gun tubes forward, three rows of modules.
    collar(s, .042, .046)
    rod(s, 'neck', (.046, 0, 0), (.07, 0, 0), .015, 'dark')
    cabin(s, .10, .042, .004)
    truss(s, 'spine', .135, .885, 0, 0, .026, .019)
    module(s, .17, .33, .056, 0, .024)
    module(s, .20, .30, 0, .041, .020, band='light', mirror=False)
    guns(s, .06, .34, .098, .011, (.21, .31))
    guns(s, .16, .34, .128, .008, (.25,))
    tank(s, .40, .056, 0, .030)
    tank(s, .445, .056, 0, .030)
    tank(s, .445, 0, .040, .022, mirror=False)
    drum(s, .50, .56, .064)
    module(s, .60, .74, .052, 0, .023)
    module(s, .62, .72, 0, .040, .018, band='light', mirror=False)
    radiators(s, .645, .715, .12, .225, 0, 4)
    tank(s, .79, .052, 0, .027)
    mast(s, .79, .026, .055)
    drive(s, .885, .064, .036, [(.044, .018), (0, .022)])


def carrier(s):
    # A tender with a hangar clamped to each side of the spine: square frames, bays in the roof.
    collar(s, .038, .040)
    rod(s, 'neck', (.04, 0, 0), (.06, 0, 0), .013, 'dark')
    cabin(s, .085, .036, .004)
    truss(s, 'spine', .115, .89, 0, 0, .024, .017)
    module(s, .14, .245, .048, 0, .021)
    for sign in (-1, 1):
        box(s, 'hangar', .28, .68, sign*.105-.055, sign*.105+.055, -.022, .022,
            {'top': 'hull', 'side': 'light', 'belly': 'dark', 'end': 'dark'}, chamfer=vox(s, 1.5))
        box(s, 'hangar mouth', .274, .29, sign*.105-.04, sign*.105+.04, -.012, .012, 'glass')
    for i in range(5):
        x = .30 + i*.076
        bay(s, x, x+.052, .07, .145, .022, mirror=True)
    for x in (.30, .48, .66):
        clamp(s, x, .06, -.008, .008, .006)
    drum(s, .715, .765, .060)
    radiators(s, .80, .835, .05, .15, 0, 2)
    mast(s, .74, .058, .04)
    drive(s, .89, .060, .034, [(.040, .017), (0, .020)])


def dreadnought(s):
    # The longest ladder: gun tubes, three rows of modules, two drums, three radiator pairs.
    collar(s, .036, .038)
    rod(s, 'neck', (.038, 0, 0), (.055, 0, 0), .012, 'dark')
    cabin(s, .078, .034, .004)
    truss(s, 'spine', .105, .895, 0, 0, .022, .016)
    module(s, .13, .25, .048, 0, .020)
    module(s, .15, .23, 0, .034, .016, band='light', mirror=False)
    guns(s, .05, .26, .084, .009, (.16, .24))
    guns(s, .09, .26, .112, .007, (.20,))
    radiators(s, .272, .302, .035, .13, 0, 3)
    tank(s, .34, .048, 0, .026)
    tank(s, .34, 0, .034, .019, mirror=False)
    drum(s, .385, .43, .056)
    module(s, .46, .58, .045, 0, .020)
    module(s, .48, .56, .084, 0, .014, band='light')
    module(s, .48, .56, 0, .034, .016, band='light', mirror=False)
    clamp(s, .52, .092, -.006, .006, .004)
    radiators(s, .49, .55, .105, .23, 0, 4)
    tank(s, .62, .046, 0, .024)
    drum(s, .655, .695, .050)
    module(s, .72, .82, .043, 0, .019)
    module(s, .74, .80, 0, .032, .015, band='light', mirror=False)
    radiators(s, .74, .80, .07, .20, 0, 4)
    tank(s, .855, .042, 0, .022)
    mast(s, .62, .013, .05)
    drive(s, .895, .060, .034, [(.042, .016), (0, .020)])

ALL = dict(fighter=fighter, shuttle=shuttle, transport=transport, freighter=freighter, frigate=frigate,
           destroyer=destroyer, cruiser=cruiser, battlecruiser=battlecruiser, carrier=carrier,
           dreadnought=dreadnought)


def build(s):
    ALL[s.cls](s)
