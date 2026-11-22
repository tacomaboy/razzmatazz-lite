"""Dreyne art-deco liners: a slim teardrop with outriggers. Elegant, never wide.

A hull of revolution, fullest forward behind a round bulbous prow and drawn out to a fine tail
(the reverse of a dart), promenade decks stepping up in tiers, one tall tail fin, gold speed
lines down the flanks and engine pods carried clear of the hull on pylons."""
from kit import blob, box, exhaust, loft, plug, slab, vox, wall

CREAM = {'spine': 'light', 'deck': 'hull', 'strake': 'light', 'side': 'hull', 'belly': 'accent',
         'nose': 'light', 'stern': 'dark'}
TIER = {'spine': 'light', 'deck': 'hull', 'strake': 'glass', 'side': 'glass', 'belly': 'hull', 'nose': 'hull', 'stern': 'hull'}
POD = {'spine': 'light', 'deck': 'accent', 'strake': 'light', 'side': 'accent', 'belly': 'dark', 'nose': 'light'}
FIN = {'top': 'light', 'side': 'accent'}


def hull(s, x1, beam, crown, depth, full=.24, prow=1.0, waist=.80):
    """The teardrop: a round prow (`prow` < 1 draws it finer), fullest at `full`, tapering all the
    way to the tail (`waist` is how much of the beam is left just aft of amidships)."""
    loft(s, 'hull', 0, x1,
         [(0, beam*.36*prow), (.022, beam*.62*prow), (.07, beam*.86*prow), (full, beam), (.55, beam*waist), (x1, beam*.30)],
         [(0, crown*.2), (.03, crown*.6), (full, crown), (.6, crown*.85), (x1, crown*.35)],
         [(0, -depth*.2), (.03, -depth*.6), (full, -depth), (x1, -depth*.25)],
         CREAM, 'round', stripe=max(vox(s, .6), beam*.14))


def prow(s, r, beam):
    """The gilded prow: a gold bulb over the whole nose and a burgundy collar behind it, so the
    round bow reads from above by its colour as well as its shape."""
    blob(s, 'prow bulb', (r*.95, 0, 0), (r, beam*.72, r*.9), 'light', sides=10)
    blob(s, 'prow collar', (r*2.1, 0, 0), (vox(s, 1.1), beam*.93, beam*.66), 'accent', sides=10)


def tier(s, x0, x1, w, z0, z1):
    """A promenade deck: a glazed band with a cream roof, rounded at both ends."""
    loft(s, 'promenade', x0, x1, [(x0, w*.35), (x0+(x1-x0)*.12, w), (x0+(x1-x0)*.8, w*.92), (x1, w*.4)],
         z1, z0, TIER, 'plate', stripe=max(vox(s, .6), w*.3))


def tail_fin(s, x0, x1, z0, h, y=0.0, t=None, mirror=False, paint=FIN):
    """A tall swept fin, burgundy with a gold leading edge."""
    t = t or vox(s, .75)
    wall(s, 'tail fin', [(x0, z0), (x1, z0), (x1+.012, z0+h), (x1-.06, z0+h)], y-t, y+t, paint, mirror=mirror)


def outrigger(s, x0, x1, y, r, pylon_x, z=0.0):
    """An engine pod on a pylon (mirrored)."""
    loft(s, 'outrigger pod', x0, x1, [(x0, r*.3), (x0+(x1-x0)*.25, r), (x1, r*.8)], z+r, z-r, POD, 'round',
         y=y, mirror=True, stripe=max(vox(s, .5), r*.3))
    box(s, 'pylon', pylon_x, pylon_x+vox(s, 2.4), 0, y, z-vox(s, .7), z+vox(s, .7), 'light', mirror=True)
    exhaust(s, x1+vox(s, .9), y, z, r*.66, r*.66, mirror=True)


def fighter(s):
    # A sports yacht: at this size the teardrop is the whole ship (pods on pylons closed up into
    # a block at the tail and made her a stick). A fat round bow drawn out to a fine tail, one
    # tall fin, and a gold tailplane where a liner carries her outriggers.
    hull(s, 1 - plug(s), .17, .06, .04, full=.32, prow=.5, waist=.5)
    blob(s, 'canopy', (.26, 0, .05), (.11, .07, .035), 'glass')
    tail_fin(s, .60, .92, .02, .20, t=.035, paint='accent')
    slab(s, 'tailplane', [(.76, 0), (.83, .12), (.90, .12), (.90, 0)], -.012, .012, 'light', mirror=True)
    exhaust(s, 1.0, 0, .0, .045, .035)


def frigate(s):
    hull(s, .965, .074, .05, .04)
    prow(s, .034, .074)
    tier(s, .16, .62, .052, .04, .068)
    tier(s, .24, .50, .034, .066, .086)
    blob(s, 'bridge', (.21, 0, .07), (.035, .03, .014), 'glass')
    tail_fin(s, .70, .95, .03, .15)
    outrigger(s, .56, .86, .165, .026, .66, -.004)
    tail_fin(s, .70, .85, .006, .06, y=.165, mirror=True)
    # Speed lines: three gold bars lying along each flank.
    for i, x in enumerate((.30, .42, .54)):
        box(s, 'speed line', x, x+.09, .06, .086-.006*i, -.004, .006, 'light', mirror=True)
    exhaust(s, 1.0, 0, .008, .022, .02)


def cruiser(s):
    hull(s, .985, .064, .042, .034, full=.22)
    prow(s, .030, .064)
    # Three tiers of promenade, each shorter, and a bridge at the head of the top one.
    tier(s, .12, .68, .046, .030, .050)
    tier(s, .18, .56, .034, .048, .064)
    tier(s, .25, .44, .022, .062, .076)
    blob(s, 'bridge', (.165, 0, .052), (.03, .030, .010), 'glass')
    # Twin funnels raked aft, in the house colours.
    for x in (.50, .60):
        wall(s, 'funnel', [(x, .040), (x+.045, .040), (x+.06, .10), (x+.02, .10)], -.012, .012,
             {'top': 'dark', 'side': 'accent'})
    tail_fin(s, .74, .96, .025, .135)
    outrigger(s, .50, .82, .165, .024, .60, -.004)
    outrigger(s, .70, .93, .095, .018, .78, .0)
    tail_fin(s, .64, .80, .004, .07, y=.165, mirror=True)
    for i, x in enumerate((.26, .36, .46)):
        box(s, 'speed line', x, x+.075, .048, .072-.005*i, -.004, .005, 'light', mirror=True)
    exhaust(s, 1.0, 0, .008, .020, .018)


def build(s):
    {'fighter': fighter, 'frigate': frigate, 'cruiser': cruiser}[s.cls](s)
