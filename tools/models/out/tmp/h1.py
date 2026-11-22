p='tools/models/ships/v2/helios.py'
t=open(p).read()
def rep(a,b,n=1):
    global t
    assert t.count(a)>=1, a
    t=t.replace(a,b) if n==0 else t.replace(a,b,n)
rep("    exhaust(s, 1.0, y, z, r*.85, r*.8, mirror=True)\n", "    box(s, 'drive strut', x0+.05, x0+.09, 0, y, z-r*.5, z+r*.5, 'dark', mirror=True)\n    exhaust(s, 1.0, y, z, r*.95, r*.9, mirror=True)\n")
# sunburst fins stand on the keel line, not on the crown
rep("[(.87, .03), (.96, .03),","[(.87, 0), (.96, 0),")
rep("[(.88, .03), (.96, .03),","[(.88, 0), (.96, 0),")
rep("[(.90, .03), (.96, .03),","[(.90, 0), (.96, 0),")
rep("nave(s, .975, .050, .044, .032, peak=.5)","nave(s, .985, .050, .044, .032, peak=.5)")
rep("nave(s, .975, .046, .040, .030, peak=.5)","nave(s, .985, .046, .040, .030, peak=.5)")
rep("nave(s, .98, .048, .042, .030, peak=.48)","nave(s, .987, .048, .042, .030, peak=.48)")
# transport
rep("[(0, .05), (.5, .10), (1, .05)], .045, HALO, a0=-140, a1=140, n=28)","[(0, .045), (.5, .09), (1, .045)], .04, HALO, a0=-140, a1=140, n=28)")
rep("[(.52, .02), (.60, .05), (.84, .045)], .04, -.035,","[(.54, .02), (.60, .04), (.82, .036)], .034, -.03,")
rep("loft(s, 'reliquary', .52, .84,","loft(s, 'reliquary', .54, .82,")
# freighter
rep("    ring(s, 'halo', c, .30, .30, .042, .028, HALO, n=44)\n    ring(s, 'halo fire', c, .30, .30, .016, .038, 'accent', n=44)\n    rays(s, c, .04, .28, .28, (40, 90, 140), .012, 0, .014)",
    "    ring(s, 'halo', c, .29, .29, .040, .024, HALO, n=44)\n    rays(s, c, .04, .27, .27, (50, 130), .012, 0, .014)")
rep("[(x0, .02), (x0+.04, .046), (x0+.18, .04)], .036, -.032,","[(x0, .02), (x0+.04, .040), (x0+.16, .034)], .032, -.028,")
rep("loft(s, 'reliquary', x0, x0+.18,","loft(s, 'reliquary', x0, x0+.16,")
rep("y=sign*.118)","y=sign*.105)")
# destroyer
rep("    ring(s, 'crescent fire', c, .30, .31, [(0, .010), (.5, .024), (1, .010)], .032, 'accent', a0=-105, a1=105, n=34)\n    rays(s, c, .04, .285, .295, (45, 95, 131), .010, 0, .013)",
    "    ring(s, 'crescent fire', c, .30, .31, [(0, .010), (.5, .022), (1, .010)], .030, 'accent', a0=-80, a1=80, n=28)\n    rays(s, c, .04, .285, .295, (55, 131), .010, 0, .013)")
# battlecruiser
rep("    ring(s, 'inner halo', c, .135, .165, .013, .014, 'light', n=60)\n    rays(s, c, .03, .22, .265, (25, 62, 105, 150), .008, .004, .011)",
    "    rays(s, c, .03, .22, .265, (35, 90, 145), .008, .004, .011)")
rep("    ring(s, 'transept fire', (.33, 0, 0), .115, .185, [(0, .006), (.5, .016), (1, .006)], .022, 'accent', a0=-90, a1=90, n=30)\n","")
rep("pinnacle(s, x, .074 if x < .8 else .05, .008, .055)","pinnacle(s, x, .074 if x < .8 else .03, .008, .055)")
# carrier
rep("[(0, .030), (.5, .100), (1, .030)], .016, HALO,","[(0, .028), (.5, .096), (1, .028)], .012, HALO,")
rep("[(0, .004), (.5, .010), (1, .004)], .021, 'accent',","[(0, .004), (.5, .010), (1, .004)], .017, 'accent',")
rep("bay(s, x-.024, x+.024, y0, y0+.034, .008, mirror=True, inboard=True)","bay(s, x-.024, x+.024, y0, y0+.034, .006, mirror=True, inboard=True)")
rep("    for x in (.34, .44, .60, .76, .88):\n        pinnacle(s, x, .05, .006, .045)","    for x in (.34, .44, .60, .76):\n        pinnacle(s, x, .05, .006, .045)")
# dreadnought
rep("    lances(s, .135, .16, .40, .008)\n","")
rep("    ring(s, 'inner halo', c, .13, .165, .012, .012, 'light', n=90)\n    rays(s, c, .03, .205, .265, (22, 50, 78, 104, 130, 156), .0065, .004, .009)",
    "    ring(s, 'inner halo', c, .12, .15, .010, .012, 'light', n=80)\n    rays(s, c, .03, .205, .265, (30, 70, 110, 150), .0065, .004, .009)")
rep("ring(s, 'halo', c, .215, .275, .028, .016, HALO, n=140)","ring(s, 'halo', c, .215, .275, .024, .014, HALO, n=140)")
rep("ring(s, 'halo fire', c, .215, .275, .011, .022, 'accent', n=140)","ring(s, 'halo fire', c, .215, .275, .009, .019, 'accent', n=140)")
rep("pinnacle(s, x, .07 if .4 < x < .8 else .05, .006, .042)","pinnacle(s, x, .07 if .4 < x < .8 else .03, .006, .05)")
open(p,'w').write(t)
