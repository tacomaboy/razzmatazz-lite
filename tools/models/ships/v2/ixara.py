"""Ixara hive bodies: unmistakably insects, a different one for every class.

Head, thorax and abdomen are separate ellipsoids with pinched waists between them; mandibles
lead at the bow, legs splay from the thorax, wing covers lie back along the abdomen. The fighter
is a wasp, the frigate a hornet, the cruiser a stag beetle."""
from kit import bezier, blob, exhaust, limb, plug, rod, sweep, vox

SHELL = {'top': 'hull', 'side': 'light', 'belly': 'dark', 'end': 'dark'}
PLATE = {'top': 'light', 'side': 'hull', 'belly': 'dark', 'end': 'dark'}
GOLD = {'top': 'accent', 'side': 'accent', 'belly': 'dark', 'end': 'accent'}
VEIN = {'top': 'glass', 'side': 'light', 'belly': 'light', 'end': 'light'}


def segment(s, name, x0, x1, ry, rz, paint=SHELL, z=0.0, power=2.0):
    blob(s, name, ((x0+x1)/2, 0, z), ((x1-x0)/2, ry, rz), paint, power=power)


def waist(s, x0, x1, r, z=0.0):
    rod(s, 'waist', (x0, 0, z), (x1, 0, z), r, 'dark')


def abdomen(s, x0, x1, ry, rz, rings, z=0.0, full=.38):
    """The abdomen: fullest near the waist and tapering to the sting, ringed in gold."""
    n = max(8, rings*4)
    path, radii = [], []
    for i in range(n+1):
        t = i/n
        k = (t/full)**.5 if t < full else (1 - ((t-full)/(1-full))**1.7)**.5
        k = max(k, .12)
        path.append((x0 + (x1-x0)*t, 0, z))
        radii.append((ry*k, rz*k))
    step = (x1-x0)/rings
    paint = lambda tag, x, k=0: ('accent' if ((x-x0)/step) % 1 > .62 else SHELL.get(tag, 'hull'))
    sweep(s, 'abdomen', path, radii, paint, 10)


def mandibles(s, x_root, x_tip, y_root, y_out, y_tip, r, z=0.0, n=7):
    """Curved jaws from the head, bowed outward and closing toward their tips."""
    sweep(s, 'mandible', bezier((x_root, y_root, z), ((x_root+x_tip)/2, y_out, z), (x_tip, y_tip, z), n),
          lambda t: max(vox(s, .55), r*(1 - .6*t)), GOLD, 6, mirror=True)


def legs(s, hips, r, reach, drop, lift=.02):
    """Splayed legs: (x at the hip, x at the foot) for each pair, from the thorax's flank."""
    for hx, fx, y0 in hips:
        knee = ((hx+fx)/2, y0 + reach*.55, lift)
        limb(s, 'leg', (hx, y0*.6, 0), knee, (fx, y0 + reach, -drop), r, {'*': 'light', 'end': 'accent'})


def wing(s, root, tip, w0, w1, z_thick, paint=VEIN, n=6):
    """A wing or wing cover lying back from the thorax (mirrored)."""
    mid = ((root[0]+tip[0])/2, (root[1]+tip[1])/2 + w0*.25, (root[2]+tip[2])/2)
    sweep(s, 'wing', bezier(root, mid, tip, n), lambda t: (max(vox(s, .7), (w0 + (w1-w0)*t) * (1 - .55*t**3)), z_thick),
          paint, 6, mirror=True)


def eyes(s, x, y, z, r):
    blob(s, 'eye', (x, y, z), r, 'glow', sides=8, mirror=True)


def fighter(s):
    # A wasp: head, thorax, a long ringed abdomen, swept wings.
    # (Two fangs with a clear gap between them: at this size they are the bow.)
    rod(s, 'mandible', (.12, .10, 0), (0, .085, 0), .03, GOLD, sides=4, mirror=True)
    segment(s, 'head', .07, .22, .09, .06)
    waist(s, .19, .29, .04)
    segment(s, 'thorax', .26, .50, .125, .07, PLATE, z=.005)
    waist(s, .46, .58, .045)
    abdomen(s, .54, .95, .105, .065, 3)
    wing(s, (.36, .09, .045), (.60, .38, .04), .05, .035, .025, n=5)
    exhaust(s, 1.0, 0, 0, .06, .055, sides=6, case='accent')


def frigate(s):
    # A hornet.
    mandibles(s, .06, 0, .03, .085, .022, .016)
    segment(s, 'head', .035, .185, .066, .045)
    eyes(s, .075, .05, .022, .02)

    waist(s, .17, .235, .022)
    segment(s, 'thorax', .21, .43, .082, .050, PLATE, z=.004)
    blob(s, 'thorax boss', (.32, 0, .042), (.06, .036, .020), 'accent')
    waist(s, .41, .485, .022)
    abdomen(s, .46, .975, .076, .050, 6)
    # (Short thick legs and one broad wing pair: long legs under two pairs of wings were a tangle
    # from behind.)
    legs(s, [(.25, .17, .07), (.32, .32, .08), (.39, .47, .07)], .015, .085, .04, lift=.012)
    wing(s, (.30, .06, .04), (.82, .30, .036), .052, .030, .010, n=9)
    exhaust(s, 1.0, 0, 0, .024, .024, sides=6)
    rod(s, 'sting', (.90, 0, -.03), (.985, 0, -.045), .012, 'accent', sides=4, r1=vox(s, .5))


def cruiser(s):
    # A stag beetle: antlers, a broad shield of a thorax, wing covers split down the back.
    for y_out, y_tip, x_tip, r in ((.15, .045, 0, .020),):
        mandibles(s, .13, x_tip, .04, y_out, y_tip, r, n=10)
    # A tine on the inside of each antler.
    sweep(s, 'antler tine', [(.065, .092, 0), (.075, .05, 0)], [.011, vox(s, .5)], GOLD, 6, mirror=True)
    segment(s, 'head', .10, .225, .064, .032, power=2.6)
    eyes(s, .135, .058, .020, .012)
    blob(s, 'horn', (.15, 0, .034), (.035, .014, .022), 'accent')
    waist(s, .205, .26, .030)
    segment(s, 'thorax', .235, .455, .125, .032, PLATE, z=.004, power=2.8)
    blob(s, 'thorax ridge', (.34, 0, .030), (.08, .04, .016), 'hull')
    waist(s, .435, .50, .034)
    # The abdomen under the wing covers, and the covers themselves either side of a dark seam.
    segment(s, 'abdomen', .475, .975, .10, .026, {'top': 'dark', 'side': 'dark', 'belly': 'dark'}, power=2.3)
    blob(s, 'wing cover', (.725, .060, .006), (.25, .052, .030),
         {'top': 'hull', 'side': 'light', 'belly': 'dark'}, power=2.3, mirror=True)
    for x in (.60, .72, .84):
        blob(s, 'cover band', (x, .060, .010), (.014, .048, .029), 'accent', mirror=True)
    legs(s, [(.28, .19, .12), (.36, .40, .13), (.42, .60, .12)], .012, .13, .05)
    exhaust(s, 1.0, .045, -.004, .024, .018, mirror=True, sides=6)
    rod(s, 'drive root', (.93, .045, -.004), (.985, .045, -.004), .026, 'dark', sides=6, mirror=True)


COVER = {'top': 'hull', 'side': 'light', 'belly': 'dark'}
SEAM = {'top': 'dark', 'side': 'dark', 'belly': 'dark'}


def covers(s, x0, x1, y, ry, rz, bands, z=.006, body=None):
    """Wing covers either side of a dark seam, banded in gold, over the abdomen they hide."""
    m, half = (x0+x1)/2, (x1-x0)/2
    segment(s, 'abdomen', x0-.01, x1, body or (y+ry)*.86, rz*.85, SEAM, power=2.3)
    blob(s, 'wing cover', (m, y, z), (half, ry, rz), COVER, power=2.3, mirror=True)
    for i in range(bands):
        x = x0 + (x1-x0)*(i+1.2)/(bands+1.4)
        k = (1 - ((x-m)/half)**2)**.45
        blob(s, 'cover band', (x, y, z+rz*.1), (max(vox(s, .8), half*.055), ry*.93*k, rz*.97*k), 'accent', mirror=True)


def drives(s, y, z, r, x0=.93):
    """Twin drives under the tail."""
    rod(s, 'drive root', (x0, y, z), (max(.985, 1-plug(s)), y, z), r*1.1, 'dark', sides=6, mirror=True)
    exhaust(s, 1.0, y, z, r, r*.75, mirror=True, sides=6)


def horn(s, x0, x1, z0, z1, r, fork=0.0):
    """A horn on the keel, rising as it runs forward; `fork` splits its tip in two tines."""
    m = (x0+x1)/2
    sweep(s, 'horn', [(x0, 0, z0), (m, 0, z1), (x1+fork, 0, z1*.92)], [r, r*.8, r*.5 if fork else vox(s, .6)], GOLD, 6)
    if fork:
        sweep(s, 'horn tine', [(x1+fork*1.2, 0, z1*.92), (x1, fork*.9, z1*.9)], [r*.5, vox(s, .6)], GOLD, 6, mirror=True)


def shuttle(s):
    # A ladybird: a small head, a thorax, a round abdomen under domed, spotted wing covers.
    rod(s, 'mandible', (.10, .075, 0), (0, .06, 0), .028, GOLD, sides=4, mirror=True)
    segment(s, 'head', .06, .20, .10, .055)
    waist(s, .18, .27, .028)
    segment(s, 'thorax', .25, .40, .13, .065, PLATE)
    waist(s, .38, .52, .036)
    segment(s, 'abdomen', .50, .96, .20, .04, SEAM)
    blob(s, 'wing cover', (.73, .16, .02), (.225, .125, .055), COVER, mirror=True)
    blob(s, 'spot', (.64, .19, .055), (.05, .045, .03), 'accent', mirror=True)
    blob(s, 'spot', (.82, .13, .05), (.04, .035, .03), 'accent', mirror=True)
    exhaust(s, 1.0, 0, 0, .06, .05, sides=6, case='accent')


def transport(s):
    # A scarab: a broad shield of a thorax, long wing covers split by a seam, short legs.
    rod(s, 'mandible', (.11, .085, 0), (0, .06, 0), .024, GOLD, sides=4, mirror=True)
    segment(s, 'head', .06, .19, .08, .05, power=2.4)
    waist(s, .17, .25, .032)
    segment(s, 'thorax', .22, .44, .15, .052, PLATE, power=2.6)
    waist(s, .42, .49, .045)
    segment(s, 'abdomen', .46, .97, .13, .04, SEAM)
    blob(s, 'wing cover', (.72, .098, .012), (.25, .066, .052), COVER, mirror=True)
    for x in (.62, .80):
        blob(s, 'cover band', (x, .098, .016), (.025, .06, .05), 'accent', mirror=True)
    legs(s, [(.28, .22, .14), (.40, .50, .13)], .026, .07, .03, lift=.0)
    exhaust(s, 1.0, 0, 0, .05, .045, sides=6, case='accent')


def freighter(s):
    # A honeypot ant: a small head, a thin two-part thorax, a swollen ringed abdomen.
    mandibles(s, .07, 0, .03, .09, .025, .018)
    segment(s, 'head', .04, .18, .07, .045)
    eyes(s, .08, .05, .025, .02)
    waist(s, .16, .22, .022)
    segment(s, 'thorax', .20, .34, .06, .04, PLATE)
    waist(s, .32, .37, .022)
    segment(s, 'thorax', .35, .46, .05, .035, PLATE)
    waist(s, .44, .51, .02)
    abdomen(s, .48, .975, .15, .08, 5, full=.45)
    legs(s, [(.24, .14, .05), (.30, .30, .055), (.40, .50, .05)], .014, .12, .05)
    exhaust(s, 1.0, 0, 0, .03, .03, sides=6)


def destroyer(s):
    # A mantis: raptorial forelegs folded ahead of a wedge of a head, a long neck, a slender abdomen.
    sweep(s, 'foreleg', [(.30, .04, 0), (.20, .13, .012), (.11, .155, .016), (.04, .10, .010), (.0, .045, 0)],
          [.016, .014, .020, .013, vox(s, .55)], GOLD, 6, mirror=True)
    blob(s, 'foreleg joint', (.11, .155, .016), .022, 'dark', sides=8, mirror=True)
    segment(s, 'head', .08, .17, .056, .030, power=2.4)
    eyes(s, .105, .05, .020, .019)
    rod(s, 'neck', (.16, 0, 0), (.36, 0, 0), .018, {'*': 'hull', 'top': 'light', 'belly': 'dark'})
    segment(s, 'thorax', .33, .50, .062, .040, PLATE, z=.004)
    blob(s, 'thorax boss', (.41, 0, .034), (.05, .028, .018), 'accent')
    waist(s, .48, .545, .020)
    abdomen(s, .52, .975, .066, .042, 7, full=.3)
    wing(s, (.42, .04, .036), (.90, .13, .030), .042, .022, .008, n=9)
    legs(s, [(.37, .30, .05), (.46, .62, .05)], .012, .16, .04)
    exhaust(s, 1.0, 0, 0, .022, .022, sides=6)


def battlecruiser(s):
    # A hercules beetle: a long forked horn over the head, hooked side horns, a shield, six thick legs.
    horn(s, .17, .0, .022, .044, .017, fork=.03)
    mandibles(s, .13, .035, .04, .125, .05, .016, n=10)
    segment(s, 'head', .10, .225, .062, .032, power=2.6)
    eyes(s, .135, .056, .020, .011)
    waist(s, .205, .26, .030)
    segment(s, 'thorax', .235, .455, .128, .029, PLATE, z=.004, power=2.8)
    blob(s, 'thorax ridge', (.34, 0, .028), (.08, .04, .015), 'hull')
    for x in (.29, .40):
        blob(s, 'thorax boss', (x, .075, .026), (.022, .022, .012), 'accent', sides=8, mirror=True)
    waist(s, .435, .50, .030)
    covers(s, .485, .985, .062, .054, .027, 4)
    legs(s, [(.28, .19, .12), (.36, .40, .13), (.42, .60, .12)], .012, .125, .05)
    drives(s, .045, -.004, .022)


def carrier(s):
    # The hive queen: a long swollen abdomen, a honeycomb of brood cells across its back.
    mandibles(s, .07, 0, .03, .085, .025, .013, n=10)
    segment(s, 'head', .04, .15, .055, .030)
    eyes(s, .07, .04, .018, .010)
    waist(s, .135, .18, .022)
    segment(s, 'thorax', .165, .33, .085, .030, PLATE, power=2.4)
    blob(s, 'thorax boss', (.25, 0, .026), (.05, .03, .014), 'accent')
    waist(s, .315, .37, .024)
    segment(s, 'abdomen', .35, .975, .135, .028, SHELL, power=2.4)
    for x in (.42, .92):
        blob(s, 'abdomen ring', (x, 0, 0), (.008, .10 if x < .5 else .075, .024 if x < .5 else .018), 'accent')
    # The comb: a gold field, the cells dark mouths in it (the launch bays).
    cx, half, ry, rz = .665, .215, .098, .026
    blob(s, 'comb', (cx, 0, .012), (half, ry, rz), 'accent', power=2.6)
    for i in range(7):
        x = .485 + i*.058
        for j in range(4 if i % 2 else 3):
            y = (j - (1.5 if i % 2 else 1))*.05
            k = 1 - abs((x-cx)/half)**2.6 - abs(y/ry)**2.6
            if k > .12:
                blob(s, 'brood cell', (x, y, .012 + rz*k**(1/2.6)), (.021, .019, .006), 'dark', sides=6)
    wing(s, (.24, .05, .026), (.50, .215, .024), .034, .020, .006, n=7)
    legs(s, [(.19, .13, .08), (.25, .26, .085), (.30, .40, .08)], .009, .10, .04)
    drives(s, .05, -.004, .020)


def dreadnought(s):
    # The great stag: tined antlers and a horn between them, a bossed shield, banded wing covers.
    mandibles(s, .14, 0, .045, .17, .05, .019, n=14)
    sweep(s, 'antler tine', [(.075, .105, 0), (.085, .06, 0)], [.011, vox(s, .5)], GOLD, 6, mirror=True)
    sweep(s, 'antler tine', [(.035, .085, 0), (.05, .045, 0)], [.009, vox(s, .5)], GOLD, 6, mirror=True)
    horn(s, .18, .03, .020, .040, .014)
    segment(s, 'head', .11, .23, .064, .030, power=2.6)
    eyes(s, .14, .058, .018, .009)
    waist(s, .21, .262, .030)
    segment(s, 'thorax', .238, .455, .126, .032, PLATE, z=.004, power=2.8)
    blob(s, 'thorax ridge', (.345, 0, .030), (.085, .036, .015), 'hull')
    for x, y in ((.29, .07), (.345, .09), (.40, .07)):
        blob(s, 'thorax boss', (x, y, .028), (.016, .016, .010), 'accent', sides=8, mirror=True)
    waist(s, .435, .50, .034)
    covers(s, .485, .985, .060, .052, .030, 6)
    legs(s, [(.28, .19, .12), (.36, .40, .13), (.42, .60, .12)], .010, .13, .05)
    drives(s, .03, -.004, .017)
    drives(s, .075, -.004, .014, x0=.90)

ALL = dict(fighter=fighter, shuttle=shuttle, transport=transport, freighter=freighter, frigate=frigate,
           destroyer=destroyer, cruiser=cruiser, battlecruiser=battlecruiser, carrier=carrier,
           dreadnought=dreadnought)


def build(s):
    ALL[s.cls](s)
