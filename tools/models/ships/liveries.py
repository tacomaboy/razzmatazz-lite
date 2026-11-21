"""Base colours in sRGB. Only engine and glow use an emissive material."""

ROLES = ('hull', 'light', 'accent', 'dark', 'glass', 'engine', 'glow')
SWATCHES = {
    'helios': ('f2c14e', 'fff4d8', 'f26725', '533b47', '249cac', 'ffde88', 'fff3ac'),
    'vex':    ('ff5f6e', 'bd294b', 'ffab79', '292535', '8be6e3', 'ff5c39', 'ffb694'),
    'ossar':  ('4ad8e0', '197e91', 'ffd34f', '293e51', 'b6fff1', '67eaff', 'fff5a8'),
    'morvak': ('e0743a', '983f37', '42bdac', '493c49', '9bffe3', 'ffba60', 'fff392'),
    'kaelos': ('8ab4ff', 'e4f5ff', '5174d2', '384677', '65eaf2', '73e9ff', '88fff5'),
    'thyren': ('a880f0', '6a419f', '91ed6a', '403051', 'c8ff97', 'a6ff66', 'c5ff83'),
    'nadir':  ('b8b4cc', '798099', '9674e2', '364052', 'd3a1ff', 'b787ff', 'e0b6ff'),
    'dreyne': ('f0e2c0', 'cc9943', '912c4a', '4f3446', '59c5cb', 'ffce78', 'c3fff2'),
    'ixara':  ('9ae8d8', '479f99', 'ffd16b', '245358', 'baf8aa', '8affb6', 'ceffa3'),
}
COLORS = {race: dict(zip(ROLES, swatches)) for race, swatches in SWATCHES.items()}
