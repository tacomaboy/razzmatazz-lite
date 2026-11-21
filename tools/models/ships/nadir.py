"""Nadir pressure vessels, streamlined: a lilac-grey pressure keel with chamfered plate sections
lofted to a chisel prow, a violet light line running down the dark spine from tip to stern, steel
bumper strakes swept back along both flanks, sealed pressure cassettes faired as long tapered pods,
a sunk violet look-out on a stepped pressure deck and twin faired drives. Utilitarian, not boxy."""
from sleek import canopy, chevron, loft, nacelle, pod, wing

KEEL = {'spine': 'accent', 'deck': 'hull', 'strake': 'dark', 'side': 'hull', 'belly': 'dark', '*': 'hull'}
DECK = {'spine': 'dark', 'deck': 'hull', 'strake': 'light', 'side': 'light', 'belly': 'dark', '*': 'hull'}
CASSETTE = {'side': 'hull', 'belly': 'dark'}
BUMPER = {'edge': 'light', 'top': 'light', 'trail': 'dark', 'under': 'dark', '*': 'light'}
DRIVE = {'side': 'light', 'belly': 'dark'}

# Per class: keel half-beam, crown, depth; bumper fin (root x, span, sweep tan, chord);
# deck (x0, half-beam, top) or None; cassettes (y, radius, x0, x1) or None; drives (y), radius.
SPEC = {
    'fighter':       (.070, .052, .042, (.40, .150, 1.3, .44), None, None, (0,), .040),
    'shuttle':       (.094, .064, .046, (.46, .130, 1.3, .38), None, None, (0,), .038),
    'transport':     (.072, .046, .040, (.50, .085, 1.4, .34), (.26, .046, .070), (.098, .028, .30, .90), (0,), .042),
    'freighter':     (.062, .040, .036, (.56, .070, 1.4, .30), (.20, .044, .064), (.080, .026, .24, .92), (-.036, .036), .028),
    'frigate':       (.068, .038, .034, (.46, .110, 1.4, .30), (.22, .042, .062), None, (-.042, .042), .025),
    'destroyer':     (.068, .036, .032, (.44, .110, 1.45, .30), (.20, .044, .060), (.086, .018, .36, .88), (-.044, .044), .025),
    'cruiser':       (.062, .034, .030, (.44, .095, 1.5, .26), (.18, .040, .056), (.078, .018, .32, .90), (-.048, 0, .048), .020),
    'battlecruiser': (.060, .032, .028, (.42, .095, 1.5, .26), (.16, .040, .054), (.076, .017, .30, .90), (-.048, 0, .048), .019),
    'carrier':       (.056, .030, .028, (.56, .070, 1.4, .24), (.20, .032, .050), None, (-.034, .034), .019),
    'dreadnought':   (.064, .032, .028, (.40, .095, 1.5, .26), (.14, .044, .054), (.080, .018, .26, .90), (-.052, 0, .052), .019),
}


def keel(s, beam, crown, depth, stripe):
    loft(s, 'pressure keel', 0, .95,
         [(0, .002), (.10, beam*.22), (.32, beam*.68), (.60, beam), (.95, beam*.86)],
         [(0, .002), (.16, crown*.55), (.40, crown*.95), (.60, crown), (.95, crown*.86)],
         [(0, -.002), (.18, -depth*.6), (.60, -depth), (.95, -depth*.9)],
         KEEL, 'plate', stripe)


def build(s):
    v = 1/s.length
    beam, crown, depth, (fx, span, sweep, chord), deck, cas, drives, dr = SPEC[s.cls]
    big = s.i >= 4
    keel(s, beam, crown, depth, max(1.0*v, .005 if big else 0))
    top = crown
    if deck:
        dx0, db, dt = deck
        r = dx0 + (.92-dx0)*.34
        loft(s, 'pressure deck', dx0, .92,
             [(dx0, .002), (r, db*.84), (dx0+(.92-dx0)*.7, db), (.92, db*.88)],
             [(dx0, crown*.75), (r, dt*.95), (.92, dt)], crown*.4, DECK, 'plate', max(.9*v, .004))
        top = dt
        canopy(s, r-.03, r+.07, dt*.86, db*.55, max(.010, 1.2*v))
    else:
        canopy(s, .20, .46, crown*.60, beam*.48, max(.030, 1.4*v))
    # Steel bumper strakes: swept fins whose leading edges catch the light.
    t = max(1.2*v, .009 if big else .034)
    tle = fx + span*sweep
    wing(s, 'bumper fin', [(fx, min(.95, fx+chord), beam*.7, -depth*.25),
                           (tle, min(.97, tle+chord*.3), beam*.7+span, -depth*.2)], t, BUMPER)
    if cas:
        cy, cr, c0, c1 = cas
        pod(s, 'pressure cassette', c0, c1, cy, -depth*.15, cr, cr*.85, CASSETTE, nose=.35, end=.6,
            mirror=True, stripe='accent')
    for y in drives:
        nacelle(s, 'drive', .60, 1, y, .002, dr, DRIVE, mirror=False, nose=.45, stripe='accent')
    if big:
        # Violet inspection lights along the deck: chevrons pointing at the prow.
        for x in (.62, .74):
            chevron(s, 'inspection light', x, 0, beam*.55, .03, max(1.2*v, .006), top-.002,
                    top+1.2*v, 'accent')
    if s.cls == 'shuttle':
        pod(s, 'refuge cabin', .30, .84, 0, crown*.88, .036, .022, DECK, nose=.4, stripe='accent')
    if s.cls in ('battlecruiser', 'dreadnought'):
        pod(s, 'spinal driver', .015, .42, 0, crown*.95, .012, .009, 'light', nose=.55,
            stripe='accent')
        for x in ((.40, .54) if s.cls == 'battlecruiser' else (.32, .44, .56)):
            pod(s, 'gun casemate', x, x+.075, beam*.82, crown*.7, .016, .012, 'dark', nose=.45,
                mirror=True, stripe='accent')
            for dy in (-.006, .006):
                pod(s, 'gun barrel', x-.045, x+.02, beam*.82+dy, crown*.7+.006, .004, .004, 'light',
                    nose=.05, point=.9, end=.9, sides=6, mirror=True)
    if s.cls == 'carrier':
        # Sealed hangar galleries down each flank: dark decks with violet guide lights.
        runway = {'spine': 'accent', 'deck': 'dark', 'strake': 'light', 'side': 'hull', 'belly': 'dark'}
        for sign in (-1, 1):
            loft(s, 'hangar gallery', .28, .92, [(.28, .004), (.42, .028), (.86, .030), (.92, .024)],
                 [(.28, .0), (.42, .020), (.92, .018)], [(.28, -.004), (.42, -.016), (.92, -.014)],
                 runway, 'plate', .0025, y=sign*.078)
            for x in (.48, .62, .76):
                chevron(s, 'guide light', x, sign*.056, sign*.044, .026, .007, .017, .023, 'accent',
                        mirror=False)
