COVER = {'top': 'hull', 'side': 'light', 'belly': 'dark'}
SEAM = {'top': 'dark', 'side': 'dark', 'belly': 'dark'}


def covers(s, x0, x1, y, ry, rz, bands, z=.006, body=None):
    """Wing covers either side of a dark seam, banded in gold, over the abdomen they hide."""
    m, half = (x0+x1)/2, (x1-x0)/2
    segment(s, 'abdomen', x0-.01, x1, body or (y+ry)*.86, rz*.85, SEAM, power=2.3)
    blob(s, 'wing cover', (m, y, z), (half, ry, rz), COVER, power=2.3, mirror=True)
    for i in range(bands):
        x = x0 + (x1-x0)*(i+1.2)/(bands+1.4)
        k = (1 - ((x-m)/half)**2)**.45
        blob(s, 'cover band', (x, y, z+rz*.1), (max(vox(s, .8), half*.055), ry*.93*k, rz*.97*k), 'accent', mirror=True)


def drives(s, y, z, r, x0=.93):
    """Twin drives under the tail."""
    rod(s, 'drive root', (x0, y, z), (max(.985, 1-plug(s)), y, z), r*1.1, 'dark', sides=6, mirror=True)
    exhaust(s, 1.0, y, z, r, r*.75, mirror=True, sides=6)


def horn(s, x0, x1, z0, z1, r, fork=0.0):
    """A horn on the keel, rising as it runs forward; `fork` splits its tip in two tines."""
    m = (x0+x1)/2
    sweep(s, 'horn', [(x0, 0, z0), (m, 0, z1), (x1+fork, 0, z1*.92)], [r, r*.8, r*.5 if fork else vox(s, .6)], GOLD, 6)
    if fork:
        sweep(s, 'horn tine', [(x1+fork*1.2, 0, z1*.92), (x1, fork*.9, z1*.9)], [r*.5, vox(s, .6)], GOLD, 6, mirror=True)


def shuttle(s):
    # A ladybird: a small head, a thorax, a round abdomen under domed, spotted wing covers.
    rod(s, 'mandible', (.10, .075, 0), (0, .06, 0), .028, GOLD, sides=4, mirror=True)
    segment(s, 'head', .06, .20, .085, .055)
    waist(s, .17, .27, .035)
    segment(s, 'thorax', .24, .42, .13, .065, PLATE)
    waist(s, .39, .48, .04)
    segment(s, 'abdomen', .44, .96, .16, .045, SEAM)
    blob(s, 'wing cover', (.70, .135, .02), (.25, .10, .06), COVER, mirror=True)
    blob(s, 'spot', (.62, .15, .06), (.05, .045, .03), 'accent', mirror=True)
    blob(s, 'spot', (.82, .11, .05), (.04, .035, .03), 'accent', mirror=True)
    exhaust(s, 1.0, 0, 0, .04, .04, sides=6)


def transport(s):
    # A scarab: a broad shield of a thorax, long wing covers split by a seam, short legs.
    rod(s, 'mandible', (.11, .085, 0), (0, .06, 0), .024, GOLD, sides=4, mirror=True)
    segment(s, 'head', .06, .19, .08, .05, power=2.4)
    waist(s, .17, .25, .032)
    segment(s, 'thorax', .22, .44, .15, .052, PLATE, power=2.6)
    waist(s, .42, .49, .045)
    segment(s, 'abdomen', .46, .97, .13, .04, SEAM)
    blob(s, 'wing cover', (.72, .098, .012), (.25, .066, .052), COVER, mirror=True)
    for x in (.62, .80):
        blob(s, 'cover band', (x, .098, .016), (.025, .06, .05), 'accent', mirror=True)
    legs(s, [(.28, .22, .14), (.40, .50, .13)], .026, .07, .03, lift=.0)
    exhaust(s, 1.0, 0, 0, .035, .035, sides=6)


def freighter(s):
    # A honeypot ant: a small head, a thin two-part thorax, a swollen ringed abdomen.
    mandibles(s, .07, 0, .03, .09, .025, .018)
    segment(s, 'head', .04, .18, .07, .045)
    eyes(s, .08, .05, .025, .02)
    waist(s, .16, .22, .022)
    segment(s, 'thorax', .20, .34, .06, .04, PLATE)
    waist(s, .32, .37, .022)
    segment(s, 'thorax', .35, .46, .05, .035, PLATE)
    waist(s, .44, .51, .02)
    abdomen(s, .48, .975, .15, .08, 5, full=.45)
    legs(s, [(.24, .14, .05), (.30, .30, .055), (.40, .50, .05)], .014, .12, .05)
    exhaust(s, 1.0, 0, 0, .03, .03, sides=6)


def destroyer(s):
    # A mantis: raptorial forelegs folded ahead of a wedge of a head, a long neck, a slender abdomen.
    sweep(s, 'foreleg', [(.30, .04, 0), (.20, .13, .012), (.11, .155, .016), (.04, .10, .010), (.0, .045, 0)],
          [.016, .014, .020, .013, vox(s, .55)], GOLD, 6, mirror=True)
    blob(s, 'foreleg joint', (.11, .155, .016), .022, 'dark', sides=8, mirror=True)
    segment(s, 'head', .08, .17, .056, .030, power=2.4)
    eyes(s, .105, .05, .020, .019)
    rod(s, 'neck', (.16, 0, 0), (.36, 0, 0), .018, {'*': 'hull', 'top': 'light', 'belly': 'dark'})
    segment(s, 'thorax', .33, .50, .062, .040, PLATE, z=.004)
    blob(s, 'thorax boss', (.41, 0, .034), (.05, .028, .018), 'accent')
    waist(s, .48, .545, .020)
    abdomen(s, .52, .975, .066, .042, 7, full=.3)
    wing(s, (.42, .04, .036), (.90, .13, .030), .042, .022, .008, n=9)
    legs(s, [(.37, .30, .05), (.46, .62, .05)], .012, .16, .04)
    exhaust(s, 1.0, 0, 0, .022, .022, sides=6)


def battlecruiser(s):
    # A hercules beetle: a long forked horn over the head, hooked side horns, a shield, six thick legs.
    horn(s, .17, .0, .022, .044, .017, fork=.03)
    mandibles(s, .13, .035, .04, .125, .05, .016, n=10)
    segment(s, 'head', .10, .225, .062, .032, power=2.6)
    eyes(s, .135, .056, .020, .011)
    waist(s, .205, .26, .030)
    segment(s, 'thorax', .235, .455, .128, .034, PLATE, z=.004, power=2.8)
    blob(s, 'thorax ridge', (.34, 0, .032), (.08, .04, .016), 'hull')
    for x in (.29, .40):
        blob(s, 'thorax boss', (x, .075, .030), (.022, .022, .012), 'accent', sides=8, mirror=True)
    waist(s, .435, .50, .034)
    covers(s, .485, .985, .062, .054, .032, 4)
    legs(s, [(.28, .19, .12), (.36, .40, .13), (.42, .60, .12)], .012, .125, .05)
    drives(s, .045, -.004, .022)


def carrier(s):
    # The hive queen: a long swollen abdomen, a honeycomb of brood cells across its back.
    mandibles(s, .07, 0, .03, .085, .025, .013, n=10)
    segment(s, 'head', .04, .15, .055, .030)
    eyes(s, .07, .04, .018, .010)
    waist(s, .135, .18, .022)
    segment(s, 'thorax', .165, .33, .085, .036, PLATE, power=2.4)
    blob(s, 'thorax boss', (.25, 0, .032), (.05, .03, .014), 'accent')
    waist(s, .315, .37, .026)
    segment(s, 'abdomen', .35, .975, .135, .042, SHELL, power=2.4)
    for x in (.42, .92):
        blob(s, 'abdomen ring', (x, 0, 0), (.008, .10 if x < .5 else .075, .034 if x < .5 else .026), 'accent')
    # The comb: a gold field, the cells dark mouths in it (the launch bays).
    cx, half, ry, rz = .665, .215, .098, .040
    blob(s, 'comb', (cx, 0, .012), (half, ry, rz), 'accent', power=2.6)
    for i in range(7):
        x = .485 + i*.058
        for j in range(4 if i % 2 else 3):
            y = (j - (1.5 if i % 2 else 1))*.05
            k = 1 - abs((x-cx)/half)**2.6 - abs(y/ry)**2.6
            if k > .12:
                blob(s, 'brood cell', (x, y, .012 + rz*k**(1/2.6)), (.021, .019, .006), 'dark', sides=6)
    wing(s, (.24, .05, .032), (.50, .215, .030), .034, .020, .006, n=7)
    legs(s, [(.19, .13, .08), (.25, .26, .085), (.30, .40, .08)], .009, .10, .04)
    drives(s, .05, -.004, .020)


def dreadnought(s):
    # The great stag: tined antlers and a horn between them, a bossed shield, banded wing covers.
    mandibles(s, .14, 0, .045, .17, .05, .019, n=14)
    sweep(s, 'antler tine', [(.075, .105, 0), (.085, .06, 0)], [.011, vox(s, .5)], GOLD, 6, mirror=True)
    sweep(s, 'antler tine', [(.035, .085, 0), (.05, .045, 0)], [.009, vox(s, .5)], GOLD, 6, mirror=True)
    horn(s, .18, .03, .020, .040, .014)
    segment(s, 'head', .11, .23, .064, .030, power=2.6)
    eyes(s, .14, .058, .018, .009)
    waist(s, .21, .262, .030)
    segment(s, 'thorax', .238, .455, .126, .032, PLATE, z=.004, power=2.8)
    blob(s, 'thorax ridge', (.345, 0, .030), (.085, .036, .015), 'hull')
    for x, y in ((.29, .07), (.345, .09), (.40, .07)):
        blob(s, 'thorax boss', (x, y, .028), (.016, .016, .010), 'accent', sides=8, mirror=True)
    waist(s, .435, .50, .034)
    covers(s, .485, .985, .060, .052, .030, 6)
    legs(s, [(.28, .19, .12), (.36, .40, .13), (.42, .60, .12)], .010, .13, .05)
    drives(s, .03, -.004, .017)
    drives(s, .075, -.004, .014, x0=.90)
