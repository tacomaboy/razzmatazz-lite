"""Ixara caste morphs, streamlined: wasp-form hulls. One lofted body runs from a needle mandible
through the thorax, pinches at the waist and swells into a long segmented abdomen that tapers to
the drive; mint segments alternate with teal and are seamed in pollen gold, with a gold nerve line
nose to tail. Forked wing covers sweep back in pairs, compound eyes sit sunk in the head, and big
castes carry gold honeycomb cells along the abdomen."""
from sleek import canopy, disc, loft, nacelle, pod, wing


def segmented(n, x0=.0):
    """Abdomen segments behind x0: mint and teal plates with a gold seam at each joint."""
    def paint(tag, x):
        t = (tag or '').removesuffix('_p')
        if t == 'spine':
            return 'accent'
        if t == 'belly':
            return 'dark'
        if x < x0:
            return 'hull' if t != 'side' else 'light'
        u = (x-x0)/(1-x0)*n
        f = u - int(u)
        if f < .14:
            return 'accent' if t in ('deck', 'strake') else 'light'
        return 'hull' if int(u) % 2 == 0 else 'light'
    return paint


COVER = {'edge': 'accent', 'top': 'hull', 'trail': 'light', 'under': 'dark', '*': 'hull'}
COVER2 = {'edge': 'accent', 'top': 'light', 'trail': 'hull', 'under': 'dark', '*': 'light'}
DRIVE = {'side': 'light', 'belly': 'dark'}

# Per class: body half-beam, crown, depth, segments; waist x; cover (root x, span, sweep tan,
# chord); second cover span (0 = none); drive radius; side drives y (0 = none); cells.
SPEC = {
    'fighter':       (.070, .054, .042, 3, .46, (.30, .150, 1.4, .30), .090, .040, 0, 0),
    'shuttle':       (.092, .062, .046, 3, .44, (.34, .140, 1.3, .28), .080, .036, 0, 0),
    'transport':     (.074, .048, .042, 4, .40, (.32, .100, 1.4, .26), .070, .040, 0, 0),
    'freighter':     (.066, .042, .038, 6, .34, (.30, .080, 1.5, .22), .060, .030, 0, 2),
    'frigate':       (.068, .038, .034, 5, .40, (.32, .110, 1.5, .22), .080, .026, .044, 2),
    'destroyer':     (.068, .036, .032, 5, .40, (.30, .110, 1.5, .22), .085, .026, .046, 2),
    'cruiser':       (.062, .034, .030, 6, .38, (.30, .095, 1.55, .20), .075, .022, .048, 3),
    'battlecruiser': (.060, .032, .028, 7, .36, (.30, .095, 1.55, .20), .075, .020, .048, 3),
    'carrier':       (.056, .030, .028, 7, .36, (.30, .075, 1.5, .18), .060, .020, .034, 3),
    'dreadnought':   (.064, .032, .028, 8, .34, (.28, .095, 1.6, .20), .080, .020, .052, 4),
}


def body(s, beam, crown, depth, segs, waist, stripe):
    w0 = waist - .04
    loft(s, 'caste body', 0, .95,
         [(0, .002), (.10, beam*.22), (.26, beam*.70), (w0, beam*.86), (waist, beam*.66),
          (waist+.06, beam*.92), (.68, beam), (.95, beam*.62)],
         [(0, .002), (.14, crown*.50), (.30, crown*.86), (waist, crown*.72), (.66, crown),
          (.95, crown*.70)],
         [(0, -.002), (.18, -depth*.6), (waist, -depth*.75), (.66, -depth), (.95, -depth*.78)],
         segmented(segs, waist), 'round', stripe)


def build(s):
    v = 1/s.length
    beam, crown, depth, segs, waist, (cx, span, sweep, chord), span2, dr, side, cells = SPEC[s.cls]
    big = s.i >= 4
    body(s, beam, crown, depth, segs, waist, max(1.0*v, .005 if big else 0))
    # Compound eyes sunk either side of the head.
    canopy(s, .14, .14+(.16 if s.i < 4 else .09), crown*.50, max(beam*.18, 1.0*v),
           max(.012, 1.0*v), y=beam*.32, mirror=True)
    # Forked wing covers: a long swept pair and a shorter pair rooted behind it.
    t = max(1.2*v, .009 if big else .032)
    tle = cx + span*sweep
    wing(s, 'wing cover', [(cx, min(.95, cx+chord), beam*.7, crown*.2),
                           (tle, min(.97, tle+chord*.3), beam*.7+span, crown*.35)], t, COVER)
    if span2:
        c2 = cx + chord*.75
        t2le = c2 + span2*sweep
        wing(s, 'hind cover', [(c2, min(.95, c2+chord*.8), beam*.75, -depth*.1),
                               (t2le, min(.97, t2le+chord*.25), beam*.75+span2, -depth*.05)],
             t, COVER2)
    nacelle(s, 'drive', .62, 1, 0, .0, dr, DRIVE, mirror=False, nose=.45, stripe='accent')
    if side:
        nacelle(s, 'side drive', .68, 1, side, -.004, dr*.7, DRIVE, nose=.45, stripe='accent')
    # Honeycomb cells: gold hexagons along the abdomen's crown.
    for k in range(cells):
        x = waist + .10 + k*(.40/max(cells, 1))
        r = max(beam*.30, 1.6*v)
        disc(s, 'comb cell', x, 0, r, r*.9, crown*.8, crown+1.4*v, 'accent', 6)
        disc(s, 'cell core', x, 0, r*.55, r*.5, crown*.8, crown+2.2*v, 'dark', 6)
    if s.cls == 'shuttle':
        pod(s, 'brood capsule', .48, .88, 0, crown*.85, .032, .022, segmented(3, .48), nose=.4)
    if s.cls in ('transport', 'freighter'):
        pod(s, 'nectar sac', waist+.04, .90, beam*.95, -depth*.15, .022, .020, DRIVE, nose=.35,
            end=.6, mirror=True, stripe='accent')
    if s.cls in ('battlecruiser', 'dreadnought'):
        pod(s, 'sting lance', .015, .40, 0, crown*.95, .012, .009, 'light', nose=.55, stripe='accent')
        for x in ((.44, .58) if s.cls == 'battlecruiser' else (.40, .52, .64)):
            pod(s, 'acid gland', x, x+.075, beam*.85, crown*.6, .016, .012, 'light', nose=.45,
                mirror=True, stripe='accent')
            for dy in (-.006, .006):
                pod(s, 'gland spout', x-.045, x+.02, beam*.85+dy, crown*.6+.006, .004, .004, 'accent',
                    nose=.05, point=.9, end=.9, sides=6, mirror=True)
    if s.cls == 'carrier':
        # Brood galleries down each flank: dark hive floors under gold hex frames.
        floor = {'spine': 'accent', 'deck': 'dark', 'strake': 'light', 'side': 'hull', 'belly': 'dark'}
        for sign in (-1, 1):
            loft(s, 'brood gallery', .30, .90, [(.30, .004), (.44, .026), (.84, .028), (.90, .022)],
                 [(.30, .0), (.44, .018), (.90, .016)], [(.30, -.004), (.44, -.014), (.90, -.012)],
                 floor, 'round', .0025, y=sign*.074)
            for x in (.50, .64, .78):
                disc(s, 'hex frame', x, sign*.074, .012, .011, .014, .021, 'accent', 6)
