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
    hull(s, .14, .09, .07, .045, .04)
    blob(s, 'canopy', (.40, .0, .06), (.10, .05, .04), 'glass')
    sickle(s, 'sickle', .50, .50, .29, -12, -150, .19, .08, n=16)
    stub(s, .58, .80, .29, .06, .20, .03)
    pod(s, .74, .268, .045)
    exhaust(s, 1.0, 0, 0, .05, .04)


def transport(s):
    # The sickle with a second hook inside it, round a fat hull.
    hull(s, .10, .085, .065, .045, .03)
    blob(s, 'canopy', (.36, .0, .055), (.08, .04, .035), 'glass')
    sickle(s, 'sickle', .50, .50, .30, -8, -158, .13, .06, n=22)
    sickle(s, 'inner hook', .60, .27, .17, -25, -150, .07, .05, n=14)
    stub(s, .56, .80, .30, .05, .22, .028)
    pod(s, .75, .29, .042)
    exhaust(s, 1.0, 0, 0, .045, .04)


def freighter(s):
    # A smuggler: three pods of cargo slung in the crook of the blade.
    hull(s, .07, .066, .052, .040, .02)
    blob(s, 'canopy', (.32, .008, .04), (.07, .028, .026), 'glass')
    sickle(s, 'sickle', .50, .505, .30, -8, -160, .11, .036, n=32)
    back(s, .50, .505, .30, -30, -140, .02, .028, .042, n=24)
    for x in (.42, .58, .74):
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
    pod(s, .84, -.062, .020)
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
    pod(s, .80, .070, .028)
    pod(s, .84, -.062, .020)
    fin(s, .64, .86, .052, .065)
    fin(s, .50, .60, .052, .035)
    fin(s, .72, .84, .0, .045, y=.070)
    exhaust(s, 1.0, 0, .004, .030, .026)
