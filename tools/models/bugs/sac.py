"""A broodmother's gland sac: a bladder of acid, lit from within, on a dark collar of flesh. The game
seats four on her back (bugs.ts), swells each before it spits, and takes one away when it bursts."""
from kit import blob


def build(s, pose):
    blob(s, 'collar', (.5, 0, -.3), (.42, .36, .14), 'dark')
    blob(s, 'sac', (.5, 0, 0), (.5, .44, .4), {'top': 'glow', 'side': 'engine', 'belly': 'engine', 'end': 'engine'})
