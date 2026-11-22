"""Kaelos grown crystal: a star of shards round a glowing core. Facets only, no curves.

A bipyramid memory stone sits at the heart; hexagonal shards grow from it at fixed angles (30,
60, 90 degrees off the keel), above and below as well as to the sides, the longest one forward:
that shard is the bow. The drive is a blunt prism astern, the only shard without a point."""
from math import cos, pi, sin

from kit import bipyramid, exhaust, plug, rod, shard, sweep, vox

ICE = ('light', 'hull', 'accent', 'hull', 'light', 'dark')
DEEP = ('hull', 'accent', 'dark', 'accent', 'hull', 'dark')


def ray(s, c, angle, length, r, lift=0.0, start=0.0, paint=ICE, tip=.45, name='shard'):
    """A shard from the core at `angle` degrees off dead ahead (mirrored unless on the keel),
    climbing `lift` over its length; `start` skips the part hidden in the core."""
    a = angle*pi/180
    d = (-cos(a), sin(a))
    p0 = (c[0] + d[0]*start, c[1] + d[1]*start, c[2] + lift*start/max(length, 1e-6))
    p1 = (c[0] + d[0]*length, c[1] + d[1]*length, c[2] + lift)
    shard(s, name, p0, p1, r, paint, tip=tip, mirror=angle % 180 != 0)


def spire(s, c, lean, height, r, paint=ICE):
    """A shard standing up (or hanging, height < 0) from the core, leaning `lean` along the keel."""
    shard(s, 'spire', c, (c[0] + lean, c[1], c[2] + height), r, paint, tip=.5)


def drive(s, x0, y, r, z=0.0, mirror=False, splay=0.0):
    """A drive prism: a hexagonal bar, cut square at the stern, lit from inside. `splay` carries
    its stern end outboard, so the drives stand apart as separate crystals, not one trunk."""
    sweep(s, 'drive prism', [(x0, y, z), (x0+.04, y+splay*.1, z), (1-plug(s), y+splay, z)], [r*.5, r, r*.92], DEEP, 6,
          mirror=mirror)
    exhaust(s, 1.0, y+splay, z, r*.62, r*.62, mirror=mirror, sides=6)


def satellite(s, c, r, h, to):
    """A small crystal standing off the cluster, held by a bridge of light."""
    bipyramid(s, 'satellite', c, r, h, ('light', 'hull', 'accent'), mirror=True)
    rod(s, 'light bridge', c, to, vox(s, .85), 'glow', sides=4, mirror=True)


def fighter(s):
    c = (.47, 0, 0)
    bipyramid(s, 'core', c, .10, .12)
    ray(s, c, 0, .47, .062, tip=.6)
    ray(s, c, 62, .36, .050, tip=.5)
    ray(s, c, 124, .27, .045, tip=.5)
    spire(s, (.56, 0, 0), .08, .17, .045)
    spire(s, c, .04, -.12, .042)
    drive(s, .50, 0, .058)


def frigate(s):
    c = (.46, 0, 0)
    bipyramid(s, 'core', c, .07, .085)
    bipyramid(s, 'core shell', c, .095, .028, ('light', 'hull', 'accent'))
    # The bow shard, and two shorter ones flanking it at 30 degrees.
    ray(s, c, 0, .46, .034, tip=.55)
    ray(s, c, 30, .30, .020, lift=.02, start=.05)
    # The arms of the star: 60 and 90 degrees, and two raked aft.
    ray(s, c, 60, .40, .026, start=.03)
    ray(s, c, 90, .24, .021, lift=-.03, start=.03, paint=DEEP)
    ray(s, c, 125, .33, .024, start=.03)
    ray(s, c, 148, .24, .018, lift=.03, start=.05, paint=DEEP)
    # Above and below.
    # (No spire stands on the core itself: the memory stone's glowing point shows from above.)
    spire(s, (.545, 0, 0), .07, .14, .026)
    spire(s, (.40, 0, 0), -.07, .09, .020, DEEP)
    spire(s, c, .03, -.11, .024)
    spire(s, (.58, 0, 0), .06, -.07, .018, DEEP)
    drive(s, .50, 0, .030)
    drive(s, .53, .030, .021, mirror=True, splay=.085)


def cruiser(s):
    c = (.47, 0, 0)
    bipyramid(s, 'core', c, .055, .07)
    bipyramid(s, 'core shell', c, .08, .022, ('light', 'hull', 'accent'))
    ray(s, c, 0, .47, .030, tip=.5)
    ray(s, c, 22, .34, .016, lift=.025, start=.05)
    ray(s, c, 38, .25, .014, lift=-.02, start=.05, paint=DEEP)
    # The star, with a second, smaller crystal budding from each main arm.
    ray(s, c, 60, .36, .022, start=.03)
    ray(s, (.37, .17, 0), 100, .10, .013, lift=.01)
    ray(s, c, 90, .25, .019, lift=.03, start=.03, paint=DEEP)
    ray(s, c, 122, .32, .020, start=.03)
    ray(s, (.60, .19, 0), 80, .10, .013, lift=-.01, paint=DEEP)
    ray(s, c, 150, .25, .016, lift=-.02, start=.05, paint=DEEP)
    spire(s, (.545, 0, 0), .07, .115, .024)
    spire(s, (.62, 0, 0), .08, .075, .016, DEEP)
    spire(s, (.40, 0, 0), -.07, .085, .018)
    spire(s, c, .03, -.095, .022)
    spire(s, (.60, 0, 0), .06, -.065, .016, DEEP)
    # Satellite crystals off the forward quarters, each on a bridge of light back to the star.
    satellite(s, (.21, .19, 0), .022, .042, (.344, .098, 0))
    drive(s, .50, 0, .026)
    drive(s, .54, .028, .016, mirror=True, splay=.075)



def build(s):
    {'fighter': fighter, 'frigate': frigate, 'cruiser': cruiser}[s.cls](s)
