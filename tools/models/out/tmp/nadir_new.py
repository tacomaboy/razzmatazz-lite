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
    rod(s, 'docking collar', (0, 0, 0), (.12, 0, 0), .08, {'*': 'light', 'top': 'accent', 'end': 'dark'})
    cabin(s, .22, .115, .0)
    banded(s, 'spine', .30, .84, -.04, .04, -.04, .04, ('dark', 'light'), 5)
    module(s, .42, .66, 0, 0, .105, mirror=False)
    rod(s, 'drum windows', (.51, 0, 0), (.57, 0, 0), .112, 'glass')
    banded(s, 'radiator', .70, .80, .04, .25, -.025, .025, SLATS, 2, mirror=True)
    box(s, 'engine block', .82, .96, -.11, .11, -.045, .045, BLOCK, chamfer=.03)
    exhaust(s, 1.0, 0, 0, .09, .04)


def transport(s):
    # A lighter: a pair of cargo cylinders yoked to the spine, a radiator pair, the block.
    rod(s, 'docking collar', (0, 0, 0), (.10, 0, 0), .062, {'*': 'light', 'top': 'accent', 'end': 'dark'})
    cabin(s, .19, .095, .0)
    banded(s, 'spine', .26, .86, -.032, .032, -.032, .032, ('dark', 'light'), 7)
    module(s, .36, .62, .09, 0, .05)
    box(s, 'clamp', .47, .51, -.09, .09, -.016, .016, 'dark')
    banded(s, 'radiator', .69, .80, .03, .27, -.02, .02, SLATS, 3, mirror=True)
    box(s, 'engine block', .84, .965, -.10, .10, -.045, .045, BLOCK, chamfer=.025)
    exhaust(s, 1.0, .05, 0, .04, .036, mirror=True)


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
    guns(s, .12, .34, .130, .008, (.25,))
    radiators(s, .36, .40, .04, .15, 0, 3)
    tank(s, .445, .056, 0, .030)
    tank(s, .445, 0, .040, .022, mirror=False)
    drum(s, .50, .56, .064)
    module(s, .60, .74, .052, 0, .023)
    module(s, .62, .72, .097, 0, .016, band='light')
    module(s, .62, .72, 0, .040, .018, band='light', mirror=False)
    clamp(s, .67, .105, -.007, .007, .005)
    radiators(s, .645, .715, .12, .24, 0, 4)
    tank(s, .79, .052, 0, .027)
    radiators(s, .832, .866, .04, .14, 0, 2)
    mast(s, .79, .026, .055)
    drive(s, .885, .064, .036, [(.044, .018), (0, .022)])


def carrier(s):
    # A tender with a hangar clamped to each side of the spine: square frames, bays in the roof.
    collar(s, .038, .040)
    rod(s, 'neck', (.04, 0, 0), (.06, 0, 0), .013, 'dark')
    cabin(s, .085, .036, .004)
    truss(s, 'spine', .115, .89, 0, 0, .024, .017)
    module(s, .14, .245, .048, 0, .021)
    module(s, .16, .22, 0, .036, .016, band='light', mirror=False)
    for sign in (-1, 1):
        box(s, 'hangar', .28, .68, sign*.105-.055, sign*.105+.055, -.022, .022,
            {'top': 'hull', 'side': 'light', 'belly': 'dark', 'end': 'dark'}, chamfer=vox(s, 1.5))
        box(s, 'hangar mouth', .274, .29, sign*.105-.04, sign*.105+.04, -.012, .012, 'glass')
    for i in range(5):
        x = .30 + i*.076
        bay(s, x, x+.052, .07, .145, .022, mirror=True)
        box(s, 'hangar frame', x+.058, x+.066, .048, .162, -.024, .026, 'light', mirror=True)
    drum(s, .715, .765, .060)
    radiators(s, .79, .855, .05, .22, 0, 4)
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
    mast(s, .64, .024, .045)
    drive(s, .895, .060, .034, [(.042, .016), (0, .020)])
