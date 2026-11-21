"""Fittings shared by the shipyards. Distances are fractions of hull length."""
from math import cos, pi, sin


def pod(s, name, x0, x1, y, w, z, h, mat, style='chamfer', side_mat=None):
    """Clipped nose, full shoulders and tucked tail; w and h are half-extents."""
    d = x1 - x0
    s.loft(name, [(x0, y, w*.50, z-h*.54, z+h*.34),
                  (x0+.22*d, y, w, z-h, z+h),
                  (x1-.19*d, y, w, z-h, z+h),
                  (x1, y, .76*w, z-h*.77, z+h*.64)], mat, style, side_mat)


def engines(s, centers, w, h, z=0, start=.73, end=1, case='dark'):
    """Separate inset exhaust faces, each with a solid mounting skirt."""
    for i, y in enumerate(centers):
        lip = max(.012, 1.55/s.length)
        s.loft(f'engine skirt {i}', [(start, y, .80*w, z-.82*h, z+.82*h),
                                     (end-lip*1.6, y, w*1.18, z-1.22*h, z+1.22*h),
                                     (end-lip, y, w*1.12, z-1.18*h, z+1.18*h)], case)
        s.loft(f'exhaust {i}', [(end-lip*1.12, y, .84*w, z-.85*h, z+.85*h),
                                (end, y, w, z-h, z+h)], 'engine')


def wings(s, name, points, bottom, top, mat, side_mat=None):
    for sign in (-1, 1):
        s.plate(name, [(x, sign*y) for x, y in points], bottom, top, mat, side_mat)


def medallion(s, name, x, y, rx, ry, bottom, top, mat, n=8):
    s.plate(name, [(x+rx*cos(2*pi*i/n), y+ry*sin(2*pi*i/n))
                   for i in range(n)], bottom, top, mat)


def hangars(s, x0, x1, y, w, z, h, roof='hull', trim='accent'):
    """Outboard-opening galleries. Floor, back wall, ribs and canopy bound real open space."""
    for sign in (-1, 1):
        def slab(label, a, b, inner, outer, low, high, mat):
            edges = sorted([sign*inner, sign*outer])
            s.box(label, a, b, *edges, low, high, mat)
        slab('flight deck', x0, x1, y-w, y+w, z, z+.16*h, 'dark')
        slab('hangar back', x0, x1, y-w, y-.30*w, z, z+h, 'dark')
        for a in (x0, (x0+x1)/2-.012, x1-.023):
            slab('bay pillar', a, a+.023, y-w, y+.73*w, z, z+.83*h, trim)
        slab('bay roof spine', x0, x1, y-w, y-.22*w, z+.80*h, z+h, roof)
        # Deep scallops in the canopy expose both landing decks from above.
        d = x1-x0
        for a, b in ((0, .13), (.39, .61), (.87, 1)):
            slab('bay roof arch', x0+a*d, x0+b*d, y-.25*w, y+.75*w, z+.80*h, z+h, roof)
        for a in (.20, .32, .68, .80):
            x = x0+(x1-x0)*a
            slab('landing threshold', x, x+.014, y-.12*w, y+w, z+.16*h, z+.18*h+.006, trim)


def batteries(s, stations, y, roof, case='dark', barrel='light'):
    """Paired fixed broadside batteries on the outer shoulder, clear of the traversing turrets."""
    for x in stations:
        for sign in (-1, 1):
            pod(s, 'armoured casemate', x-.022, x+.050, y*sign, .032, roof, .020, case)
            for offset in (-.014, .014):
                cy = y*sign+offset
                s.box('barrel', x-.064, x, cy-.007, cy+.007, roof, roof+.018, barrel)
