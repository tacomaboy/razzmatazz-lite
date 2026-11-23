"""Bug anatomy on the ships' shape kit (tools/models/ships/kit.py): segments, ringed abdomens, eyes,
jaws, legs and wings that take a pose.

Distances are fractions of the bug's length as in the kit: x runs from the jaws (0) to the tail (1),
y to starboard, z up. Wings stay inside the body's run of x in every pose, so every pose of a bug is
voxelized to the same length (build.py also gives the voxelizer the union of their bounds, so the
body does not shift when the wings go up).

Roles (liveries in build.py): hull the chitin, light its pale plates and belly, accent the bands and
jaws, dark the joints and sockets, glass the wing membranes, engine (emissive) the acid sacs and
glowing veins, glow (emissive) the eyes."""
from math import cos, radians, sin

from kit import bezier, blob, limb, rod, sweep, vox

SHELL = {'top': 'hull', 'side': 'hull', 'belly': 'light', 'end': 'dark'}
PLATE = {'top': 'light', 'side': 'hull', 'belly': 'dark', 'end': 'dark'}
JAW = {'top': 'accent', 'side': 'accent', 'belly': 'dark', 'end': 'accent'}
LEG = {'*': 'dark', 'end': 'accent'}

#: Wing angle above level (degrees) for each pose; 'fold' lies the wings back along the body (the lancer's dive).
POSE_ANGLE = {'up': 52, 'mid': 6, 'down': -34, 'fold': 12}
POSES = ('up', 'mid', 'down')


def segment(s, name, x0, x1, ry, rz, paint=SHELL, z=0.0, y=0.0, power=2.0, mirror=False):
    """A body segment: an ellipsoid from x0 to x1."""
    blob(s, name, ((x0+x1)/2, y, z), ((x1-x0)/2, ry, rz), paint, power=power, mirror=mirror)


def ringed(s, name, x0, x1, ry, rz, rings, z=0.0, full=.3, tip=.12, paint=SHELL, band='accent', duty=.3):
    """An abdomen or tail: fullest a third of the way back, tapering to `tip`, ringed in `band`."""
    n = max(10, rings*4)
    path, radii = [], []
    for i in range(n+1):
        t = i/n
        k = (t/full)**.5 if t < full else max(0.0, 1 - ((t-full)/(1-full))**1.6)**.5
        k = max(k, tip)
        path.append((x0 + (x1-x0)*t, 0, z))
        radii.append((ry*k, rz*k))
    step = (x1-x0)/rings

    def p(tag, x, k=0):
        return band if ((x-x0)/step) % 1 > 1-duty else paint.get(tag, 'hull')
    sweep(s, name, path, radii, p, 10)


def eyes(s, x, y, z, r):
    """A pair of compound eyes, lit."""
    blob(s, 'eye', (x, y, z), r, 'glow', sides=8, mirror=True)


def jaws(s, x_root, x_tip, y_root, y_out, y_tip, r, z=0.0):
    """Curved mandibles from the head, bowed out and closing toward their tips."""
    sweep(s, 'mandible', bezier((x_root, y_root, z), ((x_root+x_tip)/2, y_out, z), (x_tip, y_tip, z), 7),
          lambda t: max(vox(s, .6), r*(1 - .6*t)), JAW, 6, mirror=True)


def legs(s, pairs, r, paint=LEG):
    """Legs hanging from the thorax: (hip x, foot x, hip y, reach out, drop) for each pair, mirrored."""
    for hx, fx, y0, reach, drop in pairs:
        knee = ((hx+fx)/2, y0 + reach*.7, -drop*.15)
        limb(s, 'leg', (hx, y0, -drop*.1), knee, (fx, y0 + reach, -drop), max(r, vox(s, .55)), paint)


def wing(s, pose, root, span, back, chord, thick=None, paint='glass', vein=None, n=7):
    """A wing from `root` (mirrored to port), raised, level or lowered by the pose; folded back along
    the body for 'fold'. `back`: how far aft its tip sweeps; `chord`: its width at the root."""
    a = radians(POSE_ANGLE[pose])
    if pose == 'fold':
        tip = (root[0] + span*.9, root[1] + span*.12, root[2] + span*.1)
        mid = (root[0] + span*.45, root[1] + span*.16, root[2] + span*.08)
    else:
        tip = (root[0] + back, root[1] + span*cos(a), root[2] + span*sin(a))
        mid = (root[0] + back*.3, root[1] + span*.55*cos(a), root[2] + span*.55*sin(a) + span*.04)
    th = thick or vox(s, .9)
    path = bezier(root, mid, tip, n)
    # (Folded, the wings lie edge-on along the body: narrower.)
    if pose == 'fold':
        chord *= .55
    sweep(s, 'wing', path, lambda t: (max(vox(s, .8), chord*(1 - .6*t**2)), th), paint, 6, mirror=True)
    if vein:
        # The leading edge, a darker rib along the front of the membrane.
        lead = [(x - chord*.55*(1 - .6*(i/(n-1))**2), y, z + th*.2) for i, (x, y, z) in enumerate(path)]
        sweep(s, 'vein', lead, max(vox(s, .55), th*.7), vein, 5, mirror=True)
