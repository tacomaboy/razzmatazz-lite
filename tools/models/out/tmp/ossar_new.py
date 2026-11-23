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


def shuttle(s):
    # A crew bus: two stubby pontoons, a yellow cabin slung between them, the cab on the block.
    box(s, 'body', .64, .92, -.21, .21, -.04, .024, STEEL, chamfer=.02)
    banded(s, 'pontoon tip', 0, .10, .12, .21, -.04, .018, HAZARD, 1, mirror=True)
    box(s, 'pontoon', .09, .66, .12, .21, -.04, .018, STEEL, mirror=True)
    box(s, 'crew cabin', .38, .60, -.08, .08, -.03, .034, {'top': 'accent', 'side': 'light', 'end': 'glass'}, chamfer=.02)
    box(s, 'cabin tie', .45, .53, -.13, .13, -.012, .012, 'dark')
    box(s, 'cab', .68, .84, -.09, .09, .02, .098, {'top': 'light', 'side': 'light', 'end': 'light'}, chamfer=.02)
    box(s, 'cab glass', .65, .73, -.06, .06, .035, .08, 'glass')
    exhaust(s, 1.0, .12, -.008, .06, .022, mirror=True)


def transport(s):
    # A lighter: a longer U with two containers carried in the well.
    banded(s, 'pontoon tip', 0, .08, .13, .21, -.035, .018, HAZARD, 1, mirror=True)
    box(s, 'pontoon', .07, .84, .13, .21, -.035, .018, STEEL, mirror=True)
    containers(s, .40, .78, .085, -.022, .03, 2, rows=('accent', 'light'))
    for x in (.48, .68):
        box(s, 'tie', x-.02, x+.02, -.14, .14, -.012, .012, 'dark')
    box(s, 'engine block', .80, .95, -.21, .21, -.04, .026, STEEL, chamfer=.02)
    box(s, 'cab', .82, .93, -.08, .08, .026, .085, DECK, chamfer=.02)
    box(s, 'cab glass', .80, .85, -.055, .055, .036, .07, 'glass')
    exhaust(s, 1.0, .12, -.006, .055, .022, mirror=True)


def freighter(s):
    # A container hauler: five boxes down the well, the forward bay open, a crane to work them.
    y0 = .125
    pontoon(s, .0, .86, y0, .188, -.028, .016, bands=2)
    gantry(s, .14, .016, y0+.01, -.004, .028)
    containers(s, .27, .84, .078, -.018, .026, 5)
    for x in (.42, .65):
        gantry(s, x, .011, y0+.01, 0, .034, cab=False)
    crane(s, .30, y0+.032, .016, .09, .11)
    block(s, .86, .186, -.034, .024, tiers=1)
    exhaust(s, 1.0, .11, -.006, .04, .024, mirror=True)


def destroyer(s):
    # The fork, with a drill between its bows and a gantry for every gun.
    y0 = .125
    pontoon(s, .075, .50, y0, .172, -.024, .014)
    pontoon(s, .46, .86, y0-.008, .194, -.032, .020, bands=2)
    claw(s, 0, .085, y0-.012, .184, -.02, .008)
    steps(s, .60, .86, y0, .194, .020)
    gantry(s, .125, .014, y0+.01, -.004, .026)
    box(s, 'tool arm', .06, .125, -.012, .012, -.006, .010, 'dark')
    sweep(s, 'drill', [(.085, 0, .002), (.06, 0, .002), (.005, 0, .002)], [.016, .03, vox(s, .4)], ('accent', 'dark'), 8)
    gantry(s, .30, .011, y0+.01, .004, .030, cab=False)
    gantry(s, .45, .012, y0+.01, .004, .032)
    containers(s, .62, .85, .06, -.016, .020, 2)
    crane(s, .36, y0+.024, .014, .085, .11)
    block(s, .86, .180, -.034, .026)
    exhaust(s, 1.0, .115, -.005, .036, .022, mirror=True)
    exhaust(s, 1.0, 0, -.005, .028, .020)


def battlecruiser(s):
    # A breaker: the cutting disc, a plasma cutter along each pontoon, four gantries, two cranes.
    y0 = .13
    pontoon(s, .07, .52, y0, .174, -.028, .014, bands=4)
    pontoon(s, .49, .885, y0-.01, .196, -.036, .022, bands=3)
    claw(s, 0, .08, y0-.01, .186, -.02, .01)
    steps(s, .62, .885, y0-.01, .196, .022, n=2)
    bow_tool(s, .045, .042, .10, y0+.01, -.006, .020)
    cutters(s, .16, .47, .152, .014, .009)
    gantry(s, .255, .009, y0+.01, .002, .022, cab=False)
    gantry(s, .40, .010, y0+.01, .004, .026)
    gantry(s, .55, .009, y0+.01, .006, .028, cab=False)
    containers(s, .665, .875, .07, -.018, .020, 3)
    crane(s, .31, y0+.02, .014, .065, .09)
    crane(s, .60, -(y0+.03), .034, .06, .08)
    block(s, .88, .196, -.038, .026, tiers=3)
    exhaust(s, 1.0, .135, -.006, .034, .020, mirror=True)
    exhaust(s, 1.0, .045, -.006, .026, .019, mirror=True)


def carrier(s):
    # A dry dock: the after half of the well is floored with a flight deck, bays along both sides.
    y0 = .13
    pontoon(s, .06, .50, y0, .172, -.026, .012, bands=4)
    pontoon(s, .47, .89, y0-.01, .194, -.034, .020, bands=3)
    claw(s, 0, .07, y0-.01, .184, -.02, .01)
    steps(s, .64, .89, y0-.01, .194, .020, n=2)
    gantry(s, .12, .009, y0+.01, -.004, .018)
    gantry(s, .30, .009, y0+.01, .0, .020, cab=False)
    gantry(s, .45, .009, y0+.01, .002, .022)
    box(s, 'flight deck', .52, .89, -y0, y0, -.016, -.006, {'top': 'light', 'side': 'dark', 'belly': 'dark', 'end': 'dark'})
    banded(s, 'runway', .53, .88, -.010, .010, -.008, -.003, HAZARD, 10)
    for i in range(4):
        x = .535 + i*.088
        bay(s, x, x+.058, .045, .115, -.006, mirror=True)
    for x in (.575, .70):
        gantry(s, x, .008, y0+.01, .014, .030, cab=False)
    crane(s, .36, y0+.02, .012, .06, .08)
    crane(s, .22, -(y0+.02), .012, .05, .07)
    block(s, .885, .194, -.036, .024, tiers=3)
    exhaust(s, 1.0, .135, -.006, .032, .019, mirror=True)
    exhaust(s, 1.0, .045, -.006, .024, .018, mirror=True)


def dreadnought(s):
    # The floating shipyard: a gantry at every battery, a hull on the slip, cutters, three cranes.
    y0 = .128
    pontoon(s, .065, .50, y0, .172, -.030, .014, bands=5)
    pontoon(s, .47, .895, y0-.01, .196, -.038, .022, bands=4)
    claw(s, 0, .075, y0-.01, .184, -.02, .01)
    steps(s, .60, .895, y0-.01, .196, .022, n=3)
    bow_tool(s, .045, .040, .105, y0+.01, -.006, .018, w=.009)
    cutters(s, .15, .46, .150, .014, .008)
    for x, cab in ((.275, False), (.375, True), (.50, False), (.61, True), (.725, False)):
        gantry(s, x, .008, y0+.01, .004, .024, cab=cab)
    # A hull on the slip: a keel and ribs between two gantries.
    box(s, 'slip keel', .40, .59, -.006, .006, -.012, .004, 'dark')
    for i in range(6):
        x = .41 + i*.032
        k = 1 - abs(i-2.5)/4.5
        box(s, 'slip rib', x, x+.008, -.05*k, .05*k, -.010, .010*k, 'light' if i % 2 else 'accent')
    containers(s, .75, .885, .07, -.018, .020, 2)
    crane(s, .31, y0+.02, .014, .055, .08)
    crane(s, .56, -(y0+.03), .034, .05, .07)
    crane(s, .68, y0+.03, .044, .045, .06)
    block(s, .89, .196, -.040, .026, tiers=3)
    exhaust(s, 1.0, .135, -.006, .034, .020, mirror=True)
    exhaust(s, 1.0, .045, -.006, .026, .019, mirror=True)
