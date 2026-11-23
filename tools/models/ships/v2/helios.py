"""Helios sun cathedrals: a spear through a halo. Everything is an arc or a ray.

Small hulls are a gold spear carried inside a crescent whose horns sweep forward past the
cockpit, a sun disc on the spine. Capitals close the crescent into a halo round the drive
section, joined to the nave by buttress rays, with pinnacles along the spine and a spire."""
from math import cos, pi, sin

from kit import bands, bay, blob, box, exhaust, loft, nacelle, plug, ring, slab, sweep, vox, wall

# The sun drive of the small hulls: a round orange bell in an ivory band, plum round the fire
# (pale fire in a gold bell washed out to one blob).
BELL = {'deck': 'accent', 'strake': 'hull', 'side': 'accent', 'belly': 'dark', 'nose': 'hull'}

NAVE = {'spine': 'light', 'deck': 'hull', 'strake': 'accent', 'side': 'hull', 'belly': 'dark'}
HALO = {'top': 'hull', 'side': 'light', 'belly': 'dark', 'end': 'accent'}
# A small hull's crescent in ivory, so it stands apart from the gold spear inside it.
PALE = {'top': 'light', 'side': 'hull', 'belly': 'dark', 'end': 'accent'}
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
    ring(s, 'crescent', (.46, 0, .0), .33, .31, [(0, .055), (.5, .115), (1, .055)], .05, PALE,
         a0=-140, a1=140, n=22)
    sun_disc(s, .55, .065, .075)
    nacelle(s, 'sun drive', .66, 0, .025, .10, .07, BELL, 'light', collar='dark', sides=10)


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


DRIVE = {'deck': 'hull', 'strake': 'light', 'side': 'hull', 'belly': 'dark'}
UPPER = {'spine': 'accent', 'deck': 'light', 'strake': 'hull', 'side': 'light', 'belly': 'hull'}


def clerestory(s, x0, x1, w, z0, z1, stripe=.006):
    """An upper nave: a deck stepping up out of the spear."""
    d = (x1-x0)*.2
    loft(s, 'clerestory', x0, x1, [(x0, .004), (x0+d, w), (x1, w*.86)],
         [(x0, z0), (x0+d, z1), (x1, z1*.92)], z0-.004, UPPER, 'blade', stripe=stripe)


def drives(s, y, x0, r, z=.002):
    """A pair of drive nacelles beside the nave."""
    x1 = 1 - plug(s)
    for sign in (-1, 1):
        loft(s, 'drive', x0, x1, [(x0, r*.3), (x0+.07, r*1.1), (x1, r)], z+r*1.1, z-r,
             bands(DRIVE, (.89, .92, 'accent')), 'round', y=sign*y)
    box(s, 'drive strut', x0+.05, x0+.09, 0, y, z-r*.5, z+r*.5, 'dark', mirror=True)
    exhaust(s, 1.0, y, z, r*.95, r*.9, mirror=True)


def lances(s, y, x0, x1, r, z=0.0):
    """Spears carried either side of the prow, and the arm that holds each to the nave."""
    sweep(s, 'lance', [(x1, y, z), (x0+(x1-x0)*.35, y, z), (x0, y, z)], [r, r*.85, vox(s, .4)],
          {'top': 'light', 'side': 'accent', 'belly': 'dark', 'end': 'accent'}, 6, mirror=True)
    box(s, 'lance arm', x1-.035, x1-.012, 0, y, z-r*.6, z+r*.6, RAY, mirror=True)


def shuttle(s):
    # A pilgrim boat: a fuller nave, and the crescent closed into a small halo round the stern.
    nave(s, .93, .085, .07, .04, peak=.45)
    blob(s, 'canopy', (.27, 0, .062), (.12, .05, .04), 'glass')
    ring(s, 'halo', (.60, 0, 0), .31, .31, .10, .05, PALE, n=20)
    sun_disc(s, .58, .062, .07)
    nacelle(s, 'sun drive', .71, 0, .025, .09, .066, BELL, 'light', collar='dark', sides=10)


def transport(s):
    # The fighter's crescent on a longer nave, a reliquary drum under each wing.
    nave(s, .95, .07, .06, .04, peak=.5)
    blob(s, 'canopy', (.25, 0, .05), (.09, .04, .035), 'glass')
    ring(s, 'crescent', (.52, 0, 0), .32, .30, [(0, .045), (.5, .085), (1, .045)], .034, PALE, a0=-140, a1=140, n=28)
    for sign in (-1, 1):
        loft(s, 'reliquary', .54, .82, [(.54, .02), (.60, .04), (.82, .036)], .034, -.03,
             bands(DRIVE, (.60, .66, 'accent')), 'round', y=sign*.125)
    sun_disc(s, .60, .052, .06)
    nacelle(s, 'sun drive', .74, 0, .02, .075, .055, BELL, 'light', collar='dark', sides=10)
    wall(s, 'tail ray', [(.72, .05), (.88, .05), (.90, .13), (.82, .13)], -.015, .015, RAY)


def freighter(s):
    # A reliquary ship: the nave passes through a full halo, four drums of cargo inside it.
    nave(s, .96, .058, .052, .036)
    blob(s, 'canopy', (.23, 0, .042), (.06, .026, .022), 'glass')
    c = (.56, 0, 0)
    ring(s, 'halo', c, .29, .29, .036, .02, HALO, n=44)
    rays(s, c, .04, .27, .27, (50, 130), .012, 0, .014)
    for x0 in (.36, .58):
        for sign in (-1, 1):
            loft(s, 'reliquary', x0, x0+.16, [(x0, .02), (x0+.04, .040), (x0+.16, .034)], .032, -.028,
                 bands(DRIVE, (x0+.07, x0+.10, 'accent')), 'round', y=sign*.105)
    sun_disc(s, .56, .05, .05)
    pinnacle(s, .80, .04, .014, .075)
    exhaust(s, 1.0, 0, .008, .036, .03)


def destroyer(s):
    nave(s, .965, .056, .05, .034)
    clerestory(s, .30, .84, .026, .03, .062)
    blob(s, 'canopy', (.30, 0, .05), (.05, .018, .018), 'glass')
    c = (.56, 0, 0)
    ring(s, 'crescent', c, .31, .32, [(0, .02), (.5, .058), (1, .02)], .024, HALO, a0=-142, a1=142, n=46)
    ring(s, 'crescent fire', c, .30, .31, [(0, .010), (.5, .022), (1, .010)], .030, 'accent', a0=-80, a1=80, n=28)
    rays(s, c, .04, .285, .295, (55, 131), .010, 0, .013)
    # A small transept crescent forward: the fighter's wing in miniature.
    ring(s, 'transept', (.27, 0, 0), .10, .15, [(0, .012), (.5, .036), (1, .012)], .018, HALO, a0=-125, a1=125, n=24)
    sun_disc(s, .56, .060, .046)
    for x in (.42, .72):
        pinnacle(s, x, .056, .011, .07)
    wall(s, 'tail ray', [(.78, .03), (.96, .03), (.98, .12), (.91, .12)], -.007, .007, RAY)
    exhaust(s, 1.0, 0, .008, .032, .030)
    drives(s, .09, .78, .023)


def battlecruiser(s):
    # A war cathedral: lances beside the prow, a double halo, a row of pinnacles.
    nave(s, .985, .050, .044, .032, peak=.5)
    clerestory(s, .22, .88, .030, .03, .060)
    clerestory(s, .40, .80, .017, .056, .078, stripe=.004)
    blob(s, 'canopy', (.28, 0, .052), (.03, .013, .012), 'glass')
    lances(s, .088, .07, .46, .013)
    c = (.70, 0, .004)
    ring(s, 'halo', c, .23, .275, .028, .018, HALO, n=90)
    ring(s, 'halo fire', c, .23, .275, .012, .025, 'accent', n=90)
    rays(s, c, .03, .22, .265, (35, 90, 145), .008, .004, .011)
    ring(s, 'transept', (.33, 0, 0), .12, .19, [(0, .012), (.5, .040), (1, .012)], .016, HALO, a0=-128, a1=128, n=40)
    sun_disc(s, .70, .076, .040)
    for x in (.44, .52, .60, .86):
        pinnacle(s, x, .074 if x < .8 else .03, .008, .055)
    sweep(s, 'spire', [(.70, 0, .07), (.70, 0, .11), (.70, 0, .15)], [.014, .010, vox(s, .4)], {'*': 'light'}, 6)
    for y in (-.035, 0, .035):
        wall(s, 'sunburst fin', [(.87, 0), (.96, 0), (.985, .095 - abs(y)*.6), (.93, .095 - abs(y)*.6)],
             y-.004, y+.004, RAY)
    exhaust(s, 1.0, 0, .006, .028, .026)
    drives(s, .075, .80, .018)


def carrier(s):
    # Twin crescent flight decks: an arc either side of the nave, bays let into each.
    nave(s, .985, .046, .040, .030, peak=.5)
    clerestory(s, .22, .86, .028, .028, .054)
    clerestory(s, .42, .70, .016, .050, .068, stripe=.004)
    blob(s, 'canopy', (.27, 0, .046), (.024, .011, .010), 'glass')
    c = (.52, 0, 0)
    for sign in (-1, 1):
        ring(s, 'flight deck', c, .40, .255, [(0, .026), (.5, .092), (1, .026)], .012, HALO,
             a0=sign*38, a1=sign*142, n=60)
        ring(s, 'runway', c, .40, .262, [(0, .004), (.5, .010), (1, .004)], .017, 'accent',
             a0=sign*50, a1=sign*130, n=44)
    rays(s, c, .03, .385, .235, (42, 138), .009, 0, .012)
    for x in (.30, .52, .70):
        box(s, 'buttress', x-.008, x+.008, 0, .21, -.006, .006, RAY, mirror=True)
    # Launch bays along the inboard half of each deck.
    for x, y0 in ((.36, .205), (.44, .215), (.52, .218), (.60, .215), (.68, .205)):
        bay(s, x-.024, x+.024, y0, y0+.034, .006, mirror=True, inboard=True)
    sun_disc(s, .52, .066, .034)
    sweep(s, 'spire', [(.52, 0, .06), (.52, 0, .10), (.52, 0, .135)], [.012, .008, vox(s, .4)], {'*': 'light'}, 6)
    for x in (.34, .44, .60, .76):
        pinnacle(s, x, .05, .006, .045)
    for y in (-.03, 0, .03):
        wall(s, 'sunburst fin', [(.88, 0), (.96, 0), (.985, .085 - abs(y)*.6), (.94, .085 - abs(y)*.6)],
             y-.003, y+.003, RAY)
    exhaust(s, 1.0, 0, .005, .026, .024)
    drives(s, .07, .82, .017)


def dreadnought(s):
    # The cathedral: nave, transept arms, a great double halo round the drives, a spire.
    nave(s, .987, .048, .042, .030, peak=.48)
    clerestory(s, .18, .90, .030, .028, .056)
    clerestory(s, .34, .84, .019, .052, .074, stripe=.004)
    clerestory(s, .50, .78, .010, .070, .088, stripe=.003)
    blob(s, 'canopy', (.24, 0, .046), (.02, .010, .008), 'glass')
    lances(s, .082, .05, .40, .011)
    # The transept: straight arms out to a crescent at each end.
    box(s, 'transept arm', .345, .375, 0, .23, -.008, .010, HALO, mirror=True)
    box(s, 'transept fire', .354, .366, .05, .22, .008, .014, 'accent', mirror=True)
    ring(s, 'transept', (.36, 0, 0), .10, .245, [(0, .010), (.5, .034), (1, .010)], .014, HALO, a0=-125, a1=125, n=56)
    c = (.70, 0, .004)
    ring(s, 'halo', c, .215, .275, .024, .014, HALO, n=140)
    ring(s, 'halo fire', c, .215, .275, .009, .019, 'accent', n=140)
    ring(s, 'inner halo', c, .12, .15, .010, .012, 'light', n=80)
    rays(s, c, .03, .205, .265, (30, 70, 110, 150), .0065, .004, .009)
    # The sunburst: short rays standing off the halo's after half.
    for a in (20, 40, 60):
        ca, sa = cos(a*pi/180), sin(a*pi/180)
        sweep(s, 'sunburst', [(c[0]+.215*ca, .275*sa, .004), (c[0]+.262*ca, .335*sa, .004)],
              [(.008, .008), (vox(s, .5), vox(s, .5))], RAY, 4, mirror=True)
    sun_disc(s, .70, .086, .036)
    sweep(s, 'spire', [(.70, 0, .08), (.70, 0, .115), (.70, 0, .15)], [.012, .008, vox(s, .4)], {'*': 'light'}, 6)
    for x in (.26, .42, .47, .56, .61, .86, .92):
        pinnacle(s, x, .07 if .4 < x < .8 else .03, .006, .05)
    for y in (.11, .19):
        sweep(s, 'transept pinnacle', [(.36, y, .008), (.36, y, .03), (.36, y, .055)], [.006, .004, vox(s, .35)],
              {'*': 'light'}, 4, mirror=True)
    for y in (-.036, -.018, 0, .018, .036):
        wall(s, 'sunburst fin', [(.90, 0), (.96, 0), (.985, .09 - abs(y)*.8), (.945, .09 - abs(y)*.8)],
             y-.003, y+.003, RAY)
    exhaust(s, 1.0, 0, .005, .026, .024)
    drives(s, .072, .82, .017)


ALL = dict(fighter=fighter, shuttle=shuttle, transport=transport, freighter=freighter, frigate=frigate,
           destroyer=destroyer, cruiser=cruiser, battlecruiser=battlecruiser, carrier=carrier,
           dreadnought=dreadnought)


def build(s):
    ALL[s.cls](s)
