"""Vex ambushers: deliberately lopsided scythes. A red blade hull with a black flash from nose to
stern, one long hooked talon swept back to starboard, and a black magazine nacelle faired in to
port with its own drive. The cyan eyeshield sits off-centre, toward the talon."""
from sleek import canopy, chevron, loft, nacelle, pod, wing

HULL = {'spine': 'dark', 'deck': 'hull', 'strake': 'light', 'side': 'hull', 'belly': 'dark', '*': 'hull'}
DECK = {'spine': 'accent', 'deck': 'dark', 'strake': 'light', 'side': 'dark', 'belly': 'dark', '*': 'dark'}
TALON = {'edge': 'accent', 'top': 'hull', 'trail': 'light', 'under': 'dark', '*': 'hull'}
STUB = {'edge': 'accent', 'top': 'light', 'trail': 'light', 'under': 'dark', '*': 'dark'}
MAG = {'side': 'dark', 'belly': 'dark'}
FIN = {'edge': 'accent', 'top': 'hull', 'trail': 'dark', 'under': 'dark', '*': 'hull'}

# Per class: hull half-beam, crown, depth; talon (root y, tip y, root le, tip le); magazine (y, radius,
# x0); drive radius; deck (x0, half-beam, top) or None.
SPEC = {
    'fighter':       (.060, .052, .040, (.04, .222, .40, .80), (0, .030, .40), .040, None),
    'shuttle':       (.085, .062, .044, (.06, .222, .46, .80), (0, .036, .36), .036, None),
    'transport':     (.066, .046, .040, (.05, .178, .50, .80), (0, .046, .28), .040, (.30, .040, .066)),
    'freighter':     (.060, .040, .036, (.05, .175, .54, .82), (0, .044, .26), .030, (.24, .040, .060)),
    'frigate':       (.062, .036, .034, (.05, .180, .48, .78), (0, .032, .34), .026, (.24, .040, .060)),
    'destroyer':     (.062, .034, .032, (.05, .180, .46, .76), (0, .032, .32), .026, (.22, .040, .058)),
    'cruiser':       (.058, .032, .030, (.05, .152, .44, .74), (0, .030, .30), .022, (.20, .036, .054)),
    'battlecruiser': (.056, .030, .028, (.05, .152, .42, .72), (0, .030, .28), .021, (.18, .036, .052)),
    'carrier':       (.054, .030, .028, (.05, .152, .44, .74), (0, .030, .30), .020, (.22, .034, .050)),
    'dreadnought':   (.058, .030, .028, (.05, .152, .40, .70), (0, .032, .26), .020, (.16, .038, .052)),
}


def blade(s, beam, crown, depth, stripe):
    loft(s, 'red cutter', 0, .95,
         [(0, .002), (.10, beam*.22), (.30, beam*.62), (.62, beam), (.95, beam*.80)],
         [(0, .002), (.18, crown*.55), (.42, crown*.95), (.62, crown), (.95, crown*.78)],
         [(0, -.002), (.18, -depth*.6), (.62, -depth), (.95, -depth*.85)],
         HULL, 'blade', stripe)


def talon(s, ry, ty, rle, tle, z, thick):
    """The hooked starboard blade: swept at ~50 degrees, raked harder past mid-span, with the
    trailing edge cut back on a diagonal to a barbed tip."""
    my = ry + (ty-ry)*.62
    mle = rle + (tle-rle)*.55
    wing(s, 'talon', [(rle, .93, ry, z), (mle, mle+.15, my, z+.004), (tle, tle+.06, ty, z+.010)],
         [thick, thick*.85, thick*.6], TALON, mirror=False)


def magazine(s, reach, r, beam, x0):
    """Black magazine faired against the port flank with its own drive, and a short swept port fin
    off its tail. The fin's tip nearly mirrors the talon's reach, which keeps the hull on the model's
    centreline (turret stations) while the two sides stay plainly different."""
    y = -(beam + r*.35)
    nacelle(s, 'magazine', x0, 1, y, -.004, r, MAG, mirror=False, nose=.5, stripe='accent', glow=.72)
    t = max(1.3/s.length, r*.45)
    wing(s, 'port fin', [(.68, .95, y-r*.4, -.002), (.79, .87, -reach, .002)], [t, t*.7], FIN,
         mirror=False)
    return y


def build(s):
    v = 1/s.length
    beam, crown, depth, (ry, ty, rle, tle), (my, mr, mx0), dr, deck = SPEC[s.cls]
    big = s.i >= 4
    blade(s, beam, crown, depth, max(1.1*v, .006 if big else 0))
    if deck:
        dx0, db, dt = deck
        r = dx0 + (.92-dx0)*.32
        # Black superstructure shifted toward the talon, ramping down into the prow.
        loft(s, 'black deck', dx0, .92, [(dx0, .002), (r, db*.85), (.92, db*.9)],
             [(dx0, crown*.7), (r, dt*.95), (.92, dt)], crown*.5, DECK, 'blade',
             max(.9*v, .004), y=.012)
        canopy(s, r-.02, r+.10, dt*.9, db*.45, max(.012, 1.4*v), y=.016)
    else:
        canopy(s, .18, .48, crown*.62, beam*.55, max(.032, 1.4*v), y=.012)
    talon(s, ry, ty, rle, tle, -depth*.25, max(1.3*v, .010 if big else .035))
    my = magazine(s, ty-.03, mr, beam, mx0)
    nacelle(s, 'drive', .58, 1, .012, .002, dr, {'side': 'hull', 'belly': 'dark'}, mirror=False,
            nose=.45, stripe='dark')
    if s.cls == 'shuttle':
        pod(s, 'courier cabin', .30, .80, .020, crown*.9, .034, .020, DECK, nose=.4, stripe='accent')
    if s.cls == 'freighter':
        pod(s, 'captured cargo case', .34, .86, my*.7, crown*.9, mr*.8, mr*.6, DECK, nose=.4,
            end=.6, stripe='accent')
    if s.i >= 5:
        # A second, shorter blade rides above the talon root.
        wing(s, 'upper talon', [(rle+.14, .90, ry, crown*.6), (tle+.06, tle+.11, ty*.70, crown*.9)],
             max(1.1*v, .007), TALON, mirror=False)
    if s.cls in ('battlecruiser', 'dreadnought'):
        pod(s, 'railgun cowling', .02, .46, .012, crown*.85, .014, .011, 'dark', nose=.6,
            stripe='accent')
        for x in ((.44, .58) if s.cls == 'battlecruiser' else (.36, .48, .60)):
            chevron(s, 'gun tally', x, .030, .045, .030, .012, crown*.6, crown*.6+1.6*v, 'accent',
                    mirror=False)
            pod(s, 'casemate', x, x+.07, .060, crown*.55, .015, .011, 'dark', nose=.45,
                stripe='light')
    if s.cls == 'carrier':
        # Starboard launch rack: three black chambers along the talon root, open toward the bow.
        for x in (.52, .64, .76):
            loft(s, 'launch chamber', x, x+.12, [(x, .004), (x+.04, .026), (x+.12, .026)],
                 [(x, .0), (x+.04, .030), (x+.12, .030)], -.004,
                 {'deck': 'dark', 'spine': 'accent', 'strake': 'light', '*': 'dark'}, 'plate', .004,
                 y=.078)
