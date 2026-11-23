p='tools/models/ships/v2/helios.py'
t=open(p).read()
def rep(a,b):
    global t
    assert t.count(a)==1, a
    t=t.replace(a,b)
rep("[(0, .045), (.5, .09), (1, .045)], .04, HALO, a0=-140, a1=140, n=28)","[(0, .045), (.5, .085), (1, .045)], .034, HALO, a0=-140, a1=140, n=28)")
rep("-.02, .02, RAY)\n    exhaust(s, 1.0, 0, .008, .045, .04)","-.015, .015, RAY)\n    exhaust(s, 1.0, 0, .008, .045, .04)")
rep("ring(s, 'halo', c, .29, .29, .040, .024, HALO, n=44)","ring(s, 'halo', c, .29, .29, .036, .02, HALO, n=44)")
rep("    drives(s, .085, .78, .021)","    drives(s, .09, .78, .023)")
rep("[(0, .028), (.5, .096), (1, .028)], .012, HALO,","[(0, .026), (.5, .092), (1, .026)], .012, HALO,")
open(p,'w').write(t)
