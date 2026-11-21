"""Helios sun-cutters: gold blade hulls with an ivory spine stripe from nose to stern, layered
decks stepping down to a needle prow, and orange vanes swept back in a fan like a rising sun."""
from math import radians, tan

from sleek import canopy, chevron, disc, loft, nacelle, pod, wing

HULL = {'spine': 'light', 'deck': 'hull', 'strake': 'accent', 'side': 'hull', 'belly': 'dark', '*': 'hull'}
DECK = {'spine': 'accent', 'deck': 'hull', 'strake': 'hull', 'side': 'light', 'belly': 'dark', '*': 'hull'}
CROWN = {'spine': 'hull', 'deck': 'light', 'strake': 'accent', 'side': 'hull', 'belly': 'dark', '*': 'light'}
VANE = {'edge': 'accent', 'top': 'accent', 'trail': 'accent', 'under': 'dark', '*': 'accent'}
RAY = {'edge': 'light', 'top': 'hull', 'trail': 'hull', 'under': 'dark', '*': 'hull'}
DRIVE = {'side': 'hull', 'belly': 'dark'}


def keel(s, x1, beam, crown, depth, stripe, nose=.30, peak=.62, tail=.78, paint=HULL):
    """The main blade hull: a needle prow widening to `beam` (half-width) at `peak`."""
    loft(s, 'gilded keel', 0, x1,
         [(0, .002), (nose*.35, beam*.22), (nose, beam*.62), (peak, beam), (x1, beam*tail)],
         [(0, .002), (nose*.6, crown*.55), (nose+.12, crown*.92), (peak, crown), (x1, crown*.80)],
         [(0, -.002), (nose*.6, -depth*.6), (peak, -depth), (x1, -depth*.85)],
         paint, 'blade', stripe)


def deck(s, name, x0, x1, beam, z0, z1, stripe, paint=DECK, ramp=.32):
    """A raised deck: its prow ramps down into the deck below, so the decks step toward the nose."""
    r = x0 + (x1-x0)*ramp
    loft(s, name, x0, x1,
         [(x0, .002), (r, beam*.82), (x0+(x1-x0)*.7, beam), (x1, beam*.86)],
         [(x0, z0), (r, z1*.94+z0*.06), (x1, z1)], z0-.004, paint, 'blade', stripe)


def fan(s, x0, step, chord, ry, z, rays, thick, lift=0.0):
    """Sunburst: rays rooted further aft and swept harder the further back they sit, alternately
    orange and gold. rays: (span, sweep angle in degrees)."""
    for k, (span, angle) in enumerate(rays):
        le = x0 + step*k
        tle = le + span*tan(radians(angle))
        te = min(.95, le+chord)
        tip = min(.97-tle, chord*.34)
        zk = z + lift*k
        wing(s, f'sun ray {k}', [(le, te, ry, zk), (tle, tle+tip, ry+span, zk+lift*.6)],
             thick, VANE if k % 2 == 0 else RAY)


def sun_seal(s, x, z, r):
    disc(s, 'altar bezel', x, 0, r, r*.88, z-.006, z+1.0/s.length, 'light', 12)
    disc(s, 'sun seal', x, 0, r*.78, r*.68, z, z+1.9/s.length, 'accent', 12)
    disc(s, 'sun heart', x, 0, r*.40, r*.35, z, z+2.8/s.length, 'hull', 10)


def fighter(s):
    v = 1/s.length
    keel(s, .93, .066, .056, .045, 1.0*v, nose=.34, peak=.66)
    canopy(s, .20, .52, .035, .036, .040)
    fan(s, .40, .0, .50, .05, -.012, [(.158, 48)], .040)
    wing(s, 'tail ray', [(.66, .92, .02, .05), (.84, .96, .065, .13)], .035, RAY)
    nacelle(s, 'drive', .64, 1, 0, .005, .044, mirror=False, nose=.5, paint=DRIVE)


def shuttle(s):
    v = 1/s.length
    loft(s, 'cabin hull', 0, .95,
         [(0, .003), (.12, .036), (.36, .085), (.66, .105), (.95, .090)],
         [(0, .004), (.12, .042), (.40, .078), (.95, .066)],
         [(0, -.002), (.25, -.038), (.6, -.046), (.95, -.042)],
         HULL, 'wedge', 1.2*v)
    canopy(s, .13, .40, .052, .046, .036)
    fan(s, .46, .0, .44, .08, -.018, [(.14, 50)], .040)
    wing(s, 'tail ray', [(.68, .93, .035, .06), (.86, .97, .055, .13)], .040, RAY)
    nacelle(s, 'drive', .60, 1, .050, .0, .036, nose=.5, paint=DRIVE)


def transport(s):
    v = 1/s.length
    keel(s, .95, .070, .044, .040, 1.0*v, nose=.32, peak=.60, tail=.85)
    deck(s, 'passenger deck', .22, .91, .046, .030, .072, 1.0*v)
    canopy(s, .24, .42, .056, .026, .028)
    pod(s, 'cargo pod', .28, .90, .098, -.006, .034, .030, {'side': 'light', 'belly': 'dark'},
        nose=.40, mirror=True, stripe='accent')
    fan(s, .56, .0, .36, .10, -.006, [(.074, 52)], .032)
    nacelle(s, 'drive', .62, 1, 0, .010, .046, mirror=False, nose=.5, paint=DRIVE)


def freighter(s):
    """Volume by length: a long keel with stacked cargo galleries, not a wide box."""
    v = 1/s.length
    keel(s, .95, .062, .036, .036, 1.2*v, nose=.30, peak=.58, tail=.88)
    deck(s, 'cargo deck', .18, .93, .046, .026, .060, 1.2*v)
    deck(s, 'bridge deck', .60, .90, .026, .054, .084, .7*v, CROWN, ramp=.45)
    canopy(s, .61, .72, .078, .016, .014)
    pod(s, 'cargo gallery', .24, .92, .078, -.004, .028, .026, DRIVE, nose=.34, end=.55,
        mirror=True, stripe='accent')
    pod(s, 'cargo gallery', .34, .88, .058, .032, .020, .017, {'side': 'hull', 'belly': 'hull'},
        nose=.34, end=.55, mirror=True, stripe='light')
    fan(s, .60, .0, .32, .095, -.008, [(.066, 52)], .022)
    nacelle(s, 'drive', .66, 1, .040, .006, .030, nose=.5, paint=DRIVE)


# Warships share one plan: keel, a deck stepping down to the prow, a crown deck with the bridge,
# a sunburst fan of swept vanes and faired drives. Columns: keel half-beam, keel crown, deck
# half-beam, deck top, deck start, crown (x0, x1, half-beam, top), rays (span, sweep), drive y, radius.
WAR = {
    'frigate':       (.070, .034, .044, .062, .22, (.50, .88, .024, .086), [(.115, 46), (.085, 56)], (-.044, .044), .024),
    'destroyer':     (.070, .032, .046, .060, .20, (.48, .88, .026, .082), [(.115, 46), (.090, 54)], (-.046, .046), .024),
    'cruiser':       (.064, .030, .042, .056, .19, (.46, .88, .024, .076), [(.096, 44), (.080, 52), (.060, 60)], (-.05, 0, .05), .020),
    'battlecruiser': (.062, .028, .042, .054, .17, (.44, .88, .024, .072), [(.096, 44), (.082, 50), (.064, 56)], (-.05, 0, .05), .019),
    'dreadnought':   (.064, .028, .044, .054, .16, (.40, .88, .026, .072), [(.096, 42), (.084, 48), (.070, 54), (.054, 60)], (-.054, 0, .054), .019),
}


def warship(s):
    v = 1/s.length
    kb, kc, db, dt, dx0, crown, rays, drives, dr = WAR[s.cls]
    keel(s, .95, kb, kc, kc, max(1.2*v, .006), nose=.30, peak=.62, tail=.82)
    deck(s, 'upper deck', dx0, .93, db, kc*.75, dt, max(1.2*v, .005))
    bx0, bx1, bb, bt = crown
    deck(s, 'crown deck', bx0, bx1, bb, dt*.85, bt, max(.9*v, .004), CROWN, ramp=.40)
    canopy(s, bx0+.03, bx0+.13, bt*.92, bb*.55, .011)
    step = .30/len(rays)
    fan(s, .46, step, .34, kb*.75, -kc*.3, rays, max(1.2*v, .009), lift=kc*.35)
    for y in drives:
        nacelle(s, 'drive', .58, 1, y, .002, dr, mirror=False, nose=.45, paint=DRIVE, stripe='light')
    sun_seal(s, (bx1+.93)/2+.005, dt, db*.55)
    if s.cls == 'destroyer':
        pod(s, 'forward lance', .07, .50, .040, .026, .010, .008, 'light', nose=.5, mirror=True,
            stripe='accent')
    if s.cls in ('battlecruiser', 'dreadnought'):
        pod(s, 'spinal sun lance', .012, .40, 0, kc*.95, .012, .009, 'light', nose=.55, stripe='accent')
        stations = (.42, .58) if s.cls == 'battlecruiser' else (.34, .46, .58)
        for x in stations:
            y = kb*.82
            pod(s, 'casemate', x, x+.075, y, kc*.70, .017, .012, 'dark', nose=.45, mirror=True,
                stripe='accent')
            for dy in (-.0065, .0065):
                pod(s, 'gun barrel', x-.045, x+.02, y+dy, kc*.70+.006, .0042, .0042, 'light',
                    nose=.05, point=.9, end=.9, sides=6, mirror=True)


def carrier(s):
    """A long blade with a flight deck faired down each flank: dark runways with ivory centre
    lines and orange threshold chevrons, the bays opening under swept prows."""
    v = 1/s.length
    keel(s, .95, .056, .030, .030, .007, nose=.28, peak=.58, tail=.86)
    deck(s, 'upper deck', .20, .93, .036, .022, .052, .005)
    deck(s, 'crown deck', .50, .86, .020, .046, .068, .004, CROWN, ramp=.40)
    canopy(s, .53, .62, .064, .011, .010)
    runway = {'spine': 'light', 'deck': 'dark', 'strake': 'accent', 'side': 'hull', 'belly': 'dark'}
    for sign in (-1, 1):
        loft(s, 'flight deck', .27, .92, [(.27, .004), (.40, .030), (.84, .032), (.92, .026)],
             [(.27, .0), (.40, .020), (.92, .020)], [(.27, -.004), (.40, -.018), (.92, -.016)],
             runway, 'plate', .0025, y=sign*.080)
        for x in (.46, .60, .74):
            chevron(s, 'threshold', x, sign*.052, sign*.056, .030, .008, .017, .023, 'accent', mirror=False)
    fan(s, .60, .10, .30, .10, -.010, [(.062, 48), (.050, 56)], .007, lift=.012)
    for y in (-.035, .035):
        nacelle(s, 'drive', .62, 1, y, .004, .019, mirror=False, nose=.45, paint=DRIVE, stripe='light')
    sun_seal(s, .80, .052, .022)


def build(s):
    {'fighter': fighter, 'shuttle': shuttle, 'transport': transport, 'freighter': freighter,
     'carrier': carrier}.get(s.cls, warship)(s)
