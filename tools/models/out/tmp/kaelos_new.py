def core(s, c, r, h):
    """The memory stone and the pale shell round its waist."""
    bipyramid(s, 'core', c, r, h)
    bipyramid(s, 'core shell', c, r*1.4, h*.32, ('light', 'hull', 'accent'))


def bar(s, x0, x1, r, y=0.0, paint=DEEP, mirror=False):
    """A hexagonal prism lying along the keel."""
    sweep(s, 'prism', [(x0, y, 0), (x0+r*.6, y, 0), (x1-r*.6, y, 0), (x1, y, 0)], [r*.6, r, r, r*.7], paint, 6,
          mirror=mirror)


def shuttle(s):
    # A cross: a fat core, the bow shard, stubby side shards and two raked aft.
    c = (.50, 0, 0)
    bipyramid(s, 'core', c, .13, .13)
    ray(s, c, 0, .50, .07, tip=.6)
    ray(s, c, 80, .24, .06, tip=.5)
    ray(s, c, 138, .30, .045, tip=.5)
    spire(s, (.58, 0, 0), .06, .15, .045)
    spire(s, c, .03, -.11, .04)
    drive(s, .54, 0, .06)


def transport(s):
    # A long hexagonal bar, the core at its middle, its bow end drawn out to a point.
    c = (.50, 0, 0)
    bar(s, .44, .86, .058)
    bipyramid(s, 'core', c, .105, .115)
    ray(s, c, 0, .50, .06, tip=.55)
    ray(s, c, 58, .30, .042, tip=.5)
    ray(s, (.68, 0, 0), 118, .25, .036, tip=.5)
    spire(s, (.62, 0, 0), .06, .14, .036)
    spire(s, c, .03, -.10, .034)
    drive(s, .72, 0, .05)


def freighter(s):
    # A geode: stubby prisms of cargo clustered round the after keel, behind a small star.
    c = (.42, 0, 0)
    core(s, c, .07, .085)
    ray(s, c, 0, .42, .04, tip=.55)
    ray(s, c, 55, .28, .026, start=.03)
    bar(s, .44, .86, .034)
    for x, a, n, r in ((.60, 90, .19, .044), (.75, 100, .15, .038)):
        ray(s, (x, 0, 0), a, n, r, paint=DEEP, tip=.3)
    spire(s, (.58, 0, 0), .03, .12, .040)
    spire(s, (.73, 0, 0), .03, .095, .034, DEEP)
    spire(s, (.66, 0, 0), 0, -.105, .040)
    drive(s, .80, 0, .034)
    drive(s, .82, .03, .020, mirror=True, splay=.06)


def destroyer(s):
    # The frigate's star with a trident bow: a tine either side of the leading shard.
    c = (.47, 0, 0)
    core(s, c, .066, .08)
    ray(s, c, 0, .47, .032, tip=.55)
    ray(s, c, 16, .35, .017, start=.06)
    ray(s, c, 60, .33, .025, start=.03)
    ray(s, (.365, .15, 0), 100, .09, .012, lift=.01)
    ray(s, c, 90, .22, .020, lift=-.03, start=.03, paint=DEEP)
    ray(s, c, 122, .31, .023, start=.03)
    ray(s, c, 150, .24, .017, lift=.03, start=.05, paint=DEEP)
    spire(s, (.55, 0, 0), .07, .135, .025)
    spire(s, (.40, 0, 0), -.07, .09, .019, DEEP)
    spire(s, c, .03, -.105, .023)
    spire(s, (.59, 0, 0), .06, -.07, .017, DEEP)
    drive(s, .50, 0, .030)
    drive(s, .53, .030, .020, mirror=True, splay=.08)


def battlecruiser(s):
    # A lance cluster: the trident, a second pair of forward shards, satellites fore and aft.
    c = (.48, 0, 0)
    core(s, c, .055, .07)
    ray(s, c, 0, .48, .030, tip=.5)
    ray(s, c, 14, .40, .015, start=.06)
    ray(s, c, 30, .30, .014, lift=.025, start=.05)
    ray(s, c, 42, .22, .012, lift=-.02, start=.05, paint=DEEP)
    ray(s, c, 62, .33, .022, start=.03)
    ray(s, (.385, .16, 0), 100, .10, .012, lift=.01)
    ray(s, c, 90, .24, .018, lift=.03, start=.03, paint=DEEP)
    ray(s, c, 120, .31, .020, start=.03)
    ray(s, (.60, .18, 0), 78, .10, .012, lift=-.01, paint=DEEP)
    ray(s, c, 148, .26, .016, lift=-.02, start=.05, paint=DEEP)
    spire(s, (.555, 0, 0), .07, .11, .022)
    spire(s, (.63, 0, 0), .08, .075, .015, DEEP)
    spire(s, (.41, 0, 0), -.07, .085, .017)
    spire(s, c, .03, -.095, .020)
    spire(s, (.61, 0, 0), .06, -.065, .015, DEEP)
    satellite(s, (.20, .185, 0), .020, .040, (.307, .10, 0))
    satellite(s, (.80, .20, 0), .018, .034, (.65, .106, 0))
    drive(s, .50, 0, .026)
    drive(s, .54, .028, .016, mirror=True, splay=.075)


def carrier(s):
    # A tuning crystal: a great prism either side of the keel, bays cut into their backs, each
    # held to the core by bridges of light.
    c = (.46, 0, 0)
    core(s, c, .05, .065)
    ray(s, c, 0, .46, .028, tip=.5)
    y = .15
    sweep(s, 'hangar prism', [(.17, y, 0), (.27, y, 0), (.74, y, 0), (.80, y, 0)], [vox(s, .4), .046, .046, .030],
          ICE, 6, mirror=True)
    for x in (.36, .46, .56):
        rod(s, 'light bridge', (x, .02, 0), (x, y-.03, 0), vox(s, 1.4), 'glow', sides=4, mirror=True)
    for x in (.30, .40, .50, .60, .70):
        bay(s, x, x+.062, y-.028, y+.028, .046, mirror=True)
    ray(s, c, 60, .30, .018, lift=.03, start=.04, paint=DEEP)
    ray(s, c, 122, .30, .018, lift=-.02, start=.04, paint=DEEP)
    shard(s, 'spire', (.48, y, .03), (.53, y+.02, .12), .016, ICE, tip=.5, mirror=True)
    shard(s, 'spire', (.62, y, -.03), (.66, y+.02, -.10), .014, DEEP, tip=.5, mirror=True)
    spire(s, (.53, 0, 0), .06, .10, .020)
    spire(s, (.40, 0, 0), -.06, .075, .015, DEEP)
    spire(s, c, .03, -.09, .018)
    satellite(s, (.12, .10, 0), .016, .030, (.215, .15, 0))
    satellite(s, (.86, .235, 0), .014, .026, (.76, .17, 0))
    drive(s, .50, 0, .024)
    drive(s, .76, y, .022, mirror=True)


def dreadnought(s):
    # The great geode: a trident and a second pair of tines, eight arms with buds, six satellites.
    c = (.48, 0, 0)
    core(s, c, .055, .07)
    bipyramid(s, 'second stone', (.60, 0, .01), .03, .045)
    ray(s, c, 0, .48, .030, tip=.5)
    ray(s, c, 12, .42, .014, start=.06)
    ray(s, c, 24, .34, .013, lift=.02, start=.05)
    ray(s, c, 40, .25, .012, lift=-.02, start=.05, paint=DEEP)
    ray(s, c, 62, .33, .022, start=.03)
    ray(s, (.40, .15, 0), 100, .09, .011, lift=.01)
    ray(s, (.36, .22, 0), 30, .08, .010, lift=-.01, paint=DEEP)
    ray(s, c, 90, .25, .018, lift=.03, start=.03, paint=DEEP)
    ray(s, (.48, .16, 0), 50, .08, .010, lift=.01)
    ray(s, c, 118, .31, .020, start=.03)
    ray(s, (.59, .18, 0), 78, .09, .011, lift=-.01, paint=DEEP)
    ray(s, c, 140, .27, .016, lift=-.02, start=.05, paint=DEEP)
    ray(s, c, 158, .22, .014, lift=.02, start=.05)
    spire(s, (.555, 0, 0), .07, .105, .022)
    spire(s, (.64, 0, 0), .08, .075, .015, DEEP)
    spire(s, (.41, 0, 0), -.07, .085, .017)
    spire(s, (.34, 0, 0), -.05, .05, .012, DEEP)
    spire(s, c, .03, -.09, .020)
    spire(s, (.61, 0, 0), .06, -.065, .015, DEEP)
    spire(s, (.40, 0, 0), -.05, -.05, .012, DEEP)
    satellite(s, (.19, .17, 0), .018, .036, (.294, .11, 0))
    satellite(s, (.48, .30, 0), .014, .028, (.48, .22, 0))
    satellite(s, (.80, .19, 0), .016, .032, (.68, .135, 0))
    drive(s, .50, 0, .026)
    drive(s, .54, .028, .016, mirror=True, splay=.07)
    drive(s, .62, .02, .012, mirror=True, splay=.13)
