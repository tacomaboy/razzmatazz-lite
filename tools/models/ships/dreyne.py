"""Dreyne packet yachts, streamlined: a cream round-section yacht hull drawn out to a clipper bow,
gilded boot-line strakes and a burgundy pinstripe from bow to transom, tiered burgundy saloon
decks banded with teal glass that step down toward the bow, and outrigger drive pods carried on
swept gold pylons, each pod with a burgundy enamel stripe. Elegant, long and low."""
from sleek import canopy, chevron, disc, loft, nacelle, pod, wing

HULL = {'spine': 'accent', 'deck': 'hull', 'strake': 'hull', 'side': 'light', 'belly': 'dark', '*': 'hull'}
SALOON = {'spine': 'light', 'deck': 'accent', 'strake': 'glass', 'side': 'accent', 'belly': 'dark', '*': 'accent'}
UPPER = {'spine': 'accent', 'deck': 'hull', 'strake': 'glass', 'side': 'light', 'belly': 'dark', '*': 'hull'}
PYLON = {'edge': 'light', 'top': 'hull', 'trail': 'accent', 'under': 'dark', '*': 'hull'}
POD = {'side': 'hull', 'belly': 'dark'}

# Per class: hull half-beam, crown, depth; pylon (root x, outrigger y, sweep tan, chord);
# saloon (x0, half-beam, top) or None; upper saloon (x0, x1, half-beam, top) or None; pod radius;
# centre drive radius (0 = none).
SPEC = {
    'fighter':       (.064, .052, .040, (.46, .160, 1.2, .34), None, None, .030, .030),
    'shuttle':       (.088, .062, .044, (.50, .150, 1.2, .30), None, None, .028, .030),
    'transport':     (.070, .046, .040, (.52, .120, 1.3, .28), (.24, .046, .072), None, .028, .030),
    'freighter':     (.062, .040, .036, (.56, .100, 1.3, .24), (.18, .046, .064), (.50, .86, .026, .086), .022, .026),
    'frigate':       (.066, .038, .034, (.50, .120, 1.3, .26), (.22, .042, .062), (.52, .86, .022, .080), .020, .024),
    'destroyer':     (.066, .036, .032, (.48, .120, 1.35, .26), (.20, .044, .060), (.50, .86, .024, .078), .020, .024),
    'cruiser':       (.060, .034, .030, (.48, .110, 1.4, .24), (.18, .040, .056), (.46, .86, .024, .074), .018, .020),
    'battlecruiser': (.058, .032, .028, (.46, .110, 1.4, .24), (.16, .040, .054), (.44, .86, .024, .072), .017, .020),
    'carrier':       (.054, .030, .028, (.56, .112, 1.3, .22), (.20, .032, .050), (.52, .84, .018, .066), .016, .018),
    'dreadnought':   (.062, .032, .028, (.44, .110, 1.45, .24), (.14, .044, .054), (.40, .86, .026, .072), .017, .020),
}


def saloon(s, name, x0, x1, beam, z0, z1, paint, ramp=.36, stripe=0.0):
    """A raised saloon whose bow ramps down into the deck below."""
    r = x0 + (x1-x0)*ramp
    loft(s, name, x0, x1,
         [(x0, .002), (r, beam*.82), (x0+(x1-x0)*.7, beam), (x1, beam*.84)],
         [(x0, z0), (r, z1*.94+z0*.06), (x1, z1*.96)], z0-.004, paint, 'round', stripe)


def build(s):
    v = 1/s.length
    beam, crown, depth, (px, oy, sweep, chord), sal, upper, pr, cr = SPEC[s.cls]
    big = s.i >= 4
    loft(s, 'yacht hull', 0, .95,
         [(0, .002), (.10, beam*.20), (.34, beam*.68), (.62, beam), (.95, beam*.74)],
         [(0, .003), (.14, crown*.52), (.42, crown*.94), (.62, crown), (.95, crown*.82)],
         [(0, -.002), (.20, -depth*.6), (.62, -depth), (.95, -depth*.75)],
         HULL, 'round', max(1.0*v, .005 if big else 0))
    top = crown
    if sal:
        sx0, sb, st = sal
        saloon(s, 'saloon deck', sx0, .92, sb, crown*.7, st, SALOON, stripe=max(.9*v, .004))
        top = st
        if upper:
            ux0, ux1, ub, ut = upper
            saloon(s, 'upper saloon', ux0, ux1, ub, st*.88, ut, UPPER, ramp=.42,
                   stripe=max(.8*v, .003))
            canopy(s, ux0+.02, ux0+.10, ut*.92, ub*.55, max(.010, 1.0*v))
            top = ut
        else:
            canopy(s, sx0+.10, sx0+.22, st*.88, sb*.5, max(.012, 1.2*v))
    else:
        canopy(s, .18, .46, crown*.60, beam*.5, max(.030, 1.4*v))
    # Outriggers: drive pods carried on swept gold pylons.
    t = max(1.2*v, .009 if big else .030)
    pod_x0 = px + (oy-beam*.6)*sweep*.6
    wing(s, 'gilded pylon', [(px, min(.95, px+chord), beam*.6, -depth*.2),
                             (pod_x0+.04, min(.97, pod_x0+.04+chord*.55), oy, -depth*.15)], t, PYLON)
    nacelle(s, 'outrigger', pod_x0, 1, oy, -depth*.15, pr, POD, nose=.40, stripe='accent')
    if cr:
        nacelle(s, 'main drive', .62, 1, 0, .0, cr, POD, mirror=False, nose=.45, stripe='accent')
    if big:
        # Gilded crest on the aft deck.
        cx = min(.88, upper[1]-.02) if upper else .88
        disc(s, 'crest bezel', cx, 0, .022, .018, top-.004, top+1.0*v, 'light', 10)
        disc(s, 'crest', cx, 0, .015, .012, top-.002, top+1.8*v, 'accent', 10)
    if s.cls in ('battlecruiser', 'dreadnought'):
        pod(s, 'lance gallery', .015, .40, 0, crown*.95, .012, .009, 'light', nose=.55,
            stripe='accent')
        for x in ((.38, .52) if s.cls == 'battlecruiser' else (.30, .42, .54)):
            pod(s, 'gun sponson', x, x+.075, beam*.82, crown*.65, .016, .012, 'accent', nose=.45,
                mirror=True, stripe='light')
            for dy in (-.006, .006):
                pod(s, 'gun barrel', x-.045, x+.02, beam*.82+dy, crown*.65+.006, .004, .004, 'light',
                    nose=.05, point=.9, end=.9, sides=6, mirror=True)
    if s.cls == 'carrier':
        # Launch galleries down each flank: dark decks with gold guide chevrons.
        deck = {'spine': 'light', 'deck': 'dark', 'strake': 'light', 'side': 'accent', 'belly': 'dark'}
        for sign in (-1, 1):
            loft(s, 'launch gallery', .26, .86, [(.26, .004), (.40, .024), (.80, .026), (.86, .020)],
                 [(.26, .0), (.40, .018), (.86, .016)], [(.26, -.004), (.40, -.014), (.86, -.012)],
                 deck, 'round', .0025, y=sign*.064)
            for x in (.44, .58, .72):
                chevron(s, 'guide chevron', x, sign*.046, sign*.036, .022, .007, .015, .021, 'light',
                        mirror=False)
