"""Ixara hive bodies: unmistakably insects, a different one for every class.

Head, thorax and abdomen are separate ellipsoids with pinched waists between them; mandibles
lead at the bow, legs splay from the thorax, wing covers lie back along the abdomen. The fighter
is a wasp, the frigate a hornet, the cruiser a stag beetle."""
from kit import bezier, blob, exhaust, limb, rod, sweep, vox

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
    abdomen(s, .54, .97, .105, .065, 3)
    wing(s, (.36, .09, .045), (.68, .37, .04), .05, .035, .025, n=5)
    exhaust(s, 1.0, 0, 0, .04, .04, sides=6)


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


def build(s):
    {'fighter': fighter, 'frigate': frigate, 'cruiser': cruiser}[s.cls](s)
