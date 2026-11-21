"""Ossar dock machinery, streamlined: a plated cyan keel lofted to a chisel prow with a hazard-
yellow stripe down its spine, faired tool sponsons starting at the shoulders so the plan reads as
an arrowhead, a yellow wheelhouse fairing, raked gantry arches and slung hoppers."""
from sleek import canopy, chevron, exhaust, loft, nacelle, pod, wing

HULL = {'spine': 'accent', 'deck': 'hull', 'strake': 'light', 'side': 'hull', 'belly': 'dark', '*': 'hull'}
DECK = {'spine': 'dark', 'deck': 'light', 'strake': 'hull', 'side': 'light', 'belly': 'dark', '*': 'light'}
SPONSON = {'spine': 'accent', 'deck': 'light', 'strake': 'hull', 'side': 'light', 'belly': 'dark', '*': 'light'}
PYLON = {'edge': 'accent', 'top': 'hull', 'trail': 'dark', 'under': 'dark', '*': 'hull'}
GIRDER = {'*': 'accent', 'under': 'dark'}

# Per class: keel half-beam, crown, depth; sponson (y, radius, x0) ; deck (x0, half-beam, top) or
# None; wheelhouse x0; gantry stations; hoppers (count, x0, x1).
SPEC = {
    'fighter':       (.070, .050, .040, (.150, .034, .42), None, .22, (), None),
    'shuttle':       (.085, .052, .040, (.155, .036, .40), None, .14, (), None),
    'transport':     (.070, .046, .040, (.130, .034, .36), None, .14, (), (1, .30, .86)),
    'freighter':     (.062, .040, .036, (.120, .030, .30), None, .12, (.56,), (3, .26, .90)),
    'frigate':       (.064, .036, .034, (.125, .028, .34), (.24, .040, .060), .44, (.66,), None),
    'destroyer':     (.064, .034, .032, (.125, .028, .30), (.22, .042, .058), .44, (.64,), None),
    'cruiser':       (.060, .032, .030, (.110, .024, .28), (.20, .040, .054), .40, (.52, .70), None),
    'battlecruiser': (.058, .030, .028, (.108, .024, .26), (.18, .040, .052), .46, (.62,), None),
    'carrier':       (.056, .030, .028, (.112, .030, .24), (.20, .034, .050), .50, (), None),
    'dreadnought':   (.060, .030, .028, (.110, .024, .22), (.16, .042, .052), .44, (.56, .74), None),
}


def keel(s, beam, crown, depth, stripe):
    loft(s, 'plated keel', 0, .95,
         [(0, .002), (.10, beam*.24), (.30, beam*.66), (.58, beam), (.95, beam*.86)],
         [(0, .003), (.16, crown*.55), (.40, crown*.94), (.60, crown), (.95, crown*.84)],
         [(0, -.002), (.16, -depth*.6), (.58, -depth), (.95, -depth*.9)],
         HULL, 'plate', stripe)


def gantry(s, x, y, z0, z1, t):
    """A raked yellow arch: two struts lean aft from the sponsons to a crossbeam swept into a
    chevron, so nothing crosses the deck square."""
    rake = (z1-z0)*.9
    wing(s, 'gantry strut', [(x, x+.05, y, z0), (x+rake, x+rake+.035, y*.55, z1)], t, GIRDER)
    wing(s, 'gantry beam', [(x+rake-.05, x+rake-.015, 0, z1+.003), (x+rake, x+rake+.035, y*.58, z1)],
         t*.9, GIRDER)


def sponsons(s, x0, y1, r, z, y0, stripe):
    """Tool sponsons toed in: each grows out of the keel's shoulder and runs aft and outboard
    along a diverging line, so the plan reads as an arrowhead. Each ends in a drive."""
    v = 1/s.length
    x1 = 1 - max(1.6*v, .012)
    a = x0 + (x1-x0)*.3
    for sign in (-1, 1):
        loft(s, 'tool sponson', x0, x1, [(x0, .002), (a, r*.85), (x1, r)],
             [(x0, z+.002), (a, z+r*.85), (x1, z+r*.8)], [(x0, z-.002), (a, z-r*.8), (x1, z-r*.75)],
             SPONSON, 'plate', stripe, y=[(x0, sign*y0), (x1, sign*y1)])
    exhaust(s, 1, y1, z, r*.62, r*.55, mirror=True)


def build(s):
    v = 1/s.length
    beam, crown, depth, (sy, sr, sx0), deck, cab, gantries, hoppers = SPEC[s.cls]
    big = s.i >= 4

    def line(x):
        """Sponson centreline: from the keel's shoulder out to its stern station."""
        u = min(1, max(0, (x-sx0)/(1-sx0)))
        return beam*.55 + (sy-beam*.55)*u

    keel(s, beam, crown, depth, max(1.2*v, .006 if big else 0))
    # Tool sponsons ride outboard on swept pylons, each with its own drive.
    sponsons(s, sx0, sy, sr, -depth*.2, beam*.55, max(.9*v, .004 if big else 0))
    t = max(1.4*v, .010 if big else .035)
    wing(s, 'sponson pylon', [(.62, .93, beam*.6, -depth*.2), (.70, .92, sy*.9, -depth*.2)],
         t, PYLON)
    top = crown
    if deck:
        dx0, db, dt = deck
        r = dx0 + (.93-dx0)*.32
        loft(s, 'upper deck', dx0, .93, [(dx0, .002), (r, db*.85), (.93, db*.9)],
             [(dx0, crown*.7), (r, dt*.95), (.93, dt)], crown*.5, DECK, 'plate', max(1.0*v, .004))
        top = dt
        for k in range(3):
            x = r + .01 + k*max(.035, 2.4*v)
            chevron(s, 'hazard chevron', x, 0, db*.7, db*.55, max(.012, 1.4*v), dt*.9, dt+1.1*v,
                    'accent')
    # Yellow wheelhouse fairing with a wraparound windscreen at its prow.
    cl = .30 if s.i < 4 else .22
    cw = beam*.55 if s.i < 4 else (deck[1]*.62)
    pod(s, 'wheelhouse', cab, cab+cl, 0, top*.9, cw, max(top*.45, 1.0*v), {'side': 'accent', 'belly': 'dark'},
        nose=.45, end=.6, stripe='hull')
    canopy(s, cab+cl*.12, cab+cl*.48, top*.9+max(top*.2, .3*v), cw*.75, max(top*.3, .9*v))
    for x in gantries:
        span = line(x)
        gantry(s, x, span, -depth*.1, top+.03 + (.02 if not big else 0), max(1.4*v, .008))
    if hoppers:
        n, a, b = hoppers
        pitch = (b-a)/n
        for k in range(n):
            x = a + k*pitch
            pod(s, 'slung hopper', x, x+pitch*.92, 0, crown*.75, beam*.72, crown*.55,
                {'side': 'light' if k % 2 == 0 else 'hull', 'belly': 'dark'}, nose=.4, end=.6,
                stripe='accent')
    if not big:
        nacelle(s, 'main drive', .62, 1, 0, .0, beam*.55, {'side': 'hull', 'belly': 'dark'},
                mirror=False, nose=.5)
    if s.cls in ('battlecruiser', 'dreadnought'):
        pod(s, 'pile driver', .01, .42, 0, crown*.9, .016, .013, {'side': 'light', 'belly': 'dark'},
            nose=.55, stripe='accent')
        for x in ((.40, .54) if s.cls == 'battlecruiser' else (.34, .46, .60)):
            pod(s, 'casemate', x, x+.07, beam*.80, crown*.6, .015, .011, 'dark', nose=.45,
                mirror=True, stripe='accent')
    if s.cls == 'carrier':
        # The sponsons double as flight decks: dark runways with yellow thresholds, under
        # raked launch-rail arches.
        for sign in (-1, 1):
            loft(s, 'flight deck', .30, .90, [(.30, .004), (.40, .030), (.90, .030)],
                 [(.30, .0), (.40, .020), (.90, .020)], -.012,
                 {'deck': 'dark', 'spine': 'accent', 'strake': 'light', '*': 'light'}, 'plate', .003,
                 y=[(x, sign*line(x)) for x in (.30, .90)])
            for x in (.46, .60, .74):
                chevron(s, 'threshold', x, sign*(line(x)-.026), sign*.052, .025, .008, .017, .023, 'accent',
                        mirror=False)
        for x in (.42, .66):
            gantry(s, x, line(x), .010, .075, .007)
