"""Dreyne art-deco liners: a slim teardrop with outriggers. Elegant, never wide.

A hull of revolution, fullest forward behind a round bulbous prow and drawn out to a fine tail
(the reverse of a dart), promenade decks stepping up in tiers, one tall tail fin, gold speed
lines down the flanks and engine pods carried clear of the hull on pylons."""
from kit import bay, blob, box, exhaust, loft, nacelle, plug, slab, vox, wall

# The small hulls' drive, read from behind: a burgundy bell banded in gold, gold round the fire.
BELL = {'deck': 'accent', 'strake': 'light', 'side': 'accent', 'belly': 'dark', 'nose': 'accent'}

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
    tail_fin(s, .58, .90, .02, .25, t=.045, paint='accent')
    slab(s, 'tailplane', [(.72, 0), (.79, .13), (.86, .13), (.88, 0)], -.012, .012, 'light', mirror=True)
    nacelle(s, 'drive', .74, 0, .0, .07, .055, BELL, 'light', collar='light', sides=10)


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


def funnels(s, xs, z0, h, t=.012):
    """Funnels raked aft, in the house colours."""
    for x in xs:
        wall(s, 'funnel', [(x, z0), (x+.045, z0), (x+.06, z0+h), (x+.02, z0+h)], -t, t, {'top': 'dark', 'side': 'accent'})


def lines(s, xs, n, y0, y1, step=.005):
    """Speed lines: gold bars lying along each flank."""
    for i, x in enumerate(xs):
        box(s, 'speed line', x, x+n, y0, y1-step*i, -.004, .005, 'light', mirror=True)


def casemates(s, xs, y, r):
    """Gun blisters down each flank: a burgundy dome and a short gold barrel run out abeam."""
    for x in xs:
        blob(s, 'casemate', (x, y, .004), (r*1.5, r, r), 'accent', sides=8, mirror=True)
        box(s, 'casemate gun', x-r*.25, x+r*.25, y, y+r*1.9, .0, r*.5, 'light', mirror=True)


def shuttle(s):
    # A launch: the teardrop with a long glazed cabin and twin fins in a V.
    hull(s, 1 - plug(s), .16, .06, .04, full=.30, prow=.55, waist=.55)
    blob(s, 'cabin', (.30, 0, .045), (.17, .09, .035), 'glass')
    tail_fin(s, .60, .87, .02, .24, y=.075, t=.035, mirror=True, paint='accent')
    nacelle(s, 'drive', .74, 0, .0, .07, .055, BELL, 'light', collar='light', sides=10)


def transport(s):
    # A small liner: one promenade, one tall fin, a pod on each tip of a gold tailplane.
    hull(s, 1 - plug(s), .125, .055, .04, full=.28, prow=.7, waist=.6)
    tier(s, .18, .60, .08, .04, .075)
    tail_fin(s, .62, .90, .03, .26, t=.03, paint='accent')
    slab(s, 'tailplane', [(.72, 0), (.78, .145), (.86, .145), (.88, 0)], -.01, .01, 'light', mirror=True)
    blob(s, 'pod', (.82, .145, 0), (.10, .035, .035), 'accent', mirror=True)
    exhaust(s, .94, .145, 0, .028, .026, mirror=True, case='light')
    nacelle(s, 'drive', .76, 0, .0, .06, .048, BELL, 'light', collar='light', sides=10)


def freighter(s):
    # A cargo liner: one long low hold with burgundy hatches where a liner has her promenades.
    hull(s, .965, .085, .052, .042, full=.26)
    prow(s, .036, .085)
    tier(s, .16, .70, .060, .040, .062)
    for x in (.27, .39, .51):
        box(s, 'hatch', x, x+.075, -.04, .04, .058, .068, 'accent', chamfer=vox(s, .4))
    blob(s, 'bridge', (.19, 0, .066), (.04, .035, .016), 'glass')
    tail_fin(s, .72, .95, .03, .16)
    outrigger(s, .60, .86, .152, .028, .68, -.004)
    exhaust(s, 1.0, 0, .008, .024, .022)


def destroyer(s):
    # A fast packet: two tiers, one funnel, two pairs of pods.
    hull(s, .97, .070, .048, .038, full=.22)
    prow(s, .032, .070)
    tier(s, .15, .60, .050, .036, .062)
    tier(s, .22, .44, .032, .060, .078)
    blob(s, 'bridge', (.20, 0, .064), (.034, .03, .012), 'glass')
    funnels(s, (.47,), .050, .06)
    tail_fin(s, .72, .95, .03, .15)
    outrigger(s, .52, .82, .165, .024, .62, -.004)
    outrigger(s, .72, .93, .10, .018, .80, .0)
    tail_fin(s, .66, .80, .006, .06, y=.165, mirror=True)
    lines(s, (.28, .40), .08, .052, .078)
    exhaust(s, 1.0, 0, .008, .022, .020)


def battlecruiser(s):
    # A liner of the line: three tiers, three funnels, casemates down each flank, three fins.
    hull(s, 1 - plug(s), .064, .042, .034, full=.22)
    prow(s, .030, .064)
    tier(s, .12, .70, .046, .030, .050)
    tier(s, .18, .58, .034, .048, .064)
    tier(s, .24, .44, .022, .062, .076)
    blob(s, 'bridge', (.165, 0, .052), (.03, .030, .010), 'glass')
    funnels(s, (.47, .55, .63), .040, .06, t=.010)
    casemates(s, (.20, .29, .38, .47), .058, .014)
    tail_fin(s, .76, .96, .025, .135)
    tail_fin(s, .80, .93, .015, .07, y=.03, mirror=True)
    outrigger(s, .48, .80, .168, .024, .58, -.004)
    outrigger(s, .68, .92, .102, .019, .76, .0)
    tail_fin(s, .62, .78, .004, .07, y=.168, mirror=True)
    lines(s, (.56, .66), .07, .040, .062)
    exhaust(s, 1.0, 0, .008, .020, .018)


def carrier(s):
    # A liner with a flight deck where her upper promenades were, and a hangar pod on each outrigger.
    hull(s, 1 - plug(s), .060, .038, .032, full=.22)
    prow(s, .028, .060)
    tier(s, .12, .76, .046, .028, .044)
    box(s, 'flight deck', .16, .74, -.036, .036, .042, .049, {'top': 'light', 'side': 'accent', 'end': 'accent'}, chamfer=vox(s, .8))
    for i in range(7):
        box(s, 'runway mark', .20 + i*.075, .235 + i*.075, -.004, .004, .048, .051, 'accent')
    box(s, 'island', .30, .40, .020, .040, .048, .072, {'top': 'hull', 'side': 'glass', 'end': 'hull'}, chamfer=vox(s, .8))
    wall(s, 'island funnel', [(.36, .07), (.39, .07), (.40, .10), (.375, .10)], .024, .036, {'top': 'dark', 'side': 'accent'})
    # The hangars: a long pod each side on two pylons, its mouth forward, bays in its back.
    outrigger(s, .28, .84, .163, .030, .40, -.002)
    box(s, 'pylon', .66, .66 + vox(s, 2.4), 0, .163, -.002 - vox(s, .7), -.002 + vox(s, .7), 'light', mirror=True)
    blob(s, 'hangar mouth', (.325, .163, -.002), (.03, .020, .018), 'glass', mirror=True)
    for x in (.42, .52, .62, .72):
        bay(s, x, x+.06, .143, .183, .028, mirror=True)
    tail_fin(s, .78, .96, .022, .13)
    tail_fin(s, .70, .83, .024, .06, y=.163, mirror=True)
    lines(s, (.50, .62), .08, .040, .058)
    exhaust(s, 1.0, 0, .006, .020, .018)


def dreadnought(s):
    # The grand liner: four tiers, four funnels, casemates, three pairs of pods, a great fin.
    hull(s, 1 - plug(s), .062, .042, .034, full=.20)
    prow(s, .028, .062)
    tier(s, .10, .74, .048, .030, .048)
    tier(s, .15, .64, .038, .046, .060)
    tier(s, .20, .52, .028, .058, .070)
    tier(s, .25, .40, .018, .068, .078)
    blob(s, 'bridge', (.14, 0, .050), (.026, .030, .009), 'glass')
    funnels(s, (.44, .51, .58, .65), .044, .055, t=.009)
    casemates(s, (.17, .24, .31, .38, .45, .52), .057, .012)
    tail_fin(s, .76, .965, .025, .145)
    tail_fin(s, .80, .93, .015, .075, y=.032, mirror=True)
    outrigger(s, .50, .82, .172, .022, .60, -.004)
    outrigger(s, .64, .90, .115, .019, .74, .0)
    outrigger(s, .80, .955, .066, .014, .86, .0)
    tail_fin(s, .64, .78, .004, .065, y=.172, mirror=True)
    tail_fin(s, .76, .87, .006, .045, y=.115, mirror=True)
    lines(s, (.58, .66), .06, .038, .058)
    exhaust(s, 1.0, 0, .008, .020, .018)

ALL = dict(fighter=fighter, shuttle=shuttle, transport=transport, freighter=freighter, frigate=frigate,
           destroyer=destroyer, cruiser=cruiser, battlecruiser=battlecruiser, carrier=carrier,
           dreadnought=dreadnought)


def build(s):
    ALL[s.cls](s)
