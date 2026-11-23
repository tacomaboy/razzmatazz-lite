"""The spitter: a bloated acid-bearer. A short head with a dripping proboscis at the bow (where its
globs come from), a thorax, and a swollen abdomen whose acid glands glow through the chitin; one
pair of broad, rounded wings."""
from kit import blob, rod
from parts import eyes, legs, ringed, segment, wing, PLATE


def build(s, pose):
    rod(s, 'proboscis', (.12, 0, -.02), (.005, 0, -.05), .045, 'accent', sides=6, r1=.025)
    blob(s, 'drip', (.02, 0, -.06), .03, 'engine', sides=6)
    segment(s, 'head', .06, .25, .12, .1)
    eyes(s, .13, .085, .045, (.05, .04, .045))
    segment(s, 'thorax', .21, .45, .15, .12, PLATE, z=.02)
    ringed(s, 'abdomen', .4, .99, .23, .2, 4, z=.01, full=.42, tip=.2, duty=.22)
    # Acid glands, lit, on its flanks and back.
    blob(s, 'gland', (.62, .18, .02), (.12, .07, .1), 'engine', mirror=True)
    blob(s, 'gland', (.74, 0, .17), (.1, .07, .065), 'engine')
    legs(s, [(.26, .2, .08, .14, .2), (.33, .34, .09, .16, .22), (.4, .48, .09, .14, .2)], .025)
    wing(s, pose, (.27, .08, .11), .55, .24, .2, vein='dark')
