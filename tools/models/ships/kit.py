"""Shape kit for the fleet redesign (REDESIGN.md): one vocabulary of parts per race, instead of
one lofted dart for everybody.

Distances are fractions of hull length: x runs bow (0) to stern (1), y to starboard, z up. Every
part is a closed mesh, so the voxelizer fills it solid; parts may overlap freely. Keep anything
that must read at least ~1.5 voxels thick at the class's length (`vox(s, n)` is n voxels).

  sweep     a cross-section carried along any 3D path, with radii that change along it: the
            workhorse behind rods, shards, rings, crescents, tentacles, legs, hooks and booms
  loft      a hull body from cross-sections along x (round, lens, plate, hex, blade, box)
  blob      an ellipsoid or superellipsoid (pressure spheres, insect segments, eyes, sacs)
  box       a chamfered box (pontoons, engine blocks, modules, containers); banded, a striped one
  slab/wall a flat polygon extruded up (deck plates) or sideways (fins, jaws seen from the side)
  ring      a circle or arc in plan whose width varies with angle: halos and crescents
  shard     a pointed hexagonal prism at any angle; bipyramid, a crystal core
  truss     a girder that draws as open bays where the class is long enough, banded where not
  limb      a jointed leg; tendril, a curling tapered tube
  bay       a launch bay seen from above: a dark mouth in a deck with a lit sill (carriers)
  exhaust   the glowing outlet the game reads as an engine (must face aft with nothing behind it)
  rng       a seeded random source per ship, so a rebuild gives the same wreck (Morvak)
"""
import random
import zlib
from bisect import bisect_right
from math import cos, pi, sin, sqrt


def vox(s, n=1.0):
    """n voxels, as a fraction of this ship's length."""
    return n / s.length


def rng(s, salt=''):
    return random.Random(zlib.crc32(f'{s.race}_{s.cls}_{salt}'.encode()))


# ---------------------------------------------------------------------------------------------
# Curves through (x, value) control points: smooth (monotone cubic, no overshoot) or linear.
# ---------------------------------------------------------------------------------------------

def curve(points, linear=False):
    pts = sorted(points)
    xs = [p[0] for p in pts]
    vs = [p[1] for p in pts]
    n = len(xs)
    if n == 1:
        return lambda x: vs[0]
    d = [(vs[i+1]-vs[i])/max(1e-9, xs[i+1]-xs[i]) for i in range(n-1)]
    m = [d[0]] + [0 if d[i-1]*d[i] <= 0 else (d[i-1]+d[i])/2 for i in range(1, n-1)] + [d[-1]]
    for i in range(n-1):
        if d[i] == 0:
            m[i] = m[i+1] = 0
            continue
        a, b = m[i]/d[i], m[i+1]/d[i]
        t = a*a + b*b
        if t > 9:
            k = 3/t**.5
            m[i], m[i+1] = k*a*d[i], k*b*d[i]

    def f(x):
        if x <= xs[0]:
            return vs[0]
        if x >= xs[-1]:
            return vs[-1]
        i = min(n-2, bisect_right(xs, x)-1)
        h = xs[i+1]-xs[i]
        t = (x-xs[i])/h
        if linear:
            return vs[i] + (vs[i+1]-vs[i])*t
        t2, t3 = t*t, t*t*t
        return ((2*t3-3*t2+1)*vs[i] + (t3-2*t2+t)*h*m[i] + (-2*t3+3*t2)*vs[i+1] + (t3-t2)*h*m[i+1])
    return f


def fn(v, linear=False):
    if callable(v):
        return v
    if isinstance(v, (list, tuple)):
        return curve(v, linear)
    return lambda x: v


# ---------------------------------------------------------------------------------------------
# Paint: a role ('hull'), a {tag: role} dict with '*' as the default, a list of roles cycled
# round the faces (crystal facets), or a callable(tag, x, k). `bands` repaints spans of x.
# ---------------------------------------------------------------------------------------------

def painter(paint):
    if callable(paint):
        return paint
    if isinstance(paint, str):
        return lambda tag, x, k=0: paint
    if isinstance(paint, (list, tuple)):
        return lambda tag, x, k=0: paint[k % len(paint)]
    return lambda tag, x, k=0: paint.get(tag) or paint.get('*') or 'hull'


def bands(base, *spans):
    """bands('hull', (x0, x1, 'accent'), (x0, x1, {'top': 'dark'})): later spans win."""
    first = painter(base)
    rules = [(a, b, p if isinstance(p, dict) else painter(p)) for a, b, p in spans]

    def f(tag, x, k=0):
        for a, b, p in reversed(rules):
            if a <= x <= b:
                if isinstance(p, dict):
                    role = p.get(tag) or p.get('*')
                    if role:
                        return role
                else:
                    return p(tag, x, k)
        return first(tag, x, k)
    return f


def stripes(base, other, x0, x1, n, duty=.5):
    """n evenly spaced bands of `other` between x0 and x1 (hazard bands, segment rings, ribs)."""
    step = (x1-x0)/n
    return bands(base, *[(x0+i*step, x0+(i+duty)*step, other) for i in range(n)])


# ---------------------------------------------------------------------------------------------
# Mesh assembly: rings of (x, y, z) points joined in order.
# ---------------------------------------------------------------------------------------------

def mesh(s, name, rings, face_role, cap0, cap1, mirror=False, loop=False):
    n = len(rings[0])
    L = s.length
    for sign in ((1, -1) if mirror else (1,)):
        start = len(s.vertices)
        for ring in rings:
            s.vertices.extend(((x-.5)*L, sign*y*L, z*L) for x, y, z in ring)
        m = len(rings)
        for j in range(m if loop else m-1):
            a, b = start + j*n, start + ((j+1) % m)*n
            for k in range(n):
                k2 = (k+1) % n
                s.faces.append((a+k, a+k2, b+k2, b+k))
                s.roles.append(face_role(j, k))
        if not loop:
            s.faces.append(tuple(reversed(range(start, start+n))))
            s.roles.append(cap0)
            end = start + (m-1)*n
            s.faces.append(tuple(range(end, end+n)))
            s.roles.append(cap1)
        s.parts.append((name, start, start + m*n))


def ngon(sides, phase=.5):
    """Unit polygon circumscribing the unit circle: 4 sides is a square, 8 has flat faces up,
    down and to the sides. Each point is (u, v, tag of the face that follows it)."""
    k = 1/cos(pi/sides)
    pts = []
    for i in range(sides):
        mid = sin(2*pi*(i+phase+.5)/sides)
        tag = 'top' if mid > .5 else 'belly' if mid < -.5 else 'side'
        pts.append((k*cos(2*pi*(i+phase)/sides), k*sin(2*pi*(i+phase)/sides), tag))
    return pts


def _sub(a, b): return (a[0]-b[0], a[1]-b[1], a[2]-b[2])
def _dot(a, b): return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]
def _cross(a, b): return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])


def _unit(a):
    d = sqrt(_dot(a, a))
    return (a[0]/d, a[1]/d, a[2]/d) if d > 1e-9 else None


def lerp(a, b, t):
    return tuple(p + (q-p)*t for p, q in zip(a, b))


def bezier(p0, p1, p2, n=10):
    """Points on a quadratic curve from p0 to p2, pulled toward p1."""
    return [tuple((1-t)**2*a + 2*t*(1-t)*b + t*t*c for a, b, c in zip(p0, p1, p2))
            for t in (i/(n-1) for i in range(n))]


def arc(c, rx, ry, a0, a1, n=16):
    """Points on an ellipse in plan about c = (x, y, z). Angles in degrees from dead astern,
    positive to starboard: 180 is dead ahead."""
    return [(c[0] + rx*cos(a), c[1] + ry*sin(a), c[2])
            for a in ((a0 + (a1-a0)*i/(n-1))*pi/180 for i in range(n))]


def sweep(s, name, path, radii, paint='hull', sides=8, section=None, mirror=False, loop=False,
          up=(0, 0, 1)):
    """Carry a cross-section along `path` [(x, y, z)]. radii: one value, one (across, thick) pair,
    a list with one of either per point, or a function of t (0 at the start, 1 at the end).
    `across` lies in the plane of a level path, `thick` is its height. The frame is carried
    along the path without twisting, so the section keeps its top face up round a bend."""
    sec = section or ngon(sides)
    p = painter(paint)
    n = len(path)
    if callable(radii):
        radii = [radii(i/(n-1)) for i in range(n)]
    elif not isinstance(radii, list):
        radii = [radii]*n
    radii = [r if isinstance(r, tuple) else (r, r) for r in radii]
    rings, prev = [], None
    for i, pt in enumerate(path):
        a = path[i-1] if i > 0 else (path[-1] if loop else pt)
        b = path[i+1] if i < n-1 else (path[0] if loop else pt)
        t = _unit(_sub(b, a)) or (1, 0, 0)
        ref = prev or _unit(_cross(up, t)) or _unit(_cross((0, 1, 0), t))
        n1 = _unit(_sub(ref, tuple(_dot(ref, t)*c for c in t))) or ref
        n2 = _cross(t, n1)
        prev = n1
        ra, rb = radii[i]
        rings.append([tuple(pt[j] + n1[j]*u*ra + n2[j]*v*rb for j in range(3)) for u, v, _ in sec])
    tags = [tag for _, _, tag in sec]
    mids = [(path[j][0] + path[(j+1) % n][0])/2 for j in range(n)]
    mesh(s, name, rings, lambda j, k: p(tags[k], mids[j], k), p('end', path[0][0]),
         p('end', path[-1][0]), mirror, loop)


def rod(s, name, a, b, r, paint='hull', sides=8, mirror=False, r1=None):
    """A straight cylinder or prism from a to b; r1 tapers it."""
    sweep(s, name, [a, b], [r, r if r1 is None else r1], paint, sides, mirror=mirror)


def shard(s, name, a, b, r, paint=('light', 'hull', 'accent'), sides=6, tip=.4, root=.55,
          mirror=False):
    """A crystal: a hexagonal prism growing from a, drawn to a point at b over the last `tip` of
    its length. Faces take the paint list in turn, so each facet catches a different tone."""
    sweep(s, name, [a, lerp(a, b, .12), lerp(a, b, 1-tip), b],
          [r*root, r, r, vox(s, .3)], paint, sides, mirror=mirror)


def bipyramid(s, name, c, r, h, paint=('glow', 'light'), sides=6, axis=(0, 0, 1), mirror=False):
    """Two pyramids base to base about c: half-width r, half-height h along `axis`."""
    lo = tuple(c[j]-axis[j]*h for j in range(3))
    hi = tuple(c[j]+axis[j]*h for j in range(3))
    sweep(s, name, [lo, c, hi], [vox(s, .3), r, vox(s, .3)], paint, sides, mirror=mirror)


def ring(s, name, c, rx, ry, width, thick, paint='hull', a0=0, a1=360, n=None, sides=4,
         mirror=False):
    """A flat ring or arc in plan about c. width and thick may be functions of t along the arc
    (0..1), so a crescent is an arc whose width swells in the middle and dies at the horns.
    Angles in degrees from dead astern, positive to starboard."""
    full = abs(a1-a0) >= 360
    n = n or max(10, int(abs(a1-a0)/360 * 2*pi*max(rx, ry) * s.length / 2.5) + 2)
    w, th = fn(width), fn(thick)
    if full:
        pts = arc(c, rx, ry, a0, a0 + (a1-a0)*(n-1)/n, n)
    else:
        pts = arc(c, rx, ry, a0, a1, n)
    radii = [(w(i/(n-1))/2, th(i/(n-1))/2) for i in range(n)]
    sweep(s, name, pts, radii, paint, sides, mirror=mirror, loop=full)


def tendril(s, name, p0, p1, p2, r0, r1, paint='hull', sides=6, n=9, mirror=False):
    """A tapered tube curling from p0 to p2 (pulled toward p1): tentacles, feelers, cables."""
    sweep(s, name, bezier(p0, p1, p2, n), lambda t: r0 + (r1-r0)*t, paint, sides, mirror=mirror)


def limb(s, name, hip, knee, foot, r, paint='hull', sides=6, mirror=True, r1=None):
    """A jointed leg: thigh up and out to the knee, shin down to the foot."""
    r1 = r*.6 if r1 is None else r1
    sweep(s, name, [hip, lerp(hip, knee, .85), knee, lerp(knee, foot, .15), foot],
          [r, r, r*.9, r*.8, r1], paint, sides, mirror=mirror)


# ---------------------------------------------------------------------------------------------
# Lofted bodies: a half profile from the top centre (0, 1) round the starboard side to the keel
# (0, 0); ny is a fraction of the half-beam, nz of the depth. Each point's tag names the face
# after it. `stripe` (a half-width) splits a 'spine' band off the top centre.
# ---------------------------------------------------------------------------------------------

SECTIONS = {
    # Ellipse: bodies of revolution (liners), mantles and insect segments.
    'round': [(0, 1, 'deck'), (.38, .965, 'deck'), (.71, .85, 'strake'), (.92, .68, 'side'),
              (1, .48, 'side'), (.93, .27, 'belly'), (.71, .10, 'belly'), (.38, .015, 'belly'), (0, 0, None)],
    # A flat lens with a sharp rim: living mantles.
    'lens': [(0, 1, 'deck'), (.45, .93, 'deck'), (.80, .72, 'strake'), (1, .42, 'belly'),
             (.70, .12, 'belly'), (.30, 0, 'belly'), (0, 0, None)],
    # Chamfered box: heavy engineering.
    'plate': [(0, 1, 'deck'), (.72, 1, 'strake'), (1, .72, 'side'), (1, .28, 'belly'),
              (.72, 0, 'belly'), (0, 0, None)],
    # Plain box.
    'box': [(0, 1, 'deck'), (1, 1, 'side'), (1, 0, 'belly'), (0, 0, None)],
    # Hexagonal prism lying along the keel: crystal.
    'hex': [(0, 1, 'deck'), (.5, 1, 'strake'), (1, .5, 'side'), (.5, 0, 'belly'), (0, 0, None)],
    # Thin knife: a crowned deck falling to a sharp edge.
    'blade': [(0, 1, 'deck'), (.30, .86, 'strake'), (1, .40, 'belly'), (.30, .06, 'belly'), (0, 0, None)],
}


def _section(name, w, top, bot, stripe=0.0):
    half = list(SECTIONS[name] if isinstance(name, str) else name)
    if stripe:
        ny1, nz1, _ = half[1]
        e = min(stripe/max(w, 1e-6), .7*ny1)
        half = [(0, 1, 'spine'), (e, 1 + (nz1-1)*e/max(ny1, 1e-6), half[0][2])] + half[1:]
    pts = [(ny*w, bot + nz*(top-bot)) for ny, nz, _ in half]
    tags = [t for _, _, t in half[:-1]]
    return pts + [(-y, z) for y, z in reversed(pts[1:-1])], tags + list(reversed(tags))


def loft(s, name, x0, x1, width, top, bottom, paint='hull', style='round', stripe=0.0, y=0.0,
         steps=None, mirror=False, linear=False):
    """A hull body between x0 and x1. width (half-beam), top, bottom and y (its centreline) are
    constants, control points [(x, value)] or functions of x. linear=True joins the control
    points with straight lines (facets, steps) instead of smooth curves."""
    W, T, B, Y = fn(width, linear), fn(top, linear), fn(bottom, linear), fn(y, linear)
    p = painter(paint)
    n = steps or max(6, min(80, int((x1-x0)*s.length/1.3)+3))
    xs = [x0 + (x1-x0)*i/(n-1) for i in range(n)]
    floor = vox(s, .3)
    rings, tags = [], None
    for x in xs:
        w = max(W(x), floor)
        t, b = T(x), B(x)
        if t - b < floor:
            t, b = (t+b)/2 + floor/2, (t+b)/2 - floor/2
        ring_, tags = _section(style, w, t, b, stripe)
        rings.append([(x, Y(x)+ry, rz) for ry, rz in ring_])
    mids = [(xs[j]+xs[j+1])/2 for j in range(n-1)]
    mesh(s, name, rings, lambda j, k: p(tags[k], mids[j], k), p('nose', x0), p('stern', x1), mirror)


def blob(s, name, c, r, paint='hull', power=2.0, sides=10, n=None, mirror=False):
    """An ellipsoid about c with radii r = (rx, ry, rz) (or one radius). power > 2 squares it
    toward a rounded box (a superellipsoid). Face tags: top, side, belly."""
    rx, ry, rz = r if isinstance(r, tuple) else (r, r, r)
    n = n or max(5, min(24, int(2*rx*s.length/1.2)+3))
    path, radii = [], []
    for i in range(n):
        a = pi*(i+.5)/n
        ca, k = cos(a), sin(a)**(2/power)
        path.append((c[0] - rx*(abs(ca)**(2/power))*(1 if ca > 0 else -1), c[1], c[2]))
        radii.append((ry*k, rz*k))
    sweep(s, name, path, radii, paint, sides, mirror=mirror)


def box(s, name, x0, x1, y0, y1, z0, z1, paint='hull', chamfer=0.0, mirror=False):
    """A box with every long edge chamfered and its ends drawn in, so blocks read as plated
    engineering rather than bricks. Face tags: top, side, belly, end."""
    c = min(chamfer, (y1-y0)*.45, (z1-z0)*.45, (x1-x0)*.45)
    p = painter(paint)

    def ring_(x, inset):
        a, b, lo, hi = y0+inset, y1-inset, z0+inset, z1-inset
        return [(x, b-c, hi), (x, a+c, hi), (x, a, hi-c), (x, a, lo+c),
                (x, a+c, lo), (x, b-c, lo), (x, b, lo+c), (x, b, hi-c)]
    tags = ['top', 'side', 'side', 'side', 'belly', 'side', 'side', 'side']
    if c > 0:
        rings = [ring_(x0, c), ring_(x0+c, 0), ring_(x1-c, 0), ring_(x1, c)]
    else:
        rings = [ring_(x0, 0), ring_(x1, 0)]
    mids = [(rings[j][0][0] + rings[j+1][0][0])/2 for j in range(len(rings)-1)]
    mesh(s, name, rings, lambda j, k: p(tags[k], mids[j], k), p('end', x0), p('end', x1), mirror)


def banded(s, name, x0, x1, y0, y1, z0, z1, roles, n, mirror=False, chamfer=0.0):
    """A box cut into n lengths along the keel, painted with `roles` in turn: radiator slats,
    hazard bands, container rows. (A single box has one face per side, so it cannot be striped.)"""
    step = (x1-x0)/n
    for i in range(n):
        box(s, name, x0+i*step, x0+(i+1)*step, y0, y1, z0, z1, roles[i % len(roles)], chamfer, mirror)


def slab(s, name, polygon, z0, z1, paint='hull', mirror=False):
    """A flat polygon [(x, y)] extruded from z0 up to z1 (keep it convex or nearly so)."""
    p = painter(paint)
    rings = [[(x, y, z) for x, y in polygon] for z in (z0, z1)]
    mesh(s, name, rings, lambda j, k: p('side', polygon[k][0], k), p('belly', 0), p('top', 0), mirror)


def wall(s, name, polygon, y0, y1, paint='hull', mirror=False):
    """A side-view polygon [(x, z)] extruded from y0 out to y1: fins, sails, jaws, crane jibs."""
    p = painter(paint)
    rings = [[(x, y, z) for x, z in polygon] for y in (y0, y1)]
    mesh(s, name, rings, lambda j, k: p('top', polygon[k][0], k), p('side', 0), p('side', 0), mirror)


def truss(s, name, x0, x1, y, z, w, h, paint=None, mirror=False):
    """A girder along the keel, half-width w and half-height h. Where a bay is at least ~5
    voxels the frames stand proud of a dark core with light longerons, so the truss shows depth;
    below that it is a solid beam banded light and dark, which is all the resolution can hold."""
    pt = paint or {'frame': 'light', 'core': 'dark', 'chord': 'hull'}
    v = vox(s)
    if 2*w < 4.5*v:
        banded(s, name, x0, x1, y-w, y+w, z-h, z+h, (pt['frame'], pt['core']),
               max(2, int((x1-x0)/(2.2*v))), mirror=mirror)
        return
    bay = max(2*w, 5*v)
    n = max(2, round((x1-x0)/bay))
    box(s, name+' core', x0, x1, y-w*.55, y+w*.55, z-h*.55, z+h*.55, pt['core'], mirror=mirror)
    t = max(1.3*v, w*.22)
    for sy in (-1, 1):
        for sz in (-1, 1):
            box(s, name+' chord', x0, x1, y+sy*w-t/2, y+sy*w+t/2, z+sz*h-t/2, z+sz*h+t/2,
                pt['chord'], mirror=mirror)
    for i in range(n+1):
        x = x0 + (x1-x0-t)*i/n
        box(s, name+' frame', x, x+t, y-w-t/2, y+w+t/2, z-h-t/2, z+h+t/2, pt['frame'], mirror=mirror)


def plug(s):
    """How deep an exhaust's glowing plug is. End the hull behind an exhaust at `x1 - plug(s)`:
    a plug buried in thin hull shows through its skin as lit voxels the game takes for a hidden
    engine."""
    return max(1.6*vox(s), .012)


def exhaust(s, x1, y, z, ry, rz, mirror=False, sides=8, case='dark', depth=None):
    """A glowing outlet in a dark collar. Its rear face must be the stern-most surface in its
    columns: the game looks for it from dead astern (check.mjs holds every ship to that)."""
    v = vox(s)
    depth = depth or plug(s)
    sec = ngon(sides)
    for x_a, k_a, x_b, k_b, role in ((x1-depth-1.2*v, 1.15, x1-depth, 1.18, case),
                                     (x1-depth, 1.0, x1, .92, 'engine')):
        rings = [[(x, y + u*ry*k, z + w*rz*k) for u, w, _ in sec] for x, k in ((x_a, k_a), (x_b, k_b))]
        mesh(s, 'exhaust', rings, lambda j, k: role, role, role, mirror)


def nacelle(s, name, x0, y, z, ry, rz, paint='hull', band=None, collar='dark', sides=8,
            style='round', mirror=False, glow=.78):
    """A bold drive section for a small hull (fighter to transport), read from behind: a short
    nacelle swelling from x0 to full size by 40% of its length, held full to the stern, one band
    of `band` round it, and a glowing outlet filling most of its rear face. At 20-30 voxels a
    one-voxel outlet in a thin tail is lost; this one is three or four voxels across."""
    x1 = 1 - plug(s)
    a = x0 + (x1-x0)*.4
    if isinstance(paint, dict) and 'stern' not in paint:
        paint = {**paint, 'stern': collar}      # the rear face frames the fire in the collar's colour
    p = bands(paint, (x1-(x1-x0)*.32, x1-(x1-x0)*.14, band)) if band else paint
    loft(s, name, x0, x1, [(x0, ry*.5), (a, ry), (x1, ry)], [(x0, z+rz*.4), (a, z+rz), (x1, z+rz)],
         [(x0, z-rz*.5), (a, z-rz), (x1, z-rz)], p, style, y=y, mirror=mirror)
    exhaust(s, 1.0, y, z, ry*glow, rz*glow, mirror=mirror, sides=sides, case=collar)


def bay(s, x0, x1, y0, y1, z, sill='glass', mirror=False, inboard=False):
    """A launch bay seen from above: a dark mouth let into a deck whose top is at z (it stands a
    little proud, so the voxelizer keeps it), with a lit sill along its outboard (or inboard)
    edge. Not emissive: lit paint in the aft third would be read as an engine."""
    v = vox(s)
    box(s, 'bay', x0, x1, y0, y1, z-v, z+v*.6, 'dark', mirror=mirror)
    a, b = (y0, y0+1.4*v) if inboard else (y1-1.4*v, y1)
    box(s, 'bay sill', x0, x1, a, b, z-v, z+v*1.3, sill, mirror=mirror)


def dome(s, name, c, r, paint='glass', mirror=False, sides=10):
    """A glazed blister: a blob sunk into whatever it sits on."""
    blob(s, name, c, r, paint, sides=sides, mirror=mirror)
