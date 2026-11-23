"""Morvak scrap built: a clump of other people's ships, bolted together.

An old hull section is the core. On the bow hangs a salvage maw: two jaws of different length,
bowed out wider than the hull and hooked in at their tips. Nothing matches port to starboard: one big engine
and one small, a tank lashed to one flank and a girder rack to the other, plates patched on
wherever they fitted. The patching is seeded per ship, so a rebuild gives the same wreck."""
from kit import banded, bay, bezier, blob, box, exhaust, ring, rng, rod, slab, sweep, truss, vox, wall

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
    engine(s, .68, 1.0, -.065, -.004, .075)
    engine(s, .66, .90, .095, -.004, .055, OLD)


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


def barrel(s, x0, x1, y, z, r):
    """A salvaged gun: somebody else's barrel lashed along the hull, a teal muzzle."""
    rod(s, 'salvaged gun', (x0, y, z), (x1, y, z), r, 'dark')
    rod(s, 'gun muzzle', (x0, y, z), (x0+vox(s, 2.5), y, z), r*1.35, 'accent')
    for x in (x0+(x1-x0)*.5, x1-vox(s, 2)):
        box(s, 'gun lashing', x-vox(s, 1), x+vox(s, 1), y-r*1.4, y+r*1.4, z-r*1.4, z+r*1.4, 'light')


def ram(s, x0, x1, y, r):
    """A magnet ram on a girder out of the throat, between the jaws (the spinal gun stands on it)."""
    box(s, 'ram girder', x0, x1, y-r*.45, y+r*.45, -r*.5, r*.5, 'dark')
    blob(s, 'ram magnet', (x0+r*.9, y, 0), (r*1.1, r, r*.8), {'top': 'accent', 'side': 'light', 'belly': 'dark'}, sides=8)


def crescent(s, c, rx, ry, a0, a1, w, thick):
    """A piece of a Helios wing, repainted rust."""
    ring(s, 'salvaged crescent', c, rx, ry, [(0, w*.4), (.5, w), (1, w*.3)], thick,
         {'top': 'light', 'side': 'accent', 'belly': 'dark', 'end': 'accent'}, a0=a0, a1=a1, n=24)


def shuttle(s):
    # A round cabin pod off somebody's lander, bolted off-centre on a patched block.
    box(s, 'core', .30, .78, -.10, .14, -.04, .024, OLD, chamfer=.02)
    blob(s, 'cabin pod', (.42, -.10, .03), (.13, .10, .065), {'top': 'light', 'side': 'hull', 'belly': 'dark'})
    blob(s, 'pod window', (.34, -.10, .045), (.06, .07, .04), 'glass')
    jaw(s, 'long jaw', (.32, .10), (.10, .27), (.0, .16), .09, .07, -.04, .022)
    jaw(s, 'short jaw', (.32, -.07), (.14, -.24), (.07, -.15), .085, .07, -.04, .02)
    rod(s, 'drum', (.48, .17, -.005), (.70, .17, -.005), .05, TEAL)
    engine(s, .68, 1.0, .055, -.004, .078)
    engine(s, .66, .90, -.085, -.004, .055, OLD)


def transport(s):
    # Two blocks joined out of line: a tank on one flank, a girder on the other.
    box(s, 'fore block', .22, .56, -.13, .07, -.035, .02, OLD, chamfer=.02)
    box(s, 'aft block', .50, .84, -.06, .14, -.035, .024, RUST, chamfer=.02)
    box(s, 'cab glass', .22, .30, -.10, .02, .02, .05, 'glass')
    box(s, 'patch', .34, .48, -.11, -.01, .018, .045, 'light')
    jaw(s, 'long jaw', (.26, -.09), (.06, -.28), (.0, -.14), .07, .05, -.035, .02)
    jaw(s, 'short jaw', (.26, .04), (.13, .20), (.09, .10), .065, .05, -.035, .016)
    blob(s, 'tank', (.37, .125, -.005), (.10, .055, .04), TEAL)
    banded(s, 'girder', .56, .82, -.14, -.07, -.015, .015, ('dark', 'light'), 5)
    engine(s, .72, 1.0, .09, -.004, .062)
    engine(s, .70, .92, -.035, -.004, .048, OLD)


def freighter(s):
    # A hauler: containers stacked askew to port, a tank lashed to starboard, a boom to work them.
    box(s, 'core', .16, .82, -.09, .07, -.026, .020, OLD, chamfer=vox(s, 1.5))
    box(s, 'fore house', .20, .36, -.075, .02, .020, .046, RUST, chamfer=vox(s, .8))
    box(s, 'cab glass', .19, .215, -.06, .008, .026, .040, 'glass')
    patches(s, 3, .40, .80, -.08, .06, .020)
    jaw(s, 'long jaw', (.20, -.06), (-.01, -.29), (.012, -.08), .06, .036, -.026, .018)
    jaw(s, 'short jaw', (.20, .04), (.06, .22), (.08, .06), .052, .034, -.026, .014)
    throat(s, .14, .17, -.07, .05, -.026, .022)
    for (x0, x1, y0, y1, z0, z1, top) in ((.36, .50, -.20, -.09, -.022, .026, 'accent'), (.52, .68, -.18, -.09, -.022, .022, 'light'),
                                          (.42, .58, -.165, -.095, .024, .058, 'hull')):
        box(s, 'container', x0, x1, y0, y1, z0, z1, {'top': top, 'side': 'dark', 'belly': 'dark', 'end': 'dark'}, chamfer=vox(s, .5))
    blob(s, 'tank', (.50, .125, -.002), (.12, .06, .045), TEAL)
    box(s, 'tank band', .49, .51, .06, .19, -.048, .048, 'dark')
    boom(s, .36, .02, .018, .14, .08, 1)
    engine(s, .72, 1.0, -.04, .0, .046)
    engine(s, .74, .93, .055, -.008, .030, OLD)
    engine(s, .76, .88, .03, .04, .020, TEAL)


def destroyer(s):
    # The scavenger armed: a gun barrel off a tender lashed to port, a piece of sun-wing to starboard.
    box(s, 'core', .15, .80, -.07, .085, -.024, .020, OLD, chamfer=vox(s, 1.5))
    box(s, 'fore house', .20, .38, -.02, .075, .020, .044, RUST, chamfer=vox(s, .8))
    box(s, 'cab glass', .19, .215, -.008, .06, .026, .040, 'glass')
    box(s, 'aft house', .52, .70, -.055, .03, .020, .040, OLD, chamfer=vox(s, 1))
    patches(s, 4, .20, .78, -.06, .08, .020)
    jaw(s, 'long jaw', (.19, .055), (-.01, .29), (.012, .07), .058, .034, -.024, .018)
    jaw(s, 'short jaw', (.19, -.045), (.05, -.22), (.07, -.06), .05, .032, -.024, .014)
    throat(s, .11, .16, -.05, .07, -.024, .022)
    barrel(s, .10, .56, -.125, .0, .016)
    box(s, 'gun tie', .30, .34, -.13, -.06, -.008, .008, 'dark')
    box(s, 'gun tie', .48, .52, -.13, -.06, -.008, .008, 'dark')
    blob(s, 'tank', (.66, -.13, -.002), (.08, .06, .04), TEAL)
    crescent(s, (.50, .03, 0), .17, .16, 30, 125, .05, .022)
    box(s, 'crescent strut', .47, .51, .05, .17, -.008, .008, 'dark')
    boom(s, .44, .03, .018, .14, .07, 1)
    wall(s, 'salvaged fin', [(.60, .020), (.76, .020), (.78, .08), (.70, .08)], -.008, .004, 'accent')
    engine(s, .72, 1.0, .04, .0, .044)
    engine(s, .74, .93, -.05, -.008, .030, OLD)
    engine(s, .76, .88, -.02, .04, .020, TEAL)


def battlecruiser(s):
    # Three old hull sections out of line, a magnet ram in the maw, guns from two navies.
    box(s, 'fore section', .11, .42, -.095, .030, -.020, .018, OLD, chamfer=vox(s, 2))
    box(s, 'mid section', .36, .66, -.040, .100, -.024, .020, RUST, chamfer=vox(s, 2))
    box(s, 'aft section', .60, .86, -.085, .050, -.022, .022, OLD, chamfer=vox(s, 2))
    box(s, 'fore house', .15, .30, -.085, -.01, .018, .034, RUST, chamfer=vox(s, 1))
    box(s, 'cab glass', .144, .16, -.07, -.02, .021, .030, 'glass')
    box(s, 'yard deck', .42, .62, -.02, .09, .020, .034, OLD, chamfer=vox(s, 1))
    box(s, 'aft house', .66, .80, -.07, .01, .022, .040, RUST, chamfer=vox(s, 1))
    patches(s, 3, .13, .40, -.09, .025, .018, 'fore')
    patches(s, 3, .38, .64, -.035, .09, .020, 'mid')
    patches(s, 2, .62, .84, -.08, .04, .022, 'aft')
    jaw(s, 'long jaw', (.15, -.07), (-.01, -.30), (.01, -.10), .046, .026, -.02, .016)
    jaw(s, 'short jaw', (.15, .01), (.03, .21), (.05, .04), .040, .024, -.02, .012)
    throat(s, .095, .115, -.09, .03, -.02, .02)
    ram(s, .02, .11, -.012, .016)
    # Port: a girder rack, two gun barrels of different lengths, a borrowed crystal.
    truss(s, 'girder rack', .30, .56, -.085, -.004, .020, .013)
    barrel(s, .13, .50, -.125, .004, .012)
    box(s, 'gun tie', .34, .36, -.135, -.09, -.006, .006, 'dark')
    box(s, 'gun tie', .44, .46, -.135, -.09, -.006, .006, 'dark')
    sweep(s, 'salvaged shard', [(.66, -.08, 0), (.74, -.19, .008), (.79, -.26, .010)], [.018, .014, vox(s, .4)],
          ('accent', 'light', 'dark'), 6)
    # Starboard: tanks, a piece of sun-wing, a liner's pod on a pylon.
    blob(s, 'tank', (.28, .075, -.002), (.08, .044, .034), TEAL)
    crescent(s, (.56, .06, 0), .17, .16, 20, 110, .04, .014)
    box(s, 'pylon', .70, .74, .05, .20, -.006, .006, 'dark')
    rod(s, 'salvaged pod', (.66, .20, 0), (.80, .20, 0), .020, {'*': 'hull', 'top': 'accent', 'end': 'dark'})
    boom(s, .38, -.04, .016, .13, .055, -1)
    stack(s, .50, .02, .032, .020, .075)
    wall(s, 'salvaged fin', [(.74, .022), (.84, .022), (.86, .065), (.80, .065)], -.035, -.025, 'accent')
    engine(s, .78, 1.0, -.02, -.002, .040)
    engine(s, .80, .95, .065, -.006, .028, OLD)
    engine(s, .82, .90, .03, .038, .017, TEAL)
    engine(s, .80, .93, -.085, .008, .020, OLD)


def carrier(s):
    # A scrapyard with a flight deck off a dead carrier bolted down her port side, not quite true.
    box(s, 'fore section', .10, .40, -.060, .060, -.020, .018, OLD, chamfer=vox(s, 2))
    box(s, 'mid section', .34, .70, -.030, .110, -.024, .020, RUST, chamfer=vox(s, 2))
    box(s, 'aft section', .64, .87, -.070, .070, -.022, .022, OLD, chamfer=vox(s, 2))
    box(s, 'fore house', .14, .28, -.05, .02, .018, .032, RUST, chamfer=vox(s, 1))
    box(s, 'cab glass', .134, .15, -.04, .01, .021, .029, 'glass')
    box(s, 'aft house', .68, .82, -.02, .06, .022, .038, RUST, chamfer=vox(s, 1))
    patches(s, 3, .12, .38, -.055, .055, .018, 'fore')
    patches(s, 3, .36, .68, -.025, .10, .020, 'mid')
    jaw(s, 'long jaw', (.14, -.04), (-.01, -.25), (.01, -.07), .042, .024, -.02, .016)
    jaw(s, 'short jaw', (.14, .04), (.03, .21), (.05, .06), .036, .022, -.02, .012)
    throat(s, .085, .105, -.06, .06, -.02, .02)
    # The flight deck: a slab askew along the port side, a runway and bays in it.
    slab(s, 'flight deck', [(.27, -.225), (.25, -.095), (.70, -.07), (.73, -.205)], -.002, .008,
         {'top': 'hull', 'side': 'dark', 'belly': 'dark'})
    sweep(s, 'runway', [(.27, -.118, .008), (.71, -.094, .008)], [(.005, .003), (.005, .003)], 'accent', 4)
    for x in (.31, .43, .55):
        bay(s, x, x+.07, -.195, -.14, .008, inboard=True)
    for x in (.30, .64):
        box(s, 'deck girder', x, x+.02, -.11, .0, -.008, .006, 'dark')
    # Starboard: a rack of cradles, a tank, a liner's pod.
    banded(s, 'cradle rack', .42, .62, .11, .17, -.012, .026, ('accent', 'dark', 'light'), 5)
    blob(s, 'tank', (.26, .095, -.002), (.07, .04, .032), TEAL)
    boom(s, .34, .02, .016, .11, .05, 1)
    stack(s, .52, .05, .020, .018, .065)
    wall(s, 'salvaged fin', [(.76, .022), (.85, .022), (.87, .06), (.81, .06)], -.035, -.027, 'accent')
    engine(s, .80, 1.0, .0, -.002, .036)
    engine(s, .82, .95, .07, -.006, .024, OLD)
    engine(s, .82, .93, -.065, .006, .020, OLD)
    engine(s, .84, .90, .035, .036, .014, TEAL)


def dreadnought(s):
    # The mobile scrapyard: four sections out of line, two smelters, three booms, parts of every navy.
    box(s, 'section one', .10, .34, -.100, .020, -.020, .018, OLD, chamfer=vox(s, 2))
    box(s, 'section two', .30, .56, -.040, .100, -.024, .020, RUST, chamfer=vox(s, 2))
    box(s, 'section three', .52, .74, -.100, .040, -.022, .022, OLD, chamfer=vox(s, 2))
    box(s, 'section four', .70, .88, -.050, .090, -.024, .020, RUST, chamfer=vox(s, 2))
    box(s, 'fore house', .13, .26, -.09, -.02, .018, .032, RUST, chamfer=vox(s, 1))
    box(s, 'cab glass', .124, .14, -.08, -.03, .021, .029, 'glass')
    box(s, 'yard deck', .34, .52, -.02, .09, .020, .032, OLD, chamfer=vox(s, 1))
    box(s, 'mid house', .56, .70, -.09, -.01, .022, .040, RUST, chamfer=vox(s, 1))
    box(s, 'mid tower', .60, .66, -.07, -.03, .040, .056, OLD, chamfer=vox(s, 1))
    box(s, 'aft house', .74, .84, .0, .07, .020, .034, OLD, chamfer=vox(s, 1))
    patches(s, 3, .12, .32, -.095, .015, .018, 'one')
    patches(s, 3, .32, .54, -.035, .09, .020, 'two')
    patches(s, 3, .54, .72, -.095, .03, .022, 'three')
    patches(s, 2, .72, .86, -.045, .08, .020, 'four')
    jaw(s, 'long jaw', (.14, -.075), (-.01, -.30), (.01, -.11), .042, .024, -.02, .016)
    jaw(s, 'short jaw', (.14, .0), (.03, .20), (.05, .03), .036, .022, -.02, .012)
    throat(s, .085, .105, -.095, .02, -.02, .02)
    ram(s, .02, .10, -.022, .015)
    # Port: guns of three lengths, a girder rack, a great borrowed crystal, a radiator off a tender.
    barrel(s, .12, .46, -.130, .004, .011)
    barrel(s, .20, .44, -.153, .0, .008)

    for x in (.30, .40):
        box(s, 'gun tie', x, x+.012, -.16, -.09, -.006, .006, 'dark')
    truss(s, 'girder rack', .34, .52, -.085, -.004, .018, .012)
    sweep(s, 'salvaged shard', [(.62, -.09, 0), (.70, -.20, .008), (.75, -.27, .010)], [.018, .014, vox(s, .4)],
          ('accent', 'light', 'dark'), 6)

    # Starboard: tanks, a piece of sun-wing, a habitat drum, a liner's pod.
    blob(s, 'tank', (.22, .06, -.002), (.07, .04, .032), TEAL)

    crescent(s, (.60, .04, 0), .17, .17, 25, 115, .042, .014)
    box(s, 'crescent strut', .59, .61, .03, .20, -.006, .006, 'dark')
    rod(s, 'salvaged drum', (.62, .075, 0), (.68, .075, 0), .034, {'*': 'light', 'top': 'hull', 'end': 'dark'})
    box(s, 'pylon', .80, .83, .08, .20, -.006, .006, 'dark')
    rod(s, 'salvaged pod', (.76, .20, 0), (.88, .20, 0), .018, {'*': 'hull', 'top': 'accent', 'end': 'dark'})
    boom(s, .30, -.06, .016, .11, .05, -1)


    stack(s, .42, .03, .030, .018, .07)
    stack(s, .56, -.05, .020, .014, .06)
    wall(s, 'salvaged fin', [(.76, .020), (.86, .020), (.88, .06), (.82, .06)], -.03, -.022, 'accent')
    engine(s, .80, 1.0, .01, -.002, .038)
    engine(s, .82, .96, .075, -.006, .026, OLD)
    engine(s, .82, .93, -.045, .0, .020, OLD)
    engine(s, .84, .90, .04, .038, .014, TEAL)

ALL = dict(fighter=fighter, shuttle=shuttle, transport=transport, freighter=freighter, frigate=frigate,
           destroyer=destroyer, cruiser=cruiser, battlecruiser=battlecruiser, carrier=carrier,
           dreadnought=dreadnought)


def build(s):
    ALL[s.cls](s)
