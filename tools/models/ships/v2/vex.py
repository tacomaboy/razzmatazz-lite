"""Vex ambushers: a sickle. Nothing about a Vex hull mirrors.

The port flank carries one long blade that leaves the stern quarter, swings wide and curls
forward past the bow like a claw: its tip is the long prong of the jaw. The hull's own nose,
set back and a little to starboard, is the short prong. Starboard has only a short plank raked
aft to the drive pod. The blade has a black back, and black spikes rake aft from it.

The game pivots a ship on the middle of its bounding box, so the hull runs down that middle
(the stub reaches as far to starboard as the blade does to port): the difference is in area."""
from math import cos, pi, sin

from kit import arc, blob, exhaust, loft, sweep, vox, wall

HULL = {'spine': 'dark', 'deck': 'hull', 'strake': 'light', 'side': 'light', 'belly': 'dark',
        'nose': 'accent', 'stern': 'dark'}
BLADE = {'top': 'hull', 'side': 'light', 'belly': 'dark', 'end': 'accent'}
EDGE = {'top': 'light', 'side': 'accent', 'belly': 'dark', 'end': 'accent'}
BLACK = {'*': 'dark', 'end': 'accent'}


def hull(s, x0, beam, crown, depth, lean):
    """The body: a low knife whose nose leans to starboard, away from the claw."""
    loft(s, 'hull', x0, .97,
         [(x0, vox(s, .4)), (x0+.10, beam*.5), (.55, beam), (.97, beam*.72)],
         [(x0, .004), (x0+.14, crown*.6), (.6, crown), (.97, crown*.7)],
         [(x0, -.004), (.5, -depth), (.97, -depth*.7)],
         HULL, 'blade', stripe=max(vox(s, .7), beam*.2),
         y=[(x0, lean), (x0+.22, lean*.35), (.5, 0), (.97, 0)])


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
    loft(s, 'drive pod', x0, .985, [(x0, r*.3), (x0+.06, r), (.985, r*.9)], z+r*.9, z-r*.9,
         {'deck': 'dark', 'strake': 'hull', 'side': 'dark', 'belly': 'dark', 'nose': 'accent'}, 'round', y=y)
    exhaust(s, 1.0, y, z, r*.75, r*.7)


def fin(s, x0, x1, z0, h, y=0.0):
    """A raked black dorsal blade."""
    t = vox(s, .75)
    wall(s, 'fin', [(x0, z0), (x1, z0), (x1+.03, z0+h), (x1-.05, z0+h*.9)], y-t, y+t, BLACK)


def fighter(s):
    hull(s, .16, .07, .06, .04, .05)
    blob(s, 'canopy', (.42, .0, .05), (.09, .04, .035), 'glass')
    sickle(s, 'sickle', .50, .50, .30, -8, -158, .15, .08, n=18)
    stub(s, .58, .80, .30, .05, .22, .03)
    pod(s, .74, .275, .04)
    exhaust(s, 1.0, 0, 0, .045, .04)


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


def build(s):
    {'fighter': fighter, 'frigate': frigate, 'cruiser': cruiser}[s.cls](s)
