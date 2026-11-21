"""Streamlined hull kit (BRIEF.md, SLEEK AND STREAMLINED).

Lofted hulls that taper front and back, swept wings and raked fins, faired nacelles and sunk
teardrop canopies. Distances are fractions of hull length: x runs nose (0) to stern (1), y to
starboard, z up. Faces are painted per band, so livery stripes run the whole length of a loft.
"""
from bisect import bisect_right
from math import cos, hypot, pi, sin


# ---------------------------------------------------------------------------------------------
# Curves: smooth (monotone cubic, no overshoot) or linear through (x, value) control points.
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


def fn(v):
    if callable(v):
        return v
    if isinstance(v, (list, tuple)):
        return curve(v)
    return lambda x: v


def lookup(d, tag):
    """Role for a face tag. Loft sections tag the port side 'deck_p' etc.: a dict may paint
    'deck_p' (port only), 'deck_s' (starboard only) or 'deck' (both); '*' is the default."""
    if tag:
        for key in ((tag, tag[:-2]) if tag.endswith('_p') else (tag+'_s', tag)):
            if key in d:
                return d[key]
    return d.get('*')


def painter(paint):
    """paint: a role, a {tag: role} dict (see lookup), or a callable(tag, x)."""
    if callable(paint):
        return paint
    if isinstance(paint, str):
        return lambda tag, x: paint
    return lambda tag, x: lookup(paint, tag) or 'hull'


def bands(base, *spans):
    """A painter that repaints tags over x spans: bands({'*': 'hull'}, (x0, x1, {'deck': 'accent'}))."""
    first = painter(base)
    rules = [(a, b, painter(p) if not isinstance(p, dict) else p) for a, b, p in spans]

    def f(tag, x):
        for a, b, p in reversed(rules):
            if a <= x <= b:
                if isinstance(p, dict):
                    role = lookup(p, tag)
                    if role:
                        return role
                else:
                    return p(tag, x)
        return first(tag, x)
    return f


# ---------------------------------------------------------------------------------------------
# Mesh assembly: rings of (x, y, z) points joined in order, each face painted by role.
# ---------------------------------------------------------------------------------------------

def rings_mesh(s, name, rings, face_role, cap0, cap1):
    start = len(s.vertices)
    n = len(rings[0])
    L = s.length
    for ring in rings:
        s.vertices.extend(((x-.5)*L, y*L, z*L) for x, y, z in ring)
    if cap0:
        s.faces.append(tuple(reversed(range(start, start+n))))
        s.roles.append(cap0)
    for j in range(len(rings)-1):
        a = start + j*n
        for k in range(n):
            p, q = a+k, a+(k+1) % n
            s.faces.append((p, q, q+n, p+n))
            s.roles.append(face_role(j, k))
    end = start + (len(rings)-1)*n
    s.faces.append(tuple(range(end, end+n)))
    s.roles.append(cap1)
    s.parts.append((name, start, end+n))


# ---------------------------------------------------------------------------------------------
# Cross-sections: a half profile from the top centre (0, 1) round the starboard side to the keel
# (0, 0); ny is a fraction of the half-beam, nz of the depth (0 keel, 1 crown). Each point's tag
# names the face that follows it. `stripe` (absolute half-width) splits a 'spine' band off the
# top centre so a racing stripe runs the length of the loft and narrows into the nose.
# ---------------------------------------------------------------------------------------------

SECTIONS = {
    # Sharp chine at the widest line, a crowned deck with strakes, a shallow vee belly.
    'blade': [(0, 1, 'deck'), (.48, .92, 'deck'), (.80, .70, 'strake'), (1, .42, 'side'),
              (.80, .18, 'belly'), (.36, 0, 'belly'), (0, 0, None)],
    # Low, wide lifting body with a high crown.
    'wedge': [(0, 1, 'deck'), (.42, .90, 'deck'), (.78, .62, 'strake'), (1, .30, 'side'),
              (.86, .10, 'belly'), (.40, 0, 'belly'), (0, 0, None)],
    # Smooth ellipse (organic and yacht hulls).
    'round': [(0, 1, 'deck'), (.38, .965, 'deck'), (.71, .85, 'strake'), (.92, .68, 'side'),
              (1, .48, 'side'), (.93, .27, 'belly'), (.71, .10, 'belly'), (.38, .015, 'belly'), (0, 0, None)],
    # Faceted crystal: a flattened diamond with a bevelled crown.
    'facet': [(0, 1, 'deck'), (.45, .82, 'strake'), (1, .45, 'side'), (.40, .08, 'belly'), (0, 0, None)],
    # Chamfered plate box (industrial hulls), still lofted so it tapers.
    'plate': [(0, 1, 'deck'), (.62, 1, 'strake'), (1, .76, 'side'), (1, .30, 'belly'),
              (.70, 0, 'belly'), (0, 0, None)],
}


def section(name, w, top, bot, stripe=0.0):
    half = list(SECTIONS[name] if isinstance(name, str) else name)
    if stripe:
        ny1, nz1, _ = half[1]
        e = min(stripe/max(w, 1e-6), .7*ny1)
        half = [(0, 1, 'spine'), (e, 1 + (nz1-1)*e/max(ny1, 1e-6), half[0][2])] + half[1:]
    pts = [(ny*w, bot + nz*(top-bot)) for ny, nz, _ in half]
    tags = [t for _, _, t in half[:-1]]
    ring = pts + [(-y, z) for y, z in reversed(pts[1:-1])]
    ring_tags = tags + [t+'_p' for t in reversed(tags)]
    return ring, ring_tags


def stations(x0, x1, n):
    out = []
    for i in range(n):
        u = i/(n-1)
        u = .55*u + .45*(.5-.5*cos(pi*u))  # denser at the nose and stern
        out.append(x0 + (x1-x0)*u)
    return out


def loft(s, name, x0, x1, width, top, bottom, paint='hull', style='blade', stripe=0.0,
         y=0.0, steps=None, cap=None, minw=None):
    """A hull body. width (half-beam), top and bottom are curves of x (or constants)."""
    W, T, B, Y = fn(width), fn(top), fn(bottom), fn(y)
    p = painter(paint)
    n = steps or max(8, min(72, int((x1-x0)*s.length/1.4)+3))
    xs = stations(x0, x1, n)
    floor = minw if minw is not None else .25/s.length
    rings, tags = [], None
    for x in xs:
        w = max(W(x), floor)
        t, b = T(x), B(x)
        if t - b < floor:
            mid = (t+b)/2
            t, b = mid+floor/2, mid-floor/2
        ring, tags = section(style, w, t, b, stripe)
        yc = Y(x)
        rings.append([(x, yc+ry, rz) for ry, rz in ring])
    mids = [(xs[j]+xs[j+1])/2 for j in range(n-1)]
    rings_mesh(s, name, rings, lambda j, k: p(tags[k], mids[j]),
               cap or p('nose', x0), cap or p('stern', x1))


# ---------------------------------------------------------------------------------------------
# Wings, fins and vanes: an airfoil lofted from root to tip. Each station is (x_le, x_te, y, z);
# thickness lies across the span in the y-z plane, so the same call builds horizontal wings,
# canted vanes and vertical fins. Mirrored to port unless mirror=False.
# ---------------------------------------------------------------------------------------------

FOIL = [(0, 0, 'edge'), (.30, .5, 'top'), (.82, .5, 'trail'), (1, 0, 'under'),
        (.82, -.5, 'under'), (.30, -.5, 'under')]


def wing(s, name, stations_, thick, paint='hull', mirror=True, foil=FOIL):
    """stations_: [(x_le, x_te, y, z), ...] root to tip. thick: one value or one per station."""
    p = painter(paint)
    th = thick if isinstance(thick, (list, tuple)) else [thick]*len(stations_)
    rings = []
    for i, (le, te, y, z) in enumerate(stations_):
        a = stations_[max(0, i-1)]
        b = stations_[min(len(stations_)-1, i+1)]
        dy, dz = b[2]-a[2], b[3]-a[3]
        d = hypot(dy, dz) or 1
        py, pz = -dz/d, dy/d   # thickness direction: up for a starboard wing
        rings.append([(le + c*(te-le), y + py*t*th[i], z + pz*t*th[i]) for c, t, _ in foil])
    tags = [t for _, _, t in foil]
    sides = (1, -1) if mirror else (1,)
    for sign in sides:
        rs = [[(x, sign*yy, zz) for x, yy, zz in r] for r in rings]
        rings_mesh(s, name, rs, lambda j, k: p(tags[k], 0), p('root', 0), p('tip', 0))


def swept(root_le, root_te, root_y, span, sweep_le, tip_chord, z=0.0, dihedral=0.0, y0=None):
    """Root and tip stations for a straight-tapered swept wing (sweep in length units per span)."""
    tip_le = root_le + sweep_le*span
    return [(root_le, root_te, root_y, z), (tip_le, tip_le+tip_chord, root_y+span, z+dihedral)]


# ---------------------------------------------------------------------------------------------
# Faired nacelles, exhausts and canopies.
# ---------------------------------------------------------------------------------------------

def ring_round(n, ry, rz, phase=.5):
    return [(ry*cos(2*pi*(i+phase)/n)/cos(pi/n), rz*sin(2*pi*(i+phase)/n)/cos(pi/n)) for i in range(n)]


def pod(s, name, x0, x1, y, z, ry, rz, paint='hull', nose=.35, tail=.82, end=.80, sides=8,
        mirror=False, point=.10, stripe=None):
    """Tapering pod: pointed fairing over the first `nose` of its length, full to `tail`, then
    tucked to `end` of its radius. stripe: a role painted along the top two faces."""
    p = painter(paint)
    prof = curve([(0, point), (nose*.45, .62), (nose, 1), (tail, 1), (1, end)])
    n = max(6, min(40, int((x1-x0)*s.length/1.5)+3))
    xs = stations(x0, x1, n)
    base = ring_round(sides, 1, 1)
    # Face k of a ring_round ring is centred at (k+1)/sides of a turn: the top face is sides//4-1.
    top_faces = {sides//4 - 1} if stripe else set()
    upper = [sin(2*pi*(k+1)/sides) > -.2 for k in range(sides)]
    for sign in ((1, -1) if mirror else (1,)):
        rings = []
        for x in xs:
            k = prof((x-x0)/(x1-x0))
            rings.append([(x, sign*y + cy*ry*k, z + cz*rz*k) for cy, cz in base])
        mids = [(xs[j]+xs[j+1])/2 for j in range(n-1)]
        rings_mesh(s, name, rings,
                   lambda j, k: stripe if k in top_faces else p('side' if upper[k] else 'belly', mids[j]),
                   p('nose', x0), p('stern', x1))


def exhaust(s, x1, y, z, ry, rz, depth=None, mirror=False, sides=8, case='dark'):
    """A glowing outlet whose rear face is the stern-most surface in its columns, in a dark collar."""
    v = 1/s.length
    depth = depth or max(1.6*v, .012)
    base = ring_round(sides, 1, 1)
    for sign in ((1, -1) if mirror else (1,)):
        # A dark collar ring just ahead of the glow, then the glowing plug standing out of it:
        # its sides are exposed, so the whole outlet voxelizes as one luminous cluster.
        rings = [[(x, sign*y + cy*ry*k, z + cz*rz*k) for cy, cz in base]
                 for x, k in ((x1-depth-1.2*v, 1.12), (x1-depth, 1.16))]
        rings_mesh(s, 'exhaust collar', rings, lambda j, k: case, case, case)
        rings = [[(x, sign*y + cy*ry*k, z + cz*rz*k) for cy, cz in base]
                 for x, k in ((x1-depth, 1.0), (x1, .92))]
        rings_mesh(s, 'exhaust', rings, lambda j, k: 'engine', None, 'engine')


def nacelle(s, name, x0, x1, y, z, r, paint='hull', mirror=True, nose=.40, rz=None, stripe=None,
            glow=.78, sides=8):
    """Engine nacelle faired into a pointed intake cowl, with its exhaust flush at x1."""
    v = 1/s.length
    rz = rz or r
    depth = max(1.6*v, .012)
    pod(s, name, x0, x1-depth, y, z, r, rz, paint, nose=nose, tail=.86, end=.92, sides=sides,
        mirror=mirror, stripe=stripe)
    exhaust(s, x1, y, z, r*glow, rz*glow, depth, mirror, sides)


def canopy(s, x0, x1, z, w, h, y=0.0, mat='glass', mirror=False):
    """Faired teardrop: rounded front, widest a third back, drawn out to a point aft. z is its
    base line: sink it into the hull so only the bubble shows."""
    prof = curve([(0, .18), (.12, .70), (.34, 1), (.62, .86), (1, .12)])
    n = max(6, min(28, int((x1-x0)*s.length/1.2)+3))
    xs = stations(x0, x1, n)
    base = ring_round(10, 1, 1)
    for sign in ((1, -1) if mirror else (1,)):
        rings = []
        for x in xs:
            k = prof((x-x0)/(x1-x0))
            rings.append([(x, sign*y + cy*w*k, z + cz*h*(k**.7)) for cy, cz in base])
        rings_mesh(s, 'canopy', rings, lambda j, k: mat, mat, mat)


def plate(s, name, polygon, bottom, top, mat, mirror=False):
    """Flat extruded polygon [(x, y)], e.g. a deck panel or a medallion."""
    pts = list(polygon)
    area = sum(x*pts[(i+1) % len(pts)][1]-y*pts[(i+1) % len(pts)][0] for i, (x, y) in enumerate(pts))
    if area < 0:
        pts.reverse()
    for sign in ((1, -1) if mirror else (1,)):
        rings = [[(x, sign*y, z) for x, y in (pts if sign > 0 else list(reversed(pts)))]
                 for z in (bottom, top)]
        rings_mesh(s, name, rings, lambda j, k: mat, mat, mat)


def disc(s, name, x, y, rx, ry, bottom, top, mat, n=10):
    plate(s, name, [(x+rx*cos(2*pi*(i+.5)/n), y+ry*sin(2*pi*(i+.5)/n)) for i in range(n)],
          bottom, top, mat)


def chevron(s, name, x, y, span, depth, width, z0, z1, mat, mirror=True):
    """A swept chevron stripe pointing at the nose (decal-thin plate laid on a deck)."""
    pts = [(x, y), (x+depth, y+span), (x+depth+width, y+span), (x+width, y)]
    plate(s, name, pts, z0, z1, mat, mirror)
