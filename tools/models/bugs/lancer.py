"""The lancer: a dragonfly-shaped diver. A spear of a rostrum leads (it rams with it), a slim head and
thorax, a long segmented tail ending in a sting, and two pairs of long narrow wings that fold back
along the tail for the dive (the 'fold' pose)."""
from kit import rod
from parts import eyes, legs, ringed, segment, wing, PLATE


def build(s, pose):
    rod(s, 'rostrum', (.2, 0, 0), (0, 0, -.005), .04, 'accent', sides=6, r1=.006)
    segment(s, 'head', .16, .3, .085, .075)
    eyes(s, .22, .065, .03, (.045, .04, .04))
    segment(s, 'thorax', .27, .48, .11, .1, PLATE, z=.01)
    ringed(s, 'tail', .44, .97, .075, .065, 6, full=.15, tip=.3, duty=.25)
    rod(s, 'sting', (.96, 0, 0), (1.0, 0, -.025), .02, 'accent', sides=5, r1=.005)
    legs(s, [(.31, .3, .05, .08, .1), (.39, .41, .05, .08, .1)], .02)
    wing(s, pose, (.31, .05, .07), .56, .1, .085, vein='dark')
    wing(s, pose, (.4, .05, .065), .5, .14, .08, vein='dark')
