"""Thyren living ships: a manta. No straight lines and no sharp corners anywhere.

A flat lens of a body with a rounded lip and two glowing eyes, wide wings that sweep back to
soft tips (a second lobe behind each scallops the trailing edge), a ribbed dorsal ridge, and
tentacles trailing from the stern. The engines are siphons under the trailing edge, between
the tentacles."""
from kit import bezier, blob, exhaust, loft, sweep, tendril, vox

MANTLE = {'spine': 'accent', 'deck': 'hull', 'strake': 'hull', 'belly': 'light', 'nose': 'hull', 'stern': 'light'}
WING = {'top': 'hull', 'side': 'light', 'belly': 'light', 'end': 'light'}
LOBE = {'top': 'light', 'side': 'light', 'belly': 'dark', 'end': 'light'}


def mantle(s, x1, beam, crown, depth, stripe=0.0):
    """The body: a lens, round at the lip, fullest a third of the way back, drawn in to the tail."""
    loft(s, 'mantle', 0, x1,
         [(0, beam*.42), (.035, beam*.68), (.14, beam*.92), (.34, beam), (.56, beam*.74), (x1, beam*.30)],
         [(0, crown*.25), (.10, crown*.7), (.36, crown), (x1, crown*.45)],
         [(0, -depth*.3), (.3, -depth), (x1, -depth*.4)],
         MANTLE, 'lens', stripe=stripe)


def wing(s, name, root, bend, tip, chord, thick, paint=WING, n=12):
    """A wing along a curve from the shoulder out and back to a soft tip (mirrored)."""
    w = lambda t: (max(vox(s, .7), chord/2 * (1 - t)**.6 * (.75 + .25*min(1, t/.15))), max(vox(s, .55), thick/2 * (1 - .5*t)))
    sweep(s, name, bezier(root, bend, tip, n), w, paint, 8, mirror=True)


def eyes(s, x, y, z, r):
    blob(s, 'eye', (x, y, z), r, 'glow', sides=8, mirror=True)


def ridge(s, x0, x1, w, z0, h, ribs):
    """The dorsal ridge: a smooth hump with green ribs across it."""
    loft(s, 'ridge', x0, x1, [(x0, w*.3), ((x0+x1)/2, w), (x1, w*.35)],
         [(x0, z0), ((x0+x1)*.45, z0+h), (x1, z0+h*.2)], z0-h*.5,
         {'spine': 'accent', 'deck': 'light', 'strake': 'light', 'side': 'hull', 'belly': 'hull'}, 'round',
         stripe=max(vox(s, .6), w*.25))
    for i in range(ribs):
        x = x0 + (x1-x0)*(i+1)/(ribs+1)
        k = 1 - abs((i+1)/(ribs+1) - .45)*1.5
        blob(s, 'rib', (x, 0, z0+h*.25*k), (vox(s, .8), w*1.7*k, h*.8*k), 'accent', sides=8)


def tentacles(s, root_x, spec, r0):
    """Trailing tentacles, each (y at root, y at the bend, y at the tip, tip x, z droop)."""
    for y0, y1, y2, x2, dz in spec:
        tendril(s, 'tentacle', (root_x, y0, 0), ((root_x+x2)/2, y1, dz*.4), (x2, y2, dz), r0,
                max(vox(s, .6), r0*.45), {'top': 'hull', 'side': 'light', 'belly': 'light', 'end': 'accent'},
                n=10, mirror=True)
        blob(s, 'tentacle tip', (x2-vox(s, .4), y2, dz), max(vox(s, .8), r0*.6), 'accent', sides=6, mirror=True)


def siphon(s, x0, x1, y, r, z=-.004):
    """A siphon: a soft tube under the trailing edge, glowing at its mouth."""
    blob(s, 'siphon', ((x0+x1)/2, y, z), ((x1-x0)/2, r*1.25, r*1.1), 'light', mirror=y > 0)
    exhaust(s, x1+vox(s, .8), y, z, r*.8, r*.7, mirror=y > 0, case='light')


def fighter(s):
    # A ray: at this size the wings and the body are one kite-shaped mantle with soft corners
    # (separate wings read as arms on a 20-voxel hull), and two thin tails.
    loft(s, 'mantle', 0, .68, [(0, .06), (.06, .10), (.20, .18), (.36, .32), (.46, .30), (.56, .11), (.68, .045)],
         [(0, .015), (.28, .05), (.68, .02)], [(0, -.01), (.28, -.03), (.68, -.01)], MANTLE, 'lens', stripe=.03)
    eyes(s, .06, .06, .02, .033)
    blob(s, 'ridge', (.35, 0, .035), (.14, .035, .03), 'accent')
    tentacles(s, .60, [(.045, .09, .16, 1.0, 0)], .03)
    siphon(s, .60, .78, 0, .045)


def frigate(s):
    mantle(s, .76, .09, .04, .024, stripe=.008)
    wing(s, 'wing', (.22, .06, 0), (.20, .34, 0), (.62, .29, .004), .105, .026, n=18)
    wing(s, 'wing lobe', (.44, .05, -.004), (.50, .23, -.004), (.76, .17, 0), .065, .020, LOBE, n=14)
    eyes(s, .04, .05, .016, .022)
    ridge(s, .16, .68, .028, .024, .034, 4)
    tentacles(s, .70, [(.03, .085, .045, 1.0, -.008), (.07, .17, .13, .93, .004)], .015)
    siphon(s, .70, .84, 0, .024)
    siphon(s, .68, .80, .10, .016)


def cruiser(s):
    # A leviathan: a longer body, three wing lobes a side, a ribbed back, six tentacles.
    mantle(s, .78, .078, .040, .024, stripe=.006)
    wing(s, 'wing', (.19, .06, 0), (.17, .32, 0), (.56, .28, .004), .098, .022, n=22)
    wing(s, 'wing lobe', (.38, .05, -.003), (.43, .24, -.003), (.70, .19, 0), .062, .018, LOBE, n=18)
    wing(s, 'tail lobe', (.56, .04, -.006), (.61, .16, -.006), (.82, .11, -.002), .044, .015, WING, n=14)
    eyes(s, .03, .042, .016, .016)
    eyes(s, .066, .064, .016, .011)
    ridge(s, .12, .72, .028, .026, .036, 6)
    tentacles(s, .72, [(.02, .06, .03, 1.0, -.010), (.045, .13, .085, .96, .004), (.07, .20, .16, .90, .008)], .014)
    siphon(s, .72, .845, 0, .020)
    siphon(s, .70, .815, .062, .014)


def build(s):
    {'fighter': fighter, 'frigate': frigate, 'cruiser': cruiser}[s.cls](s)
