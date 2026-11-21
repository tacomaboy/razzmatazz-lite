"""Station kit: solids in voxel texels (1 Blender unit = 1 texel at the station's own scale).

Every station is one mesh with a material slot per paint role, built from closed solids so the
voxelizer fills them. Z is up and z=0 the station's base; the voxelizer centres the model.
Landing decks are tiled flush (no paint laid over paint), so markings come out crisp and level.
"""
from contextlib import contextmanager
from math import atan2, cos, pi, sin, sqrt

import bpy
from mathutils import Matrix, Vector

TAU = 2 * pi


def linear(hex_value):
    rgb = bytes.fromhex(hex_value.lstrip('#'))
    return tuple(c/255/12.92 if c/255 <= .04045 else ((c/255+.055)/1.055)**2.4 for c in rgb)


class Kit:
    def __init__(self, name, paints, glows):
        """paints: role -> sRGB hex; glows: role -> sRGB hex (emissive, drawn unlit by the game)."""
        self.name, self.paints, self.glows = name, dict(paints), dict(glows)
        self.verts, self.faces, self.roles = [], [], []
        self.tf = Matrix.Identity(4)

    # ---------------------------------------------------------------- placement
    @contextmanager
    def at(self, x=0, y=0, z=0, yaw=0, pitch=0, roll=0, scale=1):
        """Place what is built inside: rotate (roll about X, pitch about Y, yaw about Z), then move."""
        old = self.tf
        m = (Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(pitch, 4, 'Y')
             @ Matrix.Rotation(roll, 4, 'X') @ Matrix.Scale(scale, 4))
        self.tf = old @ m
        try:
            yield
        finally:
            self.tf = old

    def _v(self, p):
        q = self.tf @ Vector(p)
        self.verts.append((q.x, q.y, q.z))
        return len(self.verts) - 1

    def _f(self, idx, role):
        assert role in self.paints or role in self.glows, role
        self.faces.append(tuple(idx))
        self.roles.append(role)

    # ---------------------------------------------------------------- solids
    def solid(self, rings, role, cap=None):
        """Closed solid through rings of equal length (first and last ring capped)."""
        n = len(rings[0])
        ids = [[self._v(p) for p in ring] for ring in rings]
        self._f(list(reversed(ids[0])), cap or role)
        for a, b in zip(ids, ids[1:]):
            for k in range(n):
                self._f((a[k], a[(k+1) % n], b[(k+1) % n], b[k]), role)
        self._f(ids[-1], cap or role)

    def lathe(self, profile, role, n=16, x=0, y=0, a0=0.0, a1=TAU, phase=0.0, roles=None):
        """A closed (r, z) profile swept about the vertical through (x, y); roles: one per profile edge."""
        full = abs(a1 - a0 - TAU) < 1e-6
        steps = n if full else max(1, round(n * (a1 - a0) / TAU))
        cnt = steps if full else steps + 1
        rings = []
        for i in range(cnt):
            a = a0 + phase + (a1 - a0) * i / steps
            rings.append([self._v((x + r*cos(a), y + r*sin(a), z)) for r, z in profile])
        m = len(profile)
        for i in range(steps):
            A, B = rings[i], rings[(i+1) % cnt]
            for k in range(m):
                self._f((A[k], A[(k+1) % m], B[(k+1) % m], B[k]), roles[k] if roles else role)
        if not full:
            self._f(list(reversed(rings[0])), role)
            self._f(rings[-1], role)

    def cyl(self, r0, z0, z1, role, r1=None, n=16, x=0, y=0, phase=0.0, top=None, bottom=None):
        """Upright cylinder / frustum (r0 at z0, r1 at z1); top/bottom: other roles for the caps."""
        r1 = r0 if r1 is None else r1
        self.lathe([(0, z0), (r0, z0), (r1, z1), (0, z1)], role, n, x, y, phase=phase,
                   roles=[bottom or role, role, top or role, role])

    def ring(self, rin, rout, z0, z1, role, n=32, a0=0.0, a1=TAU, x=0, y=0, top=None):
        self.lathe([(rin, z0), (rout, z0), (rout, z1), (rin, z1)], role, n, x, y, a0, a1,
                   roles=[role, role, top or role, role])

    def dome(self, r, z0, h, role, n=16, steps=4, x=0, y=0, base=None):
        prof = [(0, z0)] + [(r*cos(t), z0 + h*sin(t)) for t in (pi/2*i/steps for i in range(steps))] + [(0, z0+h)]
        self.lathe(prof, role, n, x, y, roles=[base or role] + [role]*(len(prof)-1))

    def box(self, x0, x1, y0, y1, z0, z1, role, top=None):
        x0, x1 = sorted((x0, x1)); y0, y1 = sorted((y0, y1)); z0, z1 = sorted((z0, z1))
        ring = lambda z: [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]
        n = len(self.faces)
        self.solid([ring(z0), ring(z1)], role)
        if top:
            self.roles[-1] = top

    def cbox(self, x, y, z0, w, d, h, role, top=None):
        """Box centred on (x, y), w along X, d along Y, from z0 up h."""
        self.box(x - w/2, x + w/2, y - d/2, y + d/2, z0, z0 + h, role, top)

    def poly(self, points, z0, z1, role, top=None):
        pts = list(points)
        area = sum(px*pts[(i+1) % len(pts)][1] - py*pts[(i+1) % len(pts)][0] for i, (px, py) in enumerate(pts))
        if area < 0:
            pts.reverse()
        self.solid([[(px, py, z0) for px, py in pts], [(px, py, z1) for px, py in pts]], role, None)
        if top:
            self.roles[-1] = top

    def beam(self, p0, p1, w, h, role):
        """A square-section bar from p0 to p1 (w across, h in the up-ish direction)."""
        a, b = Vector(p0), Vector(p1)
        d = (b - a).normalized()
        side = d.cross(Vector((0, 0, 1)))
        if side.length < 1e-4:
            side = Vector((1, 0, 0))
        side.normalize()
        up = side.cross(d).normalized()
        ring = lambda c: [tuple(c + side*sx*w/2 + up*sz*h/2) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        self.solid([ring(a), ring(b)], role)

    def light(self, x, y, z, role, s=2.0):
        self.cbox(x, y, z, s, s, s, role)

    # ---------------------------------------------------------------- decks
    def deck_disc(self, r, z_top, thick=3, x=0, y=0, deck='deck', mark='mark', edge='dark', n=32, lights=None):
        """Round landing deck, flush-tiled: a target ring, an aim spot, a hazard-striped rim."""
        z0 = z_top - thick
        spot = max(3.0, r*.12)
        self.cyl(spot, z0, z_top, mark, n=12, x=x, y=y)
        self.ring(spot, r*.40, z0, z_top, deck, n, x=x, y=y)
        self.ring(r*.40, r*.40+2.4, z0, z_top, 'pad', n, x=x, y=y)
        self.ring(r*.40+2.2, r-3.5, z0, z_top, deck, n, x=x, y=y)
        seg = 2*max(8, round(TAU*r/9))
        for i in range(seg):
            a0 = TAU*i/seg
            self.ring(r-3.5, r, z0, z_top, mark if i % 2 == 0 else edge, 2, a0, a0+TAU/seg, x=x, y=y)
        if lights:
            for i in range(lights):
                a = TAU*(i+.5)/lights
                self.light(x + (r-1.2)*cos(a), y + (r-1.2)*sin(a), z_top - 2.0, lights_role(self), 2.4)

    def deck_rect(self, w, d, z_top, thick=3, x=0, y=0, deck='deck', mark='mark', edge='dark', band=3.5):
        """Rectangular landing deck: hazard-striped border, a square aim frame in the middle."""
        z0 = z_top - thick
        x0, x1, y0, y1 = x - w/2, x + w/2, y - d/2, y + d/2
        # Border: alternating stripes along each edge (corners in stripe colour).
        for (ax0, ax1, ay0, ay1, along) in ((x0, x1, y0, y0+band, 'x'), (x0, x1, y1-band, y1, 'x'),
                                            (x0, x0+band, y0+band, y1-band, 'y'), (x1-band, x1, y0+band, y1-band, 'y')):
            length = (ax1-ax0) if along == 'x' else (ay1-ay0)
            cnt = max(1, round(length/4.5))
            step = length/cnt
            for i in range(cnt):
                role = mark if i % 2 == 0 else edge
                if along == 'x':
                    self.box(ax0+i*step, ax0+(i+1)*step, ay0, ay1, z0, z_top, role)
                else:
                    self.box(ax0, ax1, ay0+i*step, ay0+(i+1)*step, z0, z_top, role)
        # Inside: deck with a square aim frame (2.2 wide) at a third of the smaller side.
        ix0, ix1, iy0, iy1 = x0+band, x1-band, y0+band, y1-band
        h = min(w, d)*.17
        f0, f1 = h, h+2.4
        self.box(ix0, ix1, iy0, y-f1, z0, z_top, deck)
        self.box(ix0, ix1, y+f1, iy1, z0, z_top, deck)
        self.box(ix0, x-f1, y-f1, y+f1, z0, z_top, deck)
        self.box(x+f1, ix1, y-f1, y+f1, z0, z_top, deck)
        self.box(x-f1, x+f1, y-f1, y-f0, z0, z_top, 'pad')
        self.box(x-f1, x+f1, y+f0, y+f1, z0, z_top, 'pad')
        self.box(x-f1, x-f0, y-f0, y+f0, z0, z_top, 'pad')
        self.box(x+f0, x+f1, y-f0, y+f0, z0, z_top, 'pad')
        self.box(x-f0, x+f0, y-f0, y+f0, z0, z_top, deck)

    # ---------------------------------------------------------------- output
    def object(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.verts, [], self.faces)
        slots = list(dict.fromkeys(self.roles))
        for role in slots:
            mesh.materials.append(self._material(role))
        mesh.polygons.foreach_set('material_index', [slots.index(r) for r in self.roles])
        mesh.update()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return obj

    def _material(self, role):
        glow = role in self.glows
        color = (*linear(self.glows[role] if glow else self.paints[role]), 1)
        mat = bpy.data.materials.new(f'{self.name} {role}')
        mat.diffuse_color = color
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value = color
        bsdf.inputs['Metallic'].default_value = .3
        bsdf.inputs['Roughness'].default_value = .4
        if glow:
            bsdf.inputs['Emission Color'].default_value = color
            bsdf.inputs['Emission Strength'].default_value = 1
        return mat


def lights_role(kit):
    return next(iter(kit.glows))


def polar(r, a, x=0, y=0):
    return (x + r*cos(a), y + r*sin(a))


def rot(px, py, a):
    return (px*cos(a) - py*sin(a), px*sin(a) + py*cos(a))


# Shared paint: light hulls take the owner race's tint well; accents are per station type.
BASE = dict(hull='e9edf2', hull2='a9b4c4', dark='262b38', deck='3a4152', mark='ffd23c')
# Every landing deck's glowing aim ring / frame.
PAD_GLOW = '7dffb2'


def _hash(*v):
    h = 2166136261
    for x in v:
        h = ((h ^ (int(x) & 0xffffffff)) * 16777619) & 0xffffffff
    return h / 0xffffffff


def lumpy(seed, i, j, n):
    """Smooth-ish value noise round a sphere grid (rings i, points j of n), 0..1."""
    a = _hash(seed, i, j % n)
    b = _hash(seed, i + 1, j % n)
    c = _hash(seed, i, (j + 1) % n)
    return (2*a + b + c) / 4


def rock(k, x, y, z, rx, ry, rz, role, seed=1, n=12, rings=7, rough=.28, seam=None):
    """A faceted asteroid lump: a sphere grid pushed in and out by noise. seam: (role, every)."""
    grid = []
    for i in range(rings + 1):
        t = -pi/2 + pi*i/rings
        t = max(-pi/2 + .25, min(pi/2 - .25, t))
        ring = []
        for j in range(n):
            a = TAU*j/n
            f = 1 - rough/2 + rough*lumpy(seed, i, j, n)
            ring.append((x + rx*f*cos(t)*cos(a), y + ry*f*cos(t)*sin(a), z + rz*f*sin(t)))
        grid.append(ring)
    k.solid(grid, role)
    if seam:
        # Paint some facets with the seam role (ore veins).
        srole, every = seam
        start = len(k.roles) - (len(grid) - 1)*n - 1
        for f in range(start, len(k.roles) - 1):
            if _hash(seed, f) < 1/every:
                k.roles[f] = srole
