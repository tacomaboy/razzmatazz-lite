"""Thyren living hulls: the ship is the body. A long ribbed mantle (round sections) drawn out to a
needle rostrum, a lime nerve line glowing from tip to tail, alternating purple shell ribs across
the back, recurved tendril fins swept hard back like a squid's, sunk green eyes and a muscular
siphon drive at the tail. Bigger bodies grow a ribbed carapace hump and extra tendril pairs."""
from sleek import canopy, loft, nacelle, pod, wing


def ribbed(n, spine='accent', a='hull', b='light', belly='dark'):
    """Shell ribs: deck and strake bands alternate colour n times along the length."""
    def paint(tag, x):
        t = (tag or '').removesuffix('_p')
        if t == 'spine':
            return spine
        if t == 'belly':
            return belly
        if t in ('deck', 'strake'):
            return b if int(x*n) % 2 else a
        return a
    return paint


TENDRIL = {'edge': 'accent', 'top': 'hull', 'trail': 'light', 'under': 'dark', '*': 'hull'}
TENDRIL2 = {'edge': 'accent', 'top': 'light', 'trail': 'hull', 'under': 'dark', '*': 'light'}
SIPHON = {'side': 'light', 'belly': 'dark'}

# Per class: mantle half-beam, crown, depth, rib count; tendrils [(root x, span, sweep, chord)];
# carapace (x0, half-beam, top) or None; siphon radius, side siphons y (or 0).
SPEC = {
    'fighter':       (.070, .054, .042, 6,  [(.38, .150, 3.0, .40)], None, .040, 0),
    'shuttle':       (.092, .062, .046, 6,  [(.44, .135, 2.8, .38)], None, .036, 0),
    'transport':     (.074, .048, .042, 8,  [(.44, .092, 3.0, .34)], (.26, .048, .072), .040, 0),
    'freighter':     (.066, .042, .038, 10, [(.34, .072, 3.2, .26), (.58, .060, 2.8, .26)], (.20, .046, .068), .030, 0),
    'frigate':       (.068, .038, .034, 10, [(.36, .110, 3.0, .22)], (.22, .042, .064), .026, .045),
    'destroyer':     (.068, .036, .032, 12, [(.30, .100, 3.0, .17), (.54, .080, 2.6, .17)], (.20, .044, .062), .026, .046),
    'cruiser':       (.062, .034, .030, 14, [(.30, .085, 3.0, .15), (.56, .070, 2.6, .15)], (.18, .040, .058), .022, .050),
    'battlecruiser': (.060, .032, .028, 16, [(.30, .088, 3.0, .15), (.54, .074, 2.6, .15)], (.16, .040, .056), .020, .050),
    'carrier':       (.056, .030, .028, 18, [(.30, .070, 3.0, .15)], (.18, .034, .052), .020, .036),
    'dreadnought':   (.062, .032, .028, 20, [(.30, .086, 3.0, .14), (.46, .078, 3.0, .14), (.62, .062, 3.0, .14)], (.14, .044, .056), .020, .054),
}


def mantle(s, beam, crown, depth, ribs, stripe):
    loft(s, 'muscular mantle', 0, .95,
         [(0, .002), (.10, beam*.20), (.32, beam*.66), (.62, beam), (.95, beam*.72)],
         [(0, .002), (.16, crown*.50), (.42, crown*.95), (.62, crown), (.95, crown*.70)],
         [(0, -.002), (.18, -depth*.6), (.62, -depth), (.95, -depth*.80)],
         ribbed(ribs), 'round', stripe)


def tendril(s, name, x, root_y, span, sweep, chord, z, thick, paint):
    """A recurved limb: swept hard back, curling up and slightly inward at the trailing tip."""
    te = min(.95, x+chord)
    mle = x + span*.62*sweep*.55
    tle = x + span*sweep*.55
    tip = min(.97, tle+chord*.22)
    wing(s, name, [(x, te, root_y, z),
                   (mle, min(.96, mle+chord*.55), root_y+span*.62, z+thick*.4),
                   (tle, tip, root_y+span, z+thick*1.4)],
         [thick, thick*.8, thick*.55], paint)


def build(s):
    v = 1/s.length
    beam, crown, depth, ribs, limbs, cara, dr, side = SPEC[s.cls]
    big = s.i >= 4
    mantle(s, beam, crown, depth, ribs, max(1.1*v, .006 if big else 0))
    top = crown
    if cara:
        cx0, cb, ct = cara
        r = cx0 + (.92-cx0)*.34
        loft(s, 'ribbed carapace', cx0, .92,
             [(cx0, .002), (r, cb*.85), (cx0+(.92-cx0)*.7, cb), (.92, cb*.8)],
             [(cx0, crown*.7), (r, ct*.95), (.92, ct*.9)], crown*.3,
             ribbed(ribs, 'accent', 'light', 'hull'), 'round', max(.9*v, .004))
        top = ct
    # Sunk eyes either side of the nerve line, glowing green.
    ex = .22 if not cara else max(.12, cara[0]-.04)
    ew = max(beam*.16, 1.0*v)
    canopy(s, ex, ex+(.14 if s.i < 4 else .08), crown*.50, ew,
           max(.012, 1.0*v), y=beam*.30, mirror=True)
    t = max(1.3*v, .010 if big else .034)
    for k, (x, span, sweep, chord) in enumerate(limbs):
        tendril(s, 'tendril fin', x, beam*.7, span, sweep, chord, -depth*.2 + k*.004, t,
                TENDRIL if k % 2 == 0 else TENDRIL2)
    # Siphon drive at the tail; big bodies add twin side siphons.
    nacelle(s, 'siphon', .60, 1, 0, .0, dr, SIPHON, mirror=False, nose=.45, stripe='accent')
    if side:
        nacelle(s, 'side siphon', .66, 1, side, -.004, dr*.7, SIPHON, nose=.45, stripe='accent')
    if s.cls == 'shuttle':
        pod(s, 'brood sac', .30, .84, 0, crown*.85, .032, .022, ribbed(4, 'accent', 'light', 'hull'),
            nose=.4)
    if s.cls in ('transport', 'freighter'):
        n = 2 if s.cls == 'transport' else 3
        for j in range(n):
            x = .32 + j*.18
            pod(s, 'nutrient bladder', x, x+.17, beam*.95, -depth*.1, .020, .018,
                {'side': 'light', 'belly': 'dark'}, nose=.4, end=.6, mirror=True, stripe='accent')
    if s.cls in ('battlecruiser', 'dreadnought'):
        # Ossified stinger lances along the rostrum and stinging organs down the flanks.
        pod(s, 'stinger lance', .015, .42, 0, top*.95 if not cara else crown*.95, .012, .009, 'light',
            nose=.55, stripe='accent')
        for x in ((.40, .56) if s.cls == 'battlecruiser' else (.32, .44, .56)):
            pod(s, 'stinging organ', x, x+.08, beam*.82, crown*.65, .016, .012, 'light', nose=.45,
                mirror=True, stripe='accent')
            pod(s, 'stinger', x-.04, x+.02, beam*.82, crown*.65+.004, .0045, .0045, 'accent',
                nose=.05, point=.9, end=.9, sides=6, mirror=True)
    if s.cls == 'carrier':
        # Brood pouches: dark-floored galleries faired down each flank, lit by green rib arches.
        for sign in (-1, 1):
            loft(s, 'brood pouch', .30, .90, [(.30, .004), (.44, .028), (.84, .030), (.90, .024)],
                 [(.30, .0), (.44, .020), (.90, .018)], [(.30, -.004), (.44, -.016), (.90, -.014)],
                 {'spine': 'accent', 'deck': 'dark', 'strake': 'light', 'side': 'hull', 'belly': 'dark'},
                 'round', .003, y=sign*.076)
            for x in (.44, .58, .72):
                wing(s, 'pouch arch', [(x, x+.035, sign*.060, .010), (x+.02, x+.045, sign*.092, .026)],
                     .006, {'*': 'accent'}, mirror=False)
