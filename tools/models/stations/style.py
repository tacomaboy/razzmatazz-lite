"""Architectural styles: how the shared station vocabulary is drawn.

A type module (trading.py, ...) lays a station out: where the hub, rings, arms, tanks and the deck
go, and which parts move. It draws the pieces through a Style, so a race's look (Helios solar gold,
Thyren organic, Kaelos crystal, ...) can be swapped in per (type, race) without touching layouts:
subclass Style, override the pieces and paints, register it in STYLES, and build with
`build.py -- trading:thyren`. Moving parts are declared per model (kit.part), so a styled model
carries its own parts.
"""
from math import pi

from kit import TAU


class Style:
    key = 'default'
    sides = 12            # facets on round modules
    paint = {}            # overrides of the type's paint roles (sRGB hex)
    glow = {}

    def module(self, k, p0, p1, r, role, band=None, end=None):
        """A pressurised module between two points."""
        k.capsule(p0, p1, r, role, n=self.sides, band=band, end=end)

    def drum(self, k, r, z0, z1, role, r1=None, x=0, y=0, top=None, bottom=None):
        """An upright hull section."""
        k.cyl(r, z0, z1, role, r1=r1, n=max(8, self.sides + 4), x=x, y=y, phase=pi/16, top=top, bottom=bottom)

    def tank(self, k, x, y, z, r, role, band=None):
        """A spherical tank centred at (x, y, z)."""
        k.dome(r, z, r*.95, role, n=self.sides, steps=3, x=x, y=y)
        k.dome(r, z, -r*.95, role, n=self.sides, steps=3, x=x, y=y)
        if band:
            k.cyl(r + .5, z - 1.6, z + 1.6, band, n=self.sides + 4, x=x, y=y)

    def ring(self, k, rin, rout, z0, z1, role, n=40, top=None):
        """A habitat / docking ring about the vertical axis."""
        k.ring(rin, rout, z0, z1, role, n, top=top)

    def spire(self, k, z_top, z_bot, r, role, tip=3.0, tip_role=None):
        """The underside's end."""
        k.spire(z_top, z_bot, r, role, n=8, tip=tip, tip_role=tip_role)


STYLES = {'default': Style()}
