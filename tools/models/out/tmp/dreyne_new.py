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
    tail_fin(s, .62, .90, .02, .17, y=.075, t=.03, mirror=True, paint='accent')
    exhaust(s, 1.0, 0, .0, .045, .035)


def transport(s):
    # A small liner: one promenade, one tall fin, a pod on each tip of a gold tailplane.
    hull(s, 1 - plug(s), .125, .055, .04, full=.28, prow=.7, waist=.6)
    tier(s, .18, .60, .08, .04, .075)
    tail_fin(s, .64, .92, .03, .19, t=.025, paint='accent')
    slab(s, 'tailplane', [(.72, 0), (.78, .16), (.86, .16), (.88, 0)], -.01, .01, 'light', mirror=True)
    blob(s, 'pod', (.82, .16, 0), (.09, .035, .03), 'accent', mirror=True)
    exhaust(s, .93, .16, 0, .025, .022, mirror=True)
    exhaust(s, 1.0, 0, .0, .04, .032)


def freighter(s):
    # A cargo liner: one long low hold with burgundy hatches where a liner has her promenades.
    hull(s, .965, .085, .052, .042, full=.26)
    prow(s, .036, .085)
    tier(s, .16, .70, .060, .040, .062)
    for x in (.27, .39, .51):
        box(s, 'hatch', x, x+.075, -.04, .04, .058, .068, 'accent', chamfer=vox(s, .4))
    blob(s, 'bridge', (.19, 0, .066), (.04, .035, .016), 'glass')
    tail_fin(s, .72, .95, .03, .16)
    outrigger(s, .60, .86, .165, .028, .68, -.004)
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
    outrigger(s, .42, .74, .172, .022, .52, -.004)
    outrigger(s, .60, .88, .115, .019, .70, .0)
    outrigger(s, .78, .95, .066, .014, .84, .0)
    tail_fin(s, .58, .72, .004, .065, y=.172, mirror=True)
    tail_fin(s, .74, .86, .006, .045, y=.115, mirror=True)
    lines(s, (.58, .66), .06, .038, .058)
    exhaust(s, 1.0, 0, .008, .020, .018)
