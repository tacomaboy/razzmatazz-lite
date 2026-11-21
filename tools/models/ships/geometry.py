"""Flat-shaded sections and plates collected into a single Blender mesh per hull."""
from math import cos, pi, sin
import bpy

CLASSES = ('fighter', 'shuttle', 'transport', 'freighter', 'frigate',
           'destroyer', 'cruiser', 'battlecruiser', 'carrier', 'dreadnought')
SECTIONS = {
    'chamfer': ((.68, 1), (-.68, 1), (-1, .42), (-1, -.44),
                (-.70, -1), (.70, -1), (1, -.44), (1, .42)),
    'diamond': ((0, 1), (-1, .05), (0, -1), (1, .05)),
    'round': [(cos((i+2.5)*pi/6)/cos(pi/12), sin((i+2.5)*pi/6)/cos(pi/12))
              for i in range(12)],
}


def material(race, role, hex_value):
    rgb = bytes.fromhex(hex_value.lstrip('#'))
    linear = tuple(c/255/12.92 if c/255 <= .04045 else ((c/255+.055)/1.055)**2.4 for c in rgb)
    color = (*linear, 1)
    mat = bpy.data.materials.new(f'{race} {role}')
    mat.diffuse_color = color
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = color
    bsdf.inputs['Metallic'].default_value = .32
    bsdf.inputs['Roughness'].default_value = .34
    if role in ('engine', 'glow'):
        bsdf.inputs['Emission Color'].default_value = color
        bsdf.inputs['Emission Strength'].default_value = 1
    return mat


class Ship:
    def __init__(self, race, cls, length, colors):
        self.race, self.cls, self.length, self.colors = race, cls, length, colors
        self.i = CLASSES.index(cls)
        self.vertices, self.faces, self.roles = [], [], []
        self.parts = []

    def _rings(self, name, rings, mat, sides):
        start = len(self.vertices)
        n = len(rings[0])
        for ring in rings:
            self.vertices.extend(((x-.5)*self.length, y*self.length, z*self.length) for x, y, z in ring)
        self.faces.append(tuple(reversed(range(start, start+n))))
        self.roles.append(mat)
        for j in range(len(rings)-1):
            a = start + j*n
            for k in range(n):
                first, second = a+k, a+(k+1)%n
                self.faces.append((first, second, second+n, first+n))
                self.roles.append(sides[k])
        end = start + (len(rings)-1)*n
        self.faces.append(tuple(range(end, end+n)))
        self.roles.append(mat)
        self.parts.append((name, start, end+n))

    def loft(self, name, sections, mat, style='chamfer', side_mat=None):
        profile = SECTIONS[style]
        rings = [[(x, cy+y*w, (low+high)/2+z*(high-low)/2) for y, z in profile]
                 for x, cy, w, low, high in sections]
        sides = [mat if z+profile[(i+1)%len(profile)][1] > .05 else (side_mat or mat)
                 for i, (_, z) in enumerate(profile)]
        self._rings(name, rings, mat, sides)

    def plate(self, name, polygon, bottom, top, mat, side_mat=None):
        points = list(polygon)
        area = sum(x*points[(i+1)%len(points)][1]-y*points[(i+1)%len(points)][0]
                   for i, (x, y) in enumerate(points))
        if area < 0:
            points.reverse()
        rings = [[(x, y, z) for x, y in points] for z in (bottom, top)]
        self._rings(name, rings, mat, [side_mat or mat]*len(points))

    def box(self, name, x0, x1, y0, y1, z0, z1, mat):
        self.plate(name, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z0, z1, mat)

    def object(self):
        name = f'{self.race}_{self.cls}'
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        slots = list(dict.fromkeys(self.roles))
        for role in slots:
            mesh.materials.append(material(self.race, role, self.colors[role]))
        mesh.polygons.foreach_set('material_index', [slots.index(role) for role in self.roles])
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        # Keep individual fittings selectable as vertex groups in Blender.
        groups = {}
        for part, start, end in self.parts:
            if part not in groups:
                groups[part] = obj.vertex_groups.new(name=part)
            groups[part].add(list(range(start, end)), 1, 'REPLACE')
        return obj
