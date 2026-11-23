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
    for x, r in ((.22, .085), (.38, .10), (.54, .085)):
        blob(s, 'fin', (x, .21, 0), (.10, r, .018), WING, mirror=True)
    eyes(s, .05, .06, .02, .028)
    blob(s, 'ridge', (.36, 0, .04), (.16, .035, .03), 'accent')
    tentacles(s, .62, [(.04, .09, .15, 1.0, 0)], .026)
    siphon(s, .62, .80, 0, .04)


def freighter(s):
    # A brooding ray: egg sacs carried under the trailing edge of each wing.
    mantle(s, .74, .11, .05, .03, stripe=.01)
    wing(s, 'wing', (.22, .07, 0), (.20, .33, 0), (.60, .28, .004), .12, .03, n=14)
    for x, y, r in ((.50, .10, .05), (.60, .19, .042), (.68, .10, .038)):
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
    loft(s, 'bell', 0, .50, [(0, .10), (.03, .17), (.12, .26), (.26, .30), (.40, .27), (.50, .17)],
         [(0, .02), (.10, .06), (.25, .085), (.42, .06), (.50, .03)], [(0, -.01), (.25, -.025), (.50, -.012)],
         MANTLE, 'round', stripe=.006)
    for a in (35, 70, 110, 145):
        ca, sa = cos(a*pi/180), sin(a*pi/180)
        sweep(s, 'bell rib', [(.26, 0, .083), (.26-.12*ca, .15*sa, .068), (.26-.22*ca, .27*sa, .03)],
              [(.006, .004), (.005, .004), (.004, .003)], 'accent', 6, mirror=True)
    # Brood pores: the launch bays, a ring of dark mouths with lit rims round the crown.
    for a in (25, 62, 100, 138):
        ca, sa = cos(a*pi/180), sin(a*pi/180)
        c = (.26-.105*ca, .135*sa, .064)
        blob(s, 'brood pore', c, (.022, .022, .012), 'dark', sides=8, mirror=True)
        ring(s, 'pore rim', (c[0], c[1], c[2]+.004), .024, .024, .007, .008, 'glass', n=10, mirror=True)
    eyes(s, .02, .07, .02, .012)
    eyes(s, .05, .12, .02, .009)
    for x, y, r in ((.50, .075, .040), (.47, .165, .036), (.53, 0, .034)):
        blob(s, 'brood sac', (x, y, -.012), (r, r*.9, r*.7), SAC, mirror=y > 0)
        blob(s, 'sac spot', (x, y, r*.5), (r*.4, r*.4, r*.3), 'accent', sides=6, mirror=y > 0)
    # The stalk under the bell carries the siphons; the tentacles trail either side of it.
    tendril(s, 'stalk', (.40, 0, -.004), (.65, 0, -.006), (.88, 0, -.004), .034, .020,
            {'top': 'hull', 'side': 'light', 'belly': 'light', 'end': 'light'}, sides=8, n=12)
    for i in range(5):
        blob(s, 'stalk ring', (.56 + i*.065, 0, -.004), (.006, .034 - i*.003, .028 - i*.002), 'accent', sides=8)
    tentacles(s, .46, [(.04, .10, .05, 1.0, -.010), (.10, .20, .13, .96, 0), (.16, .27, .21, .88, .006)], .013)
    exhaust(s, .90, 0, -.004, .016, .014, case='light')
    siphon(s, .74, .84, .03, .012)


def dreadnought(s):
    # The great leviathan: four lobes a side, a long ribbed back, stingers, ten tentacles.
    mantle(s, .80, .075, .040, .024, stripe=.005)
    horns(s, .10, .045, .09, .016)
    w = ((.18, .06, 0), (.15, .325, 0), (.53, .29, .004))
    wing(s, 'wing', *w, .09, .020, n=34)
    nodes(s, *w, 6, .007)
    wing(s, 'wing lobe', (.34, .05, -.003), (.39, .26, -.003), (.65, .215, 0), .058, .017, LOBE, n=26)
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
