"""Vex ambushers: a sickle. Nothing about a Vex hull mirrors.

The port flank carries one long blade that leaves the stern quarter, swings wide and curls
forward past the bow like a claw: its tip is the long prong of the jaw. The hull's own nose,
set back and a little to starboard, is the short prong. Starboard has only a short plank raked
aft to the drive pod. The blade has a black back, and black spikes rake aft from it.

The game pivots a ship on the middle of its bounding box, so the hull runs down that middle
(the stub reaches as far to starboard as the blade does to port): the difference is in area."""
from math import cos, pi, sin

from kit import arc, bay, blob, box, exhaust, loft, nacelle, plug, sweep, vox, wall

HULL = {'spine': 'dark', 'deck': 'hull', 'strake': 'light', 'side': 'light', 'belly': 'dark',
        'nose': 'accent', 'stern': 'dark'}
BLADE = {'top': 'hull', 'side': 'light', 'belly': 'dark', 'end': 'accent'}
EDGE = {'top': 'light', 'side': 'accent', 'belly': 'dark', 'end': 'accent'}
BLACK = {'*': 'dark', 'end': 'accent'}
# A small hull's drive, read from behind: black with a crimson strake, the fire in black.
SMALL_DRIVE = {'*': 'dark', 'strake': 'light'}


def hull(s, x0, beam, crown, depth, lean, x1=.97):
    """The body: a low knife whose nose leans to starboard, away from the claw."""
    loft(s, 'hull', x0, x1,
         [(x0, vox(s, .4)), (x0+.10, beam*.5), (.55, beam), (x1, beam*.72)],
         [(x0, .004), (x0+.14, crown*.6), (.6, crown), (x1, crown*.7)],
         [(x0, -.004), (.5, -depth), (x1, -depth*.7)],
         HULL, 'blade', stripe=max(vox(s, .7), beam*.2),
         y=[(x0, lean), (x0+.22, lean*.35), (.5, 0), (x1, 0)])


def sickle(s, name, cx, rx, ry, a0, a1, width, thick, paint=BLADE, n=26, z=0.0):
    """A blade along an arc on the port side (angles from dead astern, negative to port),
    swelling to `width` a third of the way along and dying to a point at the tip."""
    pts = arc((cx, 0, z), rx, ry, a0, a1, n)
    w = lambda t: (max(vox(s, .45), width/2 * (.45 + .55*min(1, t/.3)) * (1 - max(0, (t-.3)/.7))**.8),
                   max(vox(s, .5), thick/2 * (1 - .55*t)))
    sweep(s, name, pts, w, paint, 6)


def back(s, cx, rx, ry, a0, a1, off, width, thick, n=30):
    """The blade's black back: a dark rib along its outer edge, so the sickle is red and black
    and its edge reads as an edge."""
    sickle(s, 'sickle back', cx, rx+off, ry+off, a0, a1, width, thick, BLACK, n=n)


def spikes(s, cx, rx, ry, angles, length, r):
    """Black spikes standing off the blade's outer edge, raked aft."""
    for a in angles:
        ca, sa = cos(a*pi/180), sin(a*pi/180)
        p = (cx + rx*ca, ry*sa, 0)
        sweep(s, 'spike', [p, (p[0] + length*.75, p[1] - length*.62, 0)], [(r, r), (vox(s, .35), vox(s, .35))],
              BLACK, 4)


def stub(s, x0, x1, y1, root, sweepback, thick):
    """The starboard stub: a short raked plank, and the drive pod on its tip."""
    sweep(s, 'stub', [(x0, 0, 0), (x0 + sweepback, y1, 0)], [(root, thick), (root*.6, thick*.8)], BLADE, 6)


def pod(s, x0, y, r, z=0.0):
    x1 = max(.985, 1-plug(s))
    loft(s, 'drive pod', x0, x1, [(x0, r*.3), (x0+.06, r), (x1, r*.9)], z+r*.9, z-r*.9,
         {'deck': 'dark', 'strake': 'hull', 'side': 'dark', 'belly': 'dark', 'nose': 'accent'}, 'round', y=y)
    exhaust(s, 1.0, y, z, r*.75, r*.7)


def fin(s, x0, x1, z0, h, y=0.0):
    """A raked black dorsal blade."""
    t = vox(s, .75)
    wall(s, 'fin', [(x0, z0), (x1, z0), (x1+.03, z0+h), (x1-.05, z0+h*.9)], y-t, y+t, BLACK)


def fighter(s):
    hull(s, .16, .07, .06, .04, .05, x1=.90)
    blob(s, 'canopy', (.42, .0, .05), (.09, .04, .035), 'glass')
    sickle(s, 'sickle', .50, .50, .30, -8, -158, .15, .08, n=18)
    stub(s, .58, .80, .30, .05, .22, .03)
    pod(s, .72, .275, .055)
    nacelle(s, 'drive', .66, 0, .005, .07, .055, SMALL_DRIVE, collar='dark')


def frigate(s):
    hull(s, .06, .058, .048, .034, .02)
    blob(s, 'canopy', (.33, .008, .038), (.06, .024, .022), 'glass')
    # The blade, an orange edge laid along its middle, and a short second hook inside it.
    sickle(s, 'sickle', .50, .505, .30, -8, -161, .10, .032, n=40)
    sickle(s, 'sickle edge', .50, .50, .295, -40, -150, .026, .042, EDGE, n=30)
    back(s, .50, .505, .30, -30, -140, .018, .024, .038)
    sickle(s, 'inner hook', .56, .30, .17, -25, -150, .04, .03, n=20)
    spikes(s, .50, .52, .315, (-58, -84, -110), .07, .013)
    stub(s, .52, .80, .335, .050, .26, .022)
    pod(s, .76, .332, .034)
    fin(s, .58, .80, .03, .085)
    exhaust(s, 1.0, 0, .004, .034, .03)


def cruiser(s):
    hull(s, .05, .058, .046, .034, .02)
    # A raised spine deck, so the side view is a blade with a hump, not a plank.
    loft(s, 'spine deck', .30, .90, [(.30, .004), (.42, .026), (.90, .020)],
         [(.30, .03), (.44, .058), (.90, .048)], .02,
         {'spine': 'accent', 'deck': 'dark', 'strake': 'light', 'side': 'dark', 'belly': 'dark'}, 'blade', stripe=.006)
    blob(s, 'canopy', (.30, .004, .046), (.04, .016, .016), 'glass')
    # The scimitar, its edge, and a second, smaller hook inside it.
    sickle(s, 'sickle', .50, .505, .29, -8, -162, .068, .028, n=56)
    sickle(s, 'sickle edge', .50, .50, .286, -45, -150, .018, .034, EDGE, n=40)
    back(s, .50, .505, .29, -28, -142, .020, .018, .032, n=44)
    sickle(s, 'second hook', .60, .28, .16, -20, -148, .028, .020, n=30)
    spikes(s, .50, .52, .302, (-50, -72, -94, -116), .06, .010)
    # The mantis arm, folded forward off the starboard bow: upper arm out, forearm back in.
    sweep(s, 'mantis arm', [(.40, .03, 0), (.30, .15, .01), (.24, .185, .012), (.17, .14, .006), (.10, .075, 0)],
          [(.016, .013), (.014, .011), (.018, .013), (.012, .010), (vox(s, .5), vox(s, .5))], BLADE, 6)
    blob(s, 'arm joint', (.245, .183, .012), .020, 'dark', sides=8)
    stub(s, .54, .78, .315, .034, .25, .016)
    pod(s, .77, .312, .026)
    pod(s, .80, .068, .03)
    fin(s, .62, .84, .045, .075)
    fin(s, .50, .60, .045, .04)
    exhaust(s, 1.0, 0, .004, .034, .03)


DECK = {'spine': 'accent', 'deck': 'dark', 'strake': 'light', 'side': 'dark', 'belly': 'dark'}
CARGO = {'top': 'dark', 'side': 'light', 'belly': 'dark', 'end': 'dark'}


def spine_deck(s, x0, x1, w, z0, z1, stripe=.006):
    """A raised deck along the back, so the side view is a blade with a hump, not a plank."""
    d = (x1-x0)*.2
    loft(s, 'spine deck', x0, x1, [(x0, .004), (x0+d, w), (x1, w*.77)],
         [(x0, z0), (x0+d*1.15, z1), (x1, z1*.83)], z0-.01, DECK, 'blade', stripe=stripe)


def mantis(s, x, y, k=1.0, r=.016):
    """A mantis arm folded forward off the starboard bow: upper arm out, forearm back in."""
    pts = [(x, y, 0), (x-.10*k, y+.12*k, .01), (x-.16*k, y+.155*k, .012), (x-.23*k, y+.11*k, .006),
           (x-.30*k, y+.045*k, 0)]
    sweep(s, 'mantis arm', pts, [(r, r*.8), (r*.88, r*.7), (r*1.1, r*.8), (r*.75, r*.62), (vox(s, .5), vox(s, .5))],
          BLADE, 6)
    blob(s, 'arm joint', pts[2], r*1.25, 'dark', sides=8)


def ram(s, x, r):
    """A black tooth on the nose (and deck on the keel for the spinal gun)."""
    blob(s, 'ram', (x, 0, 0), (r*2.8, r, r*.85), {'*': 'dark', 'top': 'accent'}, sides=8)


def shuttle(s):
    # A cleaver: the fighter's claw with a broader, shorter blade and a stubbier hull.
    hull(s, .14, .09, .07, .045, .04, x1=.90)
    blob(s, 'canopy', (.40, .0, .06), (.10, .05, .04), 'glass')
    sickle(s, 'sickle', .50, .50, .29, -12, -150, .19, .08, n=16)
    stub(s, .58, .80, .29, .06, .20, .03)
    pod(s, .73, .268, .048)
    nacelle(s, 'drive', .66, 0, .005, .075, .058, SMALL_DRIVE, collar='dark')


def transport(s):
    # The sickle round a fat hull, a black barb inside it.
    hull(s, .10, .075, .06, .04, .03, x1=.92)
    blob(s, 'canopy', (.36, .0, .055), (.08, .04, .035), 'glass')
    sickle(s, 'sickle', .50, .47, .30, -8, -158, .10, .042, n=22)
    sickle(s, 'inner hook', .62, .22, .15, -40, -140, .035, .035, BLACK, n=10)
    stub(s, .56, .80, .30, .05, .22, .028)
    pod(s, .75, .29, .045)
    nacelle(s, 'drive', .74, 0, .005, .055, .045, SMALL_DRIVE, collar='dark')


def freighter(s):
    # A smuggler: three pods of cargo slung in the crook of the blade.
    hull(s, .07, .066, .052, .040, .02)
    blob(s, 'canopy', (.32, .008, .04), (.07, .028, .026), 'glass')
    sickle(s, 'sickle', .50, .505, .30, -8, -160, .11, .036, n=32)
    for x in (.46, .66):
        blob(s, 'cargo', (x, -.15, 0), (.066, .052, .040), CARGO)
        blob(s, 'cargo band', (x, -.15, 0), (.014, .055, .043), 'accent')
        box(s, 'cargo spar', x-.012, x+.012, -.27, 0, -.008, .008, 'dark')
    stub(s, .54, .80, .305, .05, .25, .024)
    pod(s, .76, .30, .036)
    fin(s, .60, .80, .035, .085)
    exhaust(s, 1.0, 0, .004, .036, .032)


def destroyer(s):
    hull(s, .055, .058, .048, .034, .02)
    spine_deck(s, .34, .88, .022, .03, .054)
    blob(s, 'canopy', (.32, .008, .040), (.05, .020, .019), 'glass')
    sickle(s, 'sickle', .50, .505, .30, -8, -162, .088, .030, n=46)
    sickle(s, 'sickle edge', .50, .50, .295, -42, -150, .022, .040, EDGE, n=34)
    back(s, .50, .505, .30, -30, -140, .018, .022, .036)
    sickle(s, 'inner hook', .58, .29, .165, -22, -150, .036, .026, n=24)
    spikes(s, .50, .52, .315, (-52, -74, -96, -118), .065, .012)
    stub(s, .52, .80, .335, .046, .26, .020)
    pod(s, .76, .332, .032)
    pod(s, .80, .07, .028)
    fin(s, .60, .82, .045, .08)
    exhaust(s, 1.0, 0, .004, .034, .03)


def battlecruiser(s):
    # The scimitar with three hooks, a row of spikes, a mantis arm and a ram.
    hull(s, .02, .058, .046, .034, 0, x1=1-plug(s))
    ram(s, .05, .013)
    spine_deck(s, .28, .90, .028, .03, .058)
    spine_deck(s, .46, .80, .015, .054, .076, stripe=.004)
    blob(s, 'canopy', (.28, .0, .046), (.03, .013, .012), 'glass')
    sickle(s, 'sickle', .50, .505, .29, -8, -163, .066, .026, n=72)
    sickle(s, 'sickle edge', .50, .50, .286, -45, -152, .016, .032, EDGE, n=50)
    back(s, .50, .505, .29, -28, -142, .020, .016, .030, n=56)
    sickle(s, 'second hook', .60, .28, .16, -20, -148, .030, .020, n=36)
    sickle(s, 'third hook', .72, .15, .085, -15, -140, .018, .016, n=20)
    spikes(s, .50, .52, .302, (-44, -60, -76, -92, -108, -124), .06, .009)
    mantis(s, .40, .03, 1.0, .016)
    stub(s, .54, .78, .315, .034, .25, .016)
    pod(s, .77, .312, .026)
    pod(s, .80, .068, .028)
    fin(s, .62, .84, .050, .07)
    fin(s, .50, .60, .050, .04)
    fin(s, .70, .82, .0, .05, y=.068)
    exhaust(s, 1.0, 0, .004, .032, .028)


def carrier(s):
    # The blade is the flight deck: broad, a runway along it, bays let into its back.
    hull(s, .02, .060, .046, .034, 0, x1=1-plug(s))
    ram(s, .05, .011)
    spine_deck(s, .26, .90, .030, .03, .056)
    blob(s, 'canopy', (.26, .0, .046), (.024, .011, .010), 'glass')
    sickle(s, 'flight deck', .50, .50, .25, -6, -160, .125, .018, n=90)
    sickle(s, 'runway', .50, .50, .25, -30, -150, .012, .023, EDGE, n=60)
    for a in (-48, -66, -84, -102, -120):
        x, y = .50 + .50*cos(a*pi/180), .25*sin(a*pi/180) + .028
        bay(s, x-.020, x+.020, y, y+.030, .009)
    sickle(s, 'second deck', .62, .27, .14, -20, -150, .05, .016, n=40)
    spikes(s, .50, .515, .262, (-60, -90, -120), .035, .008)
    mantis(s, .38, .03, .85, .013)
    stub(s, .54, .78, .29, .034, .25, .014)
    pod(s, .77, .288, .024)
    pod(s, .80, .068, .026)
    fin(s, .62, .84, .048, .065)
    exhaust(s, 1.0, 0, .004, .030, .026)


def dreadnought(s):
    # The great scimitar: three hooks, two mantis arms, a tower on the spine.
    hull(s, .02, .060, .048, .036, 0, x1=1-plug(s))
    ram(s, .05, .011)
    spine_deck(s, .24, .92, .030, .03, .058)
    spine_deck(s, .40, .84, .018, .054, .076, stripe=.004)
    spine_deck(s, .54, .74, .009, .072, .090, stripe=.003)
    blob(s, 'canopy', (.25, .0, .046), (.02, .010, .008), 'glass')
    sickle(s, 'sickle', .50, .505, .285, -8, -163, .068, .024, n=120)
    sickle(s, 'sickle edge', .50, .50, .281, -45, -152, .015, .029, EDGE, n=80)
    back(s, .50, .505, .285, -28, -142, .020, .014, .027, n=90)
    sickle(s, 'second hook', .60, .29, .165, -20, -150, .030, .020, n=56)
    sickle(s, 'second edge', .60, .29, .165, -50, -140, .008, .024, EDGE, n=40)
    sickle(s, 'third hook', .72, .16, .09, -15, -142, .018, .014, n=30)
    spikes(s, .50, .52, .297, (-40, -54, -68, -82, -96, -110, -124), .055, .007)
    mantis(s, .38, .03, 1.0, .014)
    mantis(s, .58, .04, .55, .010)
    stub(s, .54, .78, .305, .032, .25, .014)
    pod(s, .77, .303, .026)
    pod(s, .80, .080, .028)
    pod(s, .64, .175, .022)
    fin(s, .64, .86, .052, .065)
    fin(s, .50, .60, .052, .035)
    fin(s, .72, .84, .0, .045, y=.080)
    exhaust(s, 1.0, 0, .004, .030, .026)

ALL = dict(fighter=fighter, shuttle=shuttle, transport=transport, freighter=freighter, frigate=frigate,
           destroyer=destroyer, cruiser=cruiser, battlecruiser=battlecruiser, carrier=carrier,
           dreadnought=dreadnought)


def build(s):
    ALL[s.cls](s)
