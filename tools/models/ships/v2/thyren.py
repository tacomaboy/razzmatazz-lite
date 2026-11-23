"""Thyren living ships: a manta. No straight lines and no sharp corners anywhere.

A flat lens of a body with a rounded lip and two glowing eyes, wide wings that sweep back to
soft tips (a second lobe behind each scallops the trailing edge), a ribbed dorsal ridge, and
tentacles trailing from the stern. The engines are siphons under the trailing edge, between
the tentacles."""
from math import cos, pi, sin

from kit import bezier, blob, exhaust, loft, ring, sweep, tendril, vox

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


SAC = {'top': 'light', 'side': 'light', 'belly': 'dark', 'end': 'light'}


def horns(s, x, y, reach, r):
    """Cephalic lobes: the soft horns a manta carries either side of its mouth, curling in."""
    sweep(s, 'horn', bezier((x, y, 0), (x-reach*.75, y+reach*.5, 0), (x-reach, y+reach*.08, 0), 8),
          lambda t: (r*(1 - .5*t), r*.8*(1 - .4*t)), WING, 8, mirror=True)


def nodes(s, root, bend, tip, n, r, t0=.15, t1=.75):
    """Glowing stingers along a wing's leading edge."""
    pts = bezier(root, bend, tip, 21)
    for i in range(n):
        x, y, z = pts[round((t0 + (t1-t0)*i/max(1, n-1))*20)]
        blob(s, 'stinger', (x-r*.6, y+r*.4, z+r*.5), r, 'glow', sides=6, mirror=True)


def shuttle(s):
    # A skate: a nearly round mantle with a humped back, two tails.
    loft(s, 'mantle', 0, .66, [(0, .08), (.06, .16), (.20, .27), (.36, .31), (.50, .26), (.60, .13), (.66, .05)],
         [(0, .02), (.30, .06), (.66, .02)], [(0, -.01), (.30, -.03), (.66, -.01)], MANTLE, 'lens', stripe=.03)
    eyes(s, .06, .08, .025, .033)
    blob(s, 'hump', (.34, 0, .045), (.15, .08, .04), {'top': 'accent', 'side': 'hull', 'belly': 'hull'})
    tentacles(s, .58, [(.05, .10, .14, 1.0, 0)], .03)
    siphon(s, .58, .78, 0, .045)


def transport(s):
    # A cuttlefish: an oval mantle with a scalloped fin down each side.
    loft(s, 'mantle', 0, .70, [(0, .06), (.05, .11), (.20, .16), (.40, .17), (.60, .12), (.70, .05)],
         [(0, .02), (.30, .06), (.70, .02)], [(0, -.01), (.30, -.035), (.70, -.01)], MANTLE, 'lens', stripe=.025)
    for x, r in ((.24, .07), (.46, .07)):
        blob(s, 'fin', (x, .19, 0), (.12, r, .016), WING, mirror=True)
    eyes(s, .05, .06, .02, .028)
    blob(s, 'ridge', (.36, 0, .04), (.16, .035, .03), 'accent')
    tentacles(s, .62, [(.04, .09, .15, 1.0, 0)], .026)
    siphon(s, .62, .80, 0, .04)


def freighter(s):
    # A brooding ray: egg sacs carried under the trailing edge of each wing.
    mantle(s, .74, .11, .05, .03, stripe=.01)
    wing(s, 'wing', (.22, .07, 0), (.20, .33, 0), (.60, .28, .004), .14, .03, n=14)
    for x, y, r in ((.52, .11, .046),):
        blob(s, 'brood sac', (x, y, -.004), (r, r*.9, r*.75), SAC, mirror=True)
        blob(s, 'sac spot', (x, y, r*.6), (r*.4, r*.4, r*.3), 'accent', sides=6, mirror=True)
    eyes(s, .045, .06, .02, .026)
    ridge(s, .16, .60, .03, .03, .035, 3)
    tentacles(s, .68, [(.03, .09, .05, 1.0, -.008), (.08, .19, .15, .92, .004)], .018)
    siphon(s, .68, .83, 0, .028)


def destroyer(s):
    # A hunting manta: horns beside the mouth, sharper wings, three pairs of tentacles.
    mantle(s, .76, .085, .04, .024, stripe=.008)
    horns(s, .12, .05, .11, .022)
    wing(s, 'wing', (.22, .06, 0), (.16, .36, 0), (.66, .30, .004), .10, .026, n=20)
    wing(s, 'wing lobe', (.44, .05, -.004), (.50, .24, -.004), (.78, .18, 0), .062, .020, LOBE, n=14)
    eyes(s, .04, .048, .016, .020)
    ridge(s, .16, .68, .028, .024, .034, 5)
    tentacles(s, .70, [(.03, .085, .045, 1.0, -.008), (.07, .17, .13, .93, .004)], .015)
    siphon(s, .70, .84, 0, .024)
    siphon(s, .68, .80, .10, .016)


def battlecruiser(s):
    # A leviathan: horns, three lobes a side, stingers along the leading edge, eight tentacles.
    mantle(s, .78, .078, .040, .024, stripe=.006)
    horns(s, .11, .045, .10, .018)
    w = ((.19, .06, 0), (.16, .33, 0), (.58, .285, .004))
    wing(s, 'wing', *w, .092, .022, n=26)
    nodes(s, *w, 5, .008)
    wing(s, 'wing lobe', (.38, .05, -.003), (.43, .24, -.003), (.71, .19, 0), .058, .018, LOBE, n=20)
    wing(s, 'tail lobe', (.56, .04, -.006), (.61, .16, -.006), (.83, .11, -.002), .042, .015, WING, n=16)
    eyes(s, .03, .042, .016, .014)
    eyes(s, .066, .062, .016, .010)
    ridge(s, .12, .72, .028, .026, .036, 8)
    tentacles(s, .72, [(.02, .06, .03, 1.0, -.010), (.04, .11, .07, .97, .0), (.055, .15, .11, .94, .006),
                       (.07, .20, .16, .90, .008)], .012)
    siphon(s, .72, .85, 0, .020)
    siphon(s, .70, .815, .062, .014)


def carrier(s):
    # A jellyfish: a great bell, brood pores round its crown, sacs under its rim, a tentacle mass.
    loft(s, 'bell', 0, .44, [(0, .09), (.03, .145), (.11, .22), (.23, .25), (.36, .225), (.44, .14)],
         [(0, .012), (.10, .034), (.24, .046), (.40, .032), (.46, .016)], [(0, -.004), (.24, -.008), (.46, -.004)],
         MANTLE, 'lens', stripe=.006)
    for a in (40, 90, 140):
        ca, sa = cos(a*pi/180), sin(a*pi/180)
        sweep(s, 'bell rib', [(.24, 0, .046), (.24-.11*ca, .13*sa, .036), (.24-.20*ca, .235*sa, .016)],
              [(.006, .004), (.005, .004), (.004, .003)], 'accent', 6, mirror=True)
    # Brood pores: the launch bays, a ring of dark mouths with lit rims round the crown.
    for a in (25, 62, 100, 138):
        ca, sa = cos(a*pi/180), sin(a*pi/180)
        c = (.24-.10*ca, .125*sa, .034)
        blob(s, 'brood pore', c, (.022, .022, .012), 'dark', sides=8, mirror=True)
        ring(s, 'pore rim', (c[0], c[1], c[2]+.004), .024, .024, .007, .008, 'glass', n=10, mirror=True)
    eyes(s, .02, .07, .02, .012)
    eyes(s, .05, .12, .02, .009)
    for x, y, r in ((.435, .08, .034), (.40, .16, .028)):
        blob(s, 'brood sac', (x, y, -.006), (r, r*.9, r*.6), SAC, mirror=y > 0)
        blob(s, 'sac spot', (x, y, r*.5), (r*.4, r*.4, r*.3), 'accent', sides=6, mirror=y > 0)
    # The stalk under the bell carries the siphons; the tentacles trail either side of it.
    tendril(s, 'stalk', (.38, 0, -.002), (.65, 0, -.004), (.88, 0, -.004), .022, .018,
            {'top': 'hull', 'side': 'light', 'belly': 'light', 'end': 'light'}, sides=8, n=12)
    for i in range(5):
        blob(s, 'stalk ring', (.55 + i*.065, 0, -.004), (.006, .027 - i*.002, .024 - i*.0015), 'accent', sides=8)
    tentacles(s, .40, [(.04, .10, .05, 1.0, -.006), (.10, .19, .12, .96, 0), (.15, .25, .20, .88, .004)], .0085)
    exhaust(s, .90, 0, -.004, .016, .014, case='light')
    siphon(s, .74, .84, .03, .012)


def dreadnought(s):
    # The great leviathan: four lobes a side, a long ribbed back, stingers, ten tentacles.
    mantle(s, .80, .075, .040, .024, stripe=.005)
    horns(s, .10, .045, .09, .016)
    w = ((.18, .06, 0), (.15, .325, 0), (.53, .29, .004))
    wing(s, 'wing', *w, .115, .020, n=34)
    nodes(s, *w, 6, .007)
    wing(s, 'wing lobe', (.34, .05, -.003), (.39, .26, -.003), (.65, .215, 0), .066, .017, LOBE, n=26)
    wing(s, 'third lobe', (.49, .045, -.005), (.54, .19, -.005), (.76, .145, -.002), .044, .015, WING, n=20)
    wing(s, 'tail lobe', (.62, .035, -.007), (.66, .12, -.007), (.85, .085, -.003), .032, .013, LOBE, n=16)
    eyes(s, .026, .040, .016, .012)
    eyes(s, .055, .058, .016, .009)
    eyes(s, .09, .070, .016, .007)
    ridge(s, .10, .74, .028, .026, .036, 11)
    tentacles(s, .74, [(.018, .05, .025, 1.0, -.010), (.035, .095, .06, .975, .0), (.05, .14, .10, .95, .006),
                       (.065, .185, .15, .91, .008), (.03, .07, .20, .86, .010)], .011)
    siphon(s, .74, .885, 0, .020)
    siphon(s, .72, .83, .058, .013)

ALL = dict(fighter=fighter, shuttle=shuttle, transport=transport, freighter=freighter, frigate=frigate,
           destroyer=destroyer, cruiser=cruiser, battlecruiser=battlecruiser, carrier=carrier,
           dreadnought=dreadnought)


def build(s):
    ALL[s.cls](s)
