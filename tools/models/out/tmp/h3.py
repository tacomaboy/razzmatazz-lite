p='tools/models/ships/v2/helios.py'
t=open(p).read()
a="""        loft(s, 'drive', x0, .985, [(x0, r*.3), (x0+.07, r*1.1), (.985, r)], z+r*1.1, z-r,"""
b="""        loft(s, 'drive', x0, x1, [(x0, r*.3), (x0+.07, r*1.1), (x1, r)], z+r*1.1, z-r,"""
assert a in t
t=t.replace(a,b)
a='''    """A pair of drive nacelles beside the nave."""\n'''
assert a in t
t=t.replace(a,a+"    x1 = 1 - plug(s)\n")
t=t.replace("from kit import bands, bay, blob, box, exhaust, loft, ring,","from kit import bands, bay, blob, box, exhaust, loft, plug, ring,")
open(p,'w').write(t)
