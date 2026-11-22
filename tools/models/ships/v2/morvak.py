"""Morvak scrap built: a clump of other people's ships, bolted together.

An old hull section is the core. On the bow hangs a salvage maw: two jaws of different length,
bowed out wider than the hull and hooked in at their tips. Nothing matches port to starboard: one big engine
and one small, a tank lashed to one flank and a girder rack to the other, plates patched on
wherever they fitted. The patching is seeded per ship, so a rebuild gives the same wreck."""
from kit import bezier, blob, box, exhaust, rng, rod, sweep, truss, vox, wall

OLD = {'top': 'hull', 'side': 'light', 'belly': 'dark', 'end': 'light'}
RUST = {'top': 'light', 'side': 'light', 'belly': 'dark', 'end': 'dark'}
TEAL = {'top': 'accent', 'side': 'accent', 'belly': 'dark', 'end': 'dark'}
JAW = {'top': 'hull', 'side': 'dark', 'belly': 'dark'}


def jaw(s, name, root, elbow, tip, w0, w1, z0, z1):
    """One jaw of the maw in plan: an arm from its hinge on the hull, bowed out toward `elbow`
    and hooked back in to its tip, so the two jaws close round an open mouth (two straight
    prongs read as antennae). A teal tooth caps the tip."""
    zc, th = (z0+z1)/2, (z1-z0)/2
    path = bezier((root[0], root[1], zc), (elbow[0], elbow[1], zc), (tip[0], tip[1], zc), 9)
    sweep(s, name, path, lambda t: (w0/2 + (w1-w0)/2*t, th*(1 - .25*t)), JAW, 6)
    blob(s, name+' tooth', (tip[0], tip[1], zc), (w1*.8, w1*.8, th*1.15), 'accent', sides=6)


def throat(s, x0, x1, y0, y1, z0, z1):
    """The back of the mouth: a dark scoop face across the bow of the core, a teal rim over it."""
    box(s, 'maw throat', x0, x1, y0, y1, z0, z1, 'dark')
    box(s, 'maw rim', x0, x1, y0, y1, z1, z1+vox(s, .9), 'accent')


def engine(s, x0, x1, y, z, r, paint=RUST):
    """A salvaged engine: a drum with a collar, whatever size was going."""
    rod(s, 'engine', (x0, y, z), (x1-.012, y, z), r, paint)
    rod(s, 'engine collar', (x0+(x1-x0)*.3, y, z), (x0+(x1-x0)*.45, y, z), r*1.18, 'dark')
    exhaust(s, x1, y, z, r*.78, r*.74)


def patches(s, n, x0, x1, y0, y1, z, salt=''):
    """Seeded plates patched on to the top of the core: rust, teal, bare."""
    r = rng(s, salt)
    for _ in range(n):
        w, d = r.uniform(.03, .08), r.uniform(.02, .06)
        x, y = r.uniform(x0, x1-w), r.uniform(y0, y1-d)
        box(s, 'patch', x, x+w, y, y+d, z-vox(s, .5), z+r.choice((.7, 1.0, 1.4))*vox(s),
            r.choice(('light', 'light', 'accent', 'dark', 'hull')))


def boom(s, x, y, z, reach, rise, side):
    """A crane boom cocked out over one flank."""
    t = vox(s, .9)
    box(s, 'boom post', x-t, x+t, y-t, y+t, z, z+rise, 'dark')
    sweep(s, 'boom', [(x, y, z+rise), (x-reach, y+side*reach*.45, z+rise*1.25)], [(t, t), (t*.8, t*.8)], 'accent', 4)
    box(s, 'boom hook', x-reach-t, x-reach+t, y+side*reach*.45-t, y+side*reach*.45+t, z+rise*.7, z+rise*1.25, 'light')


def stack(s, x, y, z, r, h):
    """The smelter stack: a crooked chimney with fire in its throat."""
    sweep(s, 'smelter stack', [(x, y, z), (x+r*.3, y, z+h*.6), (x+r*.2, y+r*.2, z+h)], [r, r*.85, r*.75], RUST, 6)
    blob(s, 'smelter fire', (x+r*.2, y+r*.2, z+h), (r*.6, r*.6, vox(s, .9)), 'glow', sides=6)


def fighter(s):
    box(s, 'core', .26, .78, -.14, .10, -.04, .024, OLD, chamfer=.02)
    box(s, 'patch', .38, .58, -.09, .02, .02, .065, 'light')
    box(s, 'cab glass', .26, .36, -.07, .03, .02, .055, 'glass')
    # The maw: a long port jaw and a short starboard one, both flaring.
    # (At this size the jaws only lean in at their tips: hooked right round, they closed into a ring.)
    jaw(s, 'long jaw', (.30, -.10), (.10, -.27), (.0, -.17), .09, .07, -.04, .022)
    jaw(s, 'short jaw', (.30, .07), (.17, .23), (.11, .15), .085, .07, -.04, .02)
    blob(s, 'tank', (.50, .14, -.008), (.10, .06, .04), TEAL)
    engine(s, .70, 1.0, -.06, -.008, .052)
    engine(s, .68, .90, .09, -.005, .042, OLD)


def frigate(s):
    box(s, 'core', .15, .80, -.088, .068, -.024, .020, OLD, chamfer=vox(s, 1.5))
    box(s, 'fore house', .20, .40, -.075, .025, .024, .044, RUST, chamfer=vox(s, .8))
    box(s, 'cab glass', .19, .215, -.06, .012, .028, .040, 'glass')
    box(s, 'aft house', .54, .70, -.03, .055, .020, .040, OLD, chamfer=vox(s, 1))
    patches(s, 4, .20, .78, -.08, .06, .020)
    jaw(s, 'long jaw', (.19, -.06), (-.01, -.30), (.012, -.075), .058, .034, -.024, .018)
    jaw(s, 'short jaw', (.19, .04), (.05, .23), (.07, .065), .05, .032, -.024, .014)
    throat(s, .135, .16, -.07, .05, -.024, .022)
    # Port: a rack of girders and a salvaged fin. Starboard: a tank, lashed on with a band.
    truss(s, 'girder rack', .32, .60, -.13, -.004, .024, .014)
    box(s, 'rack tie', .34, .37, -.12, -.09, -.008, .008, 'dark')
    box(s, 'rack tie', .54, .57, -.12, -.09, -.008, .008, 'dark')
    wall(s, 'salvaged fin', [(.60, .0), (.78, .0), (.80, .07), (.72, .07)], -.18, -.165, 'accent')
    box(s, 'fin root', .62, .78, -.17, -.09, -.01, .01, 'light')
    blob(s, 'tank', (.42, .13, -.002), (.10, .055, .042), TEAL)
    box(s, 'tank band', .41, .43, .07, .19, -.045, .045, 'dark')
    blob(s, 'small tank', (.62, .105, 0), (.055, .04, .032), RUST)
    boom(s, .46, -.03, .018, .15, .07, -1)
    engine(s, .72, 1.0, -.045, .0, .044)
    engine(s, .74, .93, .06, -.008, .030, OLD)
    engine(s, .76, .88, .035, .04, .020, TEAL)


def cruiser(s):
    # A mobile scrapyard: two old hull sections end to end, not quite in line.
    box(s, 'fore section', .12, .50, -.092, .030, -.020, .018, OLD, chamfer=vox(s, 2))
    box(s, 'aft section', .44, .84, -.045, .092, -.024, .020, RUST, chamfer=vox(s, 2))
    box(s, 'fore house', .17, .34, -.082, -.002, .020, .036, RUST, chamfer=vox(s, 1))
    box(s, 'cab glass', .163, .18, -.068, -.014, .023, .032, 'glass')
    box(s, 'yard deck', .52, .78, -.03, .08, .024, .038, OLD, chamfer=vox(s, 1))
    patches(s, 5, .14, .48, -.085, .025, .018, 'fore')
    patches(s, 6, .46, .82, -.047, .08, .020, 'aft')
    jaw(s, 'long jaw', (.16, -.065), (-.01, -.29), (.01, -.085), .048, .028, -.02, .016)
    jaw(s, 'short jaw', (.16, .01), (.04, .20), (.06, .045), .042, .026, -.02, .012)
    throat(s, .105, .125, -.085, .025, -.02, .02)
    # Port: girders and a borrowed crystal. Starboard: tanks and a liner's pod on a pylon.
    truss(s, 'girder rack', .26, .54, -.115, -.004, .022, .014)
    for x in (.30, .48):
        box(s, 'rack tie', x, x+.02, -.11, -.08, -.006, .006, 'dark')
    sweep(s, 'salvaged shard', [(.60, -.055, 0), (.70, -.18, .008), (.76, -.25, .010)],
          [.018, .015, vox(s, .4)], ('accent', 'light', 'dark'), 6)
    blob(s, 'tank', (.30, .10, -.002), (.085, .048, .036), TEAL)
    blob(s, 'tank', (.43, .105, -.002), (.045, .036, .030), RUST)

    box(s, 'pylon', .62, .67, .09, .19, -.006, .006, 'dark')
    rod(s, 'salvaged pod', (.58, .19, 0), (.73, .19, 0), .020, {'*': 'hull', 'top': 'accent', 'end': 'dark'})
    boom(s, .40, -.04, .016, .14, .06, -1)

    stack(s, .50, .0, .024, .022, .085)
    wall(s, 'salvaged fin', [(.72, .020), (.82, .020), (.84, .065), (.78, .065)], -.04, -.03, 'accent')
    engine(s, .76, 1.0, -.015, -.002, .040)
    engine(s, .78, .945, .07, -.008, .028, OLD)
    engine(s, .80, .90, .04, .036, .017, TEAL)
    engine(s, .80, .925, -.075, .010, .019, OLD)


def build(s):
    {'fighter': fighter, 'frigate': frigate, 'cruiser': cruiser}[s.cls](s)
