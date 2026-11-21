"""Morvak breaker-yard cutters: found keels lofted to a cutter stem and patched with mismatched
plates (rust and teal panels that differ port to starboard), a rust spine stripe from nose to
stern, salvaged boilers slung as faired drive pods with painted collars, and scrap-shear wings
swept back with teal teeth along their leading edges."""
from sleek import bands, canopy, disc, loft, nacelle, pod, wing

BASE = {'spine': 'light', 'deck': 'hull', 'strake': 'accent', 'side': 'hull', 'belly': 'dark', '*': 'hull'}
# Replaced plates: each patch covers a span of the hull on one side only.
PATCHES = ((.34, .46, {'deck_s': 'accent'}), (.52, .68, {'deck_p': 'light', 'strake_p': 'hull'}),
           (.74, .86, {'deck_s': 'light'}), (.18, .27, {'strake_s': 'light', 'deck_p': 'accent'}))
DECK = {'spine': 'accent', 'deck': 'light', 'strake': 'hull', 'side': 'light', 'belly': 'dark', '*': 'light'}
SHEAR = {'edge': 'accent', 'top': 'light', 'trail': 'hull', 'under': 'dark', '*': 'light'}


def keel(s, beam, crown, depth, stripe):
    loft(s, 'salvage keel', 0, .95,
         [(0, .002), (.10, beam*.24), (.30, beam*.66), (.60, beam), (.95, beam*.84)],
         [(0, .002), (.16, crown*.55), (.40, crown*.95), (.60, crown), (.95, crown*.80)],
         [(0, -.002), (.16, -depth*.6), (.60, -depth), (.95, -depth*.85)],
         bands(BASE, *PATCHES), 'blade', stripe)


def boilers(s, x0, y, z, r, collars=('accent', 'light')):
    """Salvaged pressure vessels as drive pods: orange shells with two painted collar bands."""
    d = 1-x0
    paint = bands({'side': 'hull', 'belly': 'dark'},
                  (x0+.30*d, x0+.30*d+max(.03, 1.6/s.length), {'*': collars[0]}),
                  (x0+.62*d, x0+.62*d+max(.03, 1.6/s.length), {'*': collars[1]}))
    nacelle(s, 'boiler', x0, 1, y, z, r, paint, nose=.40, stripe='light', glow=.74, mirror=False)


def shears(s, rle, root_y, span, sweep, z, t, chord=.34):
    """Scrap-shear wing: swept back, its tip cut on a diagonal, a teal toothed edge."""
    tle = rle + span*sweep
    wing(s, 'scrap shear', [(rle, min(.94, rle+chord), root_y, z), (tle, tle+chord*.30, root_y+span, z)],
         t, SHEAR)
    # A second short tooth plate rides the leading edge's root.
    wing(s, 'shear tooth', [(rle+.02, rle+.10, root_y, z+t*.5), (rle+.02+span*.55*sweep, rle+.06+span*.55*sweep,
                                                                 root_y+span*.55, z+t*.5)], t*.8,
         {'*': 'accent', 'under': 'dark'})


def reel(s, x, y, z, r):
    disc(s, 'cable reel flange', x, y, r, r*.9, z-.004, z+1.2/s.length, 'light', 10)
    disc(s, 'rolled cable', x, y, r*.72, r*.65, z, z+2.0/s.length, 'dark', 10)
    disc(s, 'reel hub', x, y, r*.36, r*.32, z, z+2.8/s.length, 'accent', 8)


# keel half-beam, crown, depth; boiler (x0, y, r); shear (root le, root y, span, sweep); deck
# (x0, half-beam, top) or None.
SPEC = {
    'fighter':       (.068, .052, .042, (.44, .140, .040), (.38, .05, .16, 1.2), None),
    'shuttle':       (.090, .060, .044, (.40, .130, .040), (.46, .07, .14, 1.1), None),
    'transport':     (.070, .046, .040, (.30, .110, .040), (.56, .09, .08, 1.2), (.26, .046, .074)),
    'freighter':     (.062, .040, .036, (.32, .100, .032), (.60, .10, .065, 1.3), (.20, .044, .062)),
    'frigate':       (.066, .036, .034, (.40, .070, .026), (.48, .07, .110, 1.2), (.24, .044, .062)),
    'destroyer':     (.066, .034, .032, (.38, .072, .026), (.46, .07, .110, 1.25), (.22, .046, .060)),
    'cruiser':       (.062, .032, .030, (.38, .068, .022), (.46, .07, .085, 1.3), (.20, .042, .056)),
    'battlecruiser': (.060, .030, .028, (.36, .066, .021), (.44, .07, .085, 1.3), (.18, .042, .054)),
    'carrier':       (.056, .030, .028, (.40, .060, .020), (.60, .08, .065, 1.2), (.20, .036, .052)),
    'dreadnought':   (.062, .030, .028, (.34, .070, .021), (.42, .07, .085, 1.35), (.16, .044, .054)),
}


def build(s):
    v = 1/s.length
    beam, crown, depth, (bx0, by, br), (sle, sy, span, sweep), deck = SPEC[s.cls]
    big = s.i >= 4
    keel(s, beam, crown, depth, max(1.2*v, .006 if big else 0))
    top = crown
    if deck:
        dx0, db, dt = deck
        r = dx0 + (.92-dx0)*.32
        loft(s, 'welded deck', dx0, .92, [(dx0, .002), (r, db*.85), (.92, db*.9)],
             [(dx0, crown*.7), (r, dt*.95), (.92, dt)], crown*.5,
             bands(DECK, (r+.06, r+.16, {'deck_p': 'hull'}), (.70, .80, {'deck_s': 'accent'})),
             'blade', max(1.0*v, .004))
        top = dt
        canopy(s, r-.04, r+.08, dt*.9, db*.5, max(.012, 1.3*v))
    else:
        canopy(s, .18, .46, crown*.6, beam*.55, max(.030, 1.3*v))
    shears(s, sle, sy, span, sweep, -depth*.2, max(1.3*v, .009 if big else .035))
    # Mismatched salvage: a long fat boiler to port, a shorter, slimmer one to starboard.
    boilers(s, bx0-.04, -by, -depth*.15, br*1.12, ('light', 'accent'))
    boilers(s, bx0+.06, by*1.04, -depth*.15, br*.88)
    if not big:
        nacelle(s, 'tug drive', .60, 1, 0, .002, beam*.6, {'side': 'hull', 'belly': 'dark'},
                mirror=False, nose=.5)
    else:
        nacelle(s, 'keel drive', .62, 1, 0, .002, beam*.42, {'side': 'light', 'belly': 'dark'},
                mirror=False, nose=.5, stripe='accent')
        reel(s, .80, 0, top, (deck[1] if deck else beam)*.55)
    if s.cls == 'shuttle':
        pod(s, 'tug boiler', .36, .86, 0, crown*.85, beam*.55, crown*.45,
            bands({'side': 'hull', 'belly': 'dark'}, (.55, .60, {'*': 'accent'}), (.70, .75, {'*': 'light'})),
            nose=.4, end=.6, stripe='light')
    if s.cls in ('transport', 'freighter'):
        n = 2 if s.cls == 'transport' else 3
        a, b = (.34, .84) if n == 2 else (.30, .88)
        pitch = (b-a)/n
        for k in range(n):
            x = a + k*pitch
            pod(s, 'ore bin', x, x+pitch*.9, 0, top*.95, beam*.62, top*.40,
                {'side': ('accent', 'light', 'hull')[k % 3], 'belly': 'dark'}, nose=.45, end=.6,
                stripe='hull' if k % 3 else 'light')
    if s.cls in ('battlecruiser', 'dreadnought'):
        pod(s, 'salvaged ram', .01, .40, 0, crown*.9, .015, .012, {'side': 'light', 'belly': 'dark'},
            nose=.6, stripe='accent')
        for x in ((.40, .54) if s.cls == 'battlecruiser' else (.32, .44, .56)):
            pod(s, 'casemate', x, x+.07, beam*.8, crown*.6, .015, .011, 'dark', nose=.45, mirror=True,
                stripe='accent')
    if s.cls == 'carrier':
        for sign in (-1, 1):
            loft(s, 'flight deck', .30, .90, [(.30, .004), (.40, .028), (.90, .028)],
                 [(.30, .0), (.40, .020), (.90, .020)], -.014,
                 bands({'deck': 'dark', 'spine': 'accent', 'strake': 'light', '*': 'hull'},
                       (.50, .62, {'strake': 'accent'})), 'plate', .003,
                 y=[(.30, sign*.050), (.90, sign*.090)])
