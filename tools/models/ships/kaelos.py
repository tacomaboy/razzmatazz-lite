"""Kaelos archive vessels: faceted ice-blue crystal shards. A long keel shard with a white crown
ridge from tip to stern, twinned side prisms growing out of its shoulders and toeing outward
toward their crystal drives, raked dorsal crystal blades, and a luminous memory stone set in a
navy socket amidships. Tapers are linear, so the facets stay crisp at voxel size."""
from sleek import bands, curve, exhaust, loft, pod, wing

KEEL = {'spine': 'light', 'deck': 'hull', 'strake': 'light', 'side': 'accent', 'belly': 'dark', '*': 'hull'}
PRISM = {'spine': 'light', 'deck': 'light', 'strake': 'hull', 'side': 'accent', 'belly': 'dark', '*': 'hull'}
BLADE = {'edge': 'light', 'top': 'hull', 'trail': 'accent', 'under': 'dark', '*': 'hull'}


def shard(s, name, x0, x1, w, top, bot, paint, stripe=0.0, y=0.0, peak=.55, end=.75):
    """One crystal: a sharp termination at x0, widest at `peak` of its length, cut at x1."""
    a = x0 + (x1-x0)*peak
    lin = lambda pts: curve(pts, linear=True)
    z = (top+bot)/2
    loft(s, name, x0, x1, lin([(x0, .002), (x0+(a-x0)*.55, w*.62), (a, w), (x1, w*end)]),
         lin([(x0, z+.001), (x0+(a-x0)*.55, z+(top-z)*.75), (a, top), (x1, z+(top-z)*.85)]),
         lin([(x0, z-.001), (a, bot), (x1, z+(bot-z)*.85)]), paint, 'facet', stripe,
         y=lin(y) if isinstance(y, list) else y)


# keel half-beam, crown, depth; prisms (x0, end y, half-beam, crown); fin (span, sweep); dorsal
# blades (x stations), deck (x0, half-beam, top) or None.
SPEC = {
    'fighter':       (.066, .056, .044, (.40, .130, .036, .040), (.095, 1.1), (), None),
    'shuttle':       (.088, .064, .046, (.38, .140, .042, .044), (.09, 1.0), (), None),
    'transport':     (.074, .050, .042, (.30, .130, .040, .040), (.07, 1.2), (.62,), None),
    'freighter':     (.064, .042, .036, (.26, .120, .036, .034), (.06, 1.3), (.50, .70), (.22, .042, .066)),
    'frigate':       (.066, .038, .034, (.30, .120, .030, .032), (.09, 1.3), (.66,), (.24, .040, .064)),
    'destroyer':     (.066, .036, .032, (.28, .122, .030, .030), (.09, 1.35), (.62, .76), (.22, .042, .062)),
    'cruiser':       (.062, .034, .030, (.26, .104, .028, .028), (.065, 1.4), (.56, .72), (.20, .040, .058)),
    'battlecruiser': (.060, .032, .028, (.24, .106, .027, .027), (.07, 1.4), (.58, .74), (.18, .040, .056)),
    'carrier':       (.056, .030, .028, (.26, .108, .032, .026), (.06, 1.3), (.70,), (.20, .034, .052)),
    'dreadnought':   (.062, .032, .028, (.22, .108, .028, .028), (.07, 1.45), (.52, .66, .80), (.16, .044, .056)),
}


def build(s):
    v = 1/s.length
    beam, crown, depth, (px0, py, pw, pc), (span, sweep), blades, deck = SPEC[s.cls]
    big = s.i >= 4
    x1 = 1 - max(1.6*v, .012)
    shard(s, 'keel shard', 0, max(.95, x1), beam, crown, -depth, KEEL, max(1.2*v, .006 if big else 0), peak=.60,
          end=.80)
    # Twinned prisms: out of the keel's shoulders, toeing outward to their drives.
    for sign in (-1, 1):
        shard(s, 'side prism', px0, x1, pw, pc, -pc*.8, PRISM, max(.9*v, .004 if big else 0),
              y=[(px0, sign*beam*.45), (x1, sign*py)], peak=.62, end=.85)
    exhaust(s, 1, py, -pc*.0, pw*.55, pc*.55, mirror=True, sides=4)
    exhaust(s, 1, 0, -depth*.1, beam*.42, depth*.6, sides=4)
    # Swept crystal vanes off the prisms' outer facets.
    t = max(1.2*v, .009 if big else .035)
    fle = px0 + (x1-px0)*.45
    wing(s, 'crystal vane', [(fle, min(.95, fle+.26), py*.85, -pc*.2),
                             (fle+span*sweep, fle+span*sweep+.06, py*.85+span, -pc*.1)], t, BLADE)
    top = crown
    if deck:
        dx0, db, dt = deck
        shard(s, 'archive crest', dx0, .92, db, dt, crown*.4, bands(PRISM, (.0, 1, {'side': 'hull'})),
              max(.9*v, .004), peak=.55, end=.8)
        top = dt
    # Memory stone: a glowing lozenge in a navy socket, forward of the drive section.
    mx = .40 if big else .30
    ml = .16 if big else .22
    pod(s, 'stone socket', mx-.01, mx+ml+.01, 0, top*.88, max(beam*.36, 1.3*v), max(top*.25, .9*v),
        'dark', nose=.5, end=.4, sides=4)
    pod(s, 'memory stone', mx, mx+ml, 0, top*.92, max(beam*.24, .9*v), max(top*.28, 1.1*v),
        'glow', nose=.5, end=.3, sides=4)
    pod(s, 'bridge facet', mx+ml+.02, mx+ml+.14, 0, top*.9, max(beam*.28, 1.0*v), max(top*.2, .8*v),
        'glass', nose=.5, end=.4, sides=4)
    for k, x in enumerate(blades):
        h = top + (.05 if big else .06) - .006*k
        wing(s, 'dorsal crystal', [(x, x+.12, 0, top*.7), (x+.10, x+.14, 0, h)],
             max(1.3*v, .008), {'*': 'light' if k % 2 == 0 else 'hull', 'under': 'accent'}, mirror=False)
    if s.cls in ('battlecruiser', 'dreadnought'):
        shard(s, 'refraction lance', .01, .42, .014, crown*1.1, crown*.5, KEEL, 0, peak=.7, end=.7)
        for x in ((.42, .56) if s.cls == 'battlecruiser' else (.34, .46, .58)):
            shard(s, 'focusing crystal', x, x+.08, .014, crown*.95, crown*.3, PRISM, 0,
                  y=beam*.75, peak=.5)
            shard(s, 'focusing crystal', x, x+.08, .014, crown*.95, crown*.3, PRISM, 0,
                  y=-beam*.75, peak=.5)
    if s.cls == 'carrier':
        for sign in (-1, 1):
            loft(s, 'launch shelf', .32, .90, [(.32, .004), (.42, .026), (.90, .026)],
                 [(.32, .0), (.42, .018), (.90, .018)], -.012,
                 {'deck': 'dark', 'spine': 'glass', 'strake': 'light', '*': 'hull'}, 'facet', .003,
                 y=[(.32, sign*.045), (.90, sign*.085)])
