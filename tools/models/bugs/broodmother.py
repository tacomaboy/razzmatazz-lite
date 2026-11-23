"""The broodmother: the hive's queen, cruiser-sized. Great curved mandibles and a crown of eyes, an
armoured thorax, a vast egg-heavy abdomen veined with light, and four dark sockets on her back where
her gland sacs sit (the game seats its own sac models there: bugs.ts SAC_SEATS, so a burst one can go).
Two pairs of wings, broad but small for her bulk, and three pairs of heavy legs hanging below."""
from kit import bezier, blob, rod, sweep, vox
from parts import eyes, jaws, legs, ringed, segment, wing, PLATE, SHELL


def build(s, pose):
    jaws(s, .1, .0, .07, .15, .035, .035, z=-.01)
    jaws(s, .08, .03, .05, .09, .025, .02, z=-.035)
    segment(s, 'head', .04, .17, .12, .1)
    # The crown of eyes: a big pair, and smaller ones up over the brow.
    eyes(s, .09, .085, .035, (.035, .03, .03))
    eyes(s, .12, .05, .085, .02)
    eyes(s, .15, .075, .07, .018)
    segment(s, 'thorax', .13, .42, .2, .14, SHELL)
    # Armour over the thorax: a carapace with a pale rim.
    segment(s, 'carapace', .16, .4, .17, .07, PLATE, z=.1)
    ringed(s, 'abdomen', .36, 1.0, .3, .22, 7, z=-.01, full=.35, tip=.14, band='dark', duty=.12)
    # Veins glowing through the abdomen's sides and back.
    for y0, z0, y1, z1 in ((.12, .19, .08, .1), (.22, .12, .14, .04), (.27, .02, .17, -.06)):
        sweep(s, 'vein', bezier((.42, y0, z0), (.66, y0*1.2, z0*1.05), (.9, y1, z1), 9), vox(s, 1.1), 'engine', 5, mirror=True)
    # Her sacs' sockets (dark, wet) on her back.
    for x, y, z in ((.33, .11, .16), (.59, .17, .17)):
        blob(s, 'socket', (x, y, z), (.035, .035, .02), 'dark', mirror=True)
    # The ovipositor at her tail.
    rod(s, 'ovipositor', (.97, 0, -.03), (1.0, 0, -.06), .025, 'accent', sides=6, r1=.01)
    legs(s, [(.2, .13, .13, .2, .2), (.28, .3, .15, .22, .22), (.36, .45, .15, .2, .2)], .022)
    # (Rooted out on her flanks, clear of the sac sockets along her back.)
    wing(s, pose, (.2, .19, .1), .4, .18, .1, vein='accent')
    wing(s, pose, (.29, .21, .1), .34, .22, .09, vein='accent')
