"""The skitter: a gnat the size of a fighter, the bugs' swarm. A big-eyed head with hooked jaws (its
bite), a round thorax, a short ringed abdomen and two pairs of glassy wings that beat fast."""
from parts import eyes, jaws, legs, ringed, segment, wing, PLATE


def build(s, pose):
    jaws(s, .1, 0, .06, .1, .035, .05, z=-.02)
    segment(s, 'head', .04, .22, .1, .085)
    eyes(s, .1, .075, .035, (.06, .045, .05))
    segment(s, 'thorax', .19, .47, .14, .11, PLATE, z=.01)
    ringed(s, 'abdomen', .42, .98, .13, .1, 3, z=-.005, full=.25, tip=.15)
    legs(s, [(.27, .2, .06, .14, .16), (.36, .38, .07, .15, .17)], .03)
    wing(s, pose, (.25, .07, .08), .42, .16, .12)
    wing(s, pose, (.35, .07, .07), .32, .24, .09)
