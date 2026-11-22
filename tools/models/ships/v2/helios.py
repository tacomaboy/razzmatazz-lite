"""Helios sun cathedrals: a spear through a halo. Everything is an arc or a ray.

Small hulls are a gold spear carried inside a crescent whose horns sweep forward past the
cockpit, a sun disc on the spine. Capitals close the crescent into a halo round the drive
section, joined to the nave by buttress rays, with pinnacles along the spine and a spire."""
from math import cos, pi, sin

from kit import bands, blob, exhaust, loft, ring, slab, sweep, vox, wall

NAVE = {'spine': 'light', 'deck': 'hull', 'strake': 'accent', 'side': 'hull', 'belly': 'dark'}
HALO = {'top': 'hull', 'side': 'light', 'belly': 'dark', 'end': 'accent'}
RAY = {'top': 'accent', 'side': 'accent', 'belly': 'dark', 'end': 'light'}


def nave(s, x1, beam, crown, depth, peak=.55):
    """The spear: a needle prow swelling to `beam` (half-width) at `peak`, held to the stern."""
    loft(s, 'nave', 0, x1,
         [(0, vox(s, .3)), (.10, beam*.34), (.28, beam*.72), (peak, beam), (x1, beam*.80)],
         [(0, 0), (.12, crown*.5), (.34, crown*.9), (peak, crown), (x1, crown*.85)],
         [(0, 0), (.14, -depth*.6), (peak, -depth), (x1, -depth*.8)],
         NAVE, 'blade', stripe=max(vox(s, .8), beam*.22))


def sun_disc(s, x, z, r):
    """The sun on the spine: an ivory bezel, an orange disc, a gold heart."""
    pts = lambda k: [(x + k*r*cos(2*pi*(i+.5)/10), k*r*sin(2*pi*(i+.5)/10)) for i in range(10)]
    slab(s, 'sun bezel', pts(1), z-vox(s), z+vox(s, .6), 'light')
    slab(s, 'sun disc', pts(.72), z, z+vox(s, 1.3), 'accent')


def rays(s, c, r0, rx, ry, angles, w, z, thick):
    """Buttress rays from the nave out to the halo, at the angles given (0 = dead astern)."""
    for a in angles:
        ca, sa = cos(a*pi/180), sin(a*pi/180)
        sweep(s, 'buttress ray', [(c[0]+r0*ca, r0*sa, z), (c[0]+rx*ca, ry*sa, z)],
              [(w, thick), (w*.7, thick*.8)], RAY, 4, mirror=True)


def pinnacle(s, x, z, r, h):
    """A spire: a square base drawn up to a point."""
    sweep(s, 'pinnacle', [(x, 0, z), (x, 0, z+h*.35), (x, 0, z+h)], [r, r*.7, vox(s, .35)],
          {'*': 'light', 'side': 'light'}, 4)
    blob(s, 'pinnacle base', (x, 0, z), (r*1.5, r*1.5, r*.8), 'accent', sides=8)


def fighter(s):
    nave(s, .93, .065, .06, .035, peak=.5)
    blob(s, 'canopy', (.30, 0, .055), (.10, .042, .04), 'glass')
    # The crescent: widest dead astern, horns sweeping forward past the cockpit.
    ring(s, 'crescent', (.46, 0, .0), .33, .31, [(0, .055), (.5, .115), (1, .055)], .05, HALO,
         a0=-140, a1=140, n=22)
    sun_disc(s, .58, .055, .07)
    exhaust(s, 1.0, 0, .01, .05, .045)


def frigate(s):
    nave(s, .96, .058, .05, .034)
    blob(s, 'canopy', (.26, 0, .04), (.06, .022, .022), 'glass')
    c = (.50, 0, 0)
    # Crescent wings, horns forward; a second, inner arc of orange lies on the first.
    ring(s, 'crescent', c, .30, .33, [(0, .022), (.5, .056), (1, .022)], .024, HALO, a0=-138, a1=138, n=40)
    ring(s, 'crescent fire', c, .29, .32, [(0, .012), (.5, .024), (1, .012)], .032, 'accent',
         a0=-100, a1=100, n=30)
    rays(s, c, .04, .275, .305, (48, 100), .010, 0, .013)
    sun_disc(s, .52, .046, .050)
    for x in (.38, .66):
        pinnacle(s, x, .04, .012, .07)
    wall(s, 'tail ray', [(.74, .03), (.96, .03), (.98, .12), (.90, .12)], -.008, .008, RAY)
    exhaust(s, 1.0, 0, .008, .034, .030)
    for sign in (-1, 1):
        loft(s, 'drive', .78, .985, [(.78, .008), (.86, .026), (.985, .024)], .028, -.022,
             bands({'deck': 'hull', 'strake': 'light', 'side': 'hull', 'belly': 'dark'}, (.88, .92, 'accent')),
             'round', y=sign*.085)
    exhaust(s, 1.0, .085, .003, .020, .019, mirror=True)


def cruiser(s):
    nave(s, .97, .052, .046, .032, peak=.5)
    # The upper nave: a clerestory deck stepping up amidships.
    loft(s, 'clerestory', .24, .86, [(.24, .004), (.36, .030), (.86, .026)],
         [(.24, .03), (.36, .066), (.86, .060)], .03,
         {'spine': 'accent', 'deck': 'light', 'strake': 'hull', 'side': 'light', 'belly': 'hull'},
         'blade', stripe=.006)
    blob(s, 'canopy', (.30, 0, .058), (.034, .014, .014), 'glass')
    # The halo round the drive section, and the buttress rays that carry it.
    c = (.70, 0, .004)
    ring(s, 'halo', c, .225, .265, .027, .018, HALO, n=64)
    ring(s, 'halo fire', c, .225, .265, .012, .025, 'accent', n=64)
    rays(s, c, .03, .215, .255, (30, 90, 150), .009, .004, .012)
    # Transept: a small crescent forward, the fighter's wing in miniature.
    ring(s, 'transept', (.30, 0, .0), .11, .165, [(0, .014), (.5, .038), (1, .014)], .018, HALO,
         a0=-128, a1=128, n=30)
    sun_disc(s, .70, .062, .040)
    for x in (.42, .56, .84):
        pinnacle(s, x, .058, .009, .07)
    # The spire over the crossing.
    sweep(s, 'spire', [(.70, 0, .06), (.70, 0, .10), (.70, 0, .16)], [.016, .011, vox(s, .4)],
          {'*': 'light'}, 6)
    for a in (-1, 1):
        wall(s, 'sunburst fin', [(.86, .03), (.96, .03), (.985, .10), (.93, .10)],
             a*.03-.005, a*.03+.005, RAY)
    exhaust(s, 1.0, 0, .006, .030, .028)
    for sign in (-1, 1):
        loft(s, 'drive', .80, .985, [(.80, .006), (.87, .022), (.985, .020)], .024, -.020,
             bands({'deck': 'hull', 'strake': 'light', 'side': 'hull', 'belly': 'dark'}, (.89, .92, 'accent')),
             'round', y=sign*.075)
    exhaust(s, 1.0, .075, .002, .017, .016, mirror=True)


def build(s):
    {'fighter': fighter, 'frigate': frigate, 'cruiser': cruiser}[s.cls](s)
