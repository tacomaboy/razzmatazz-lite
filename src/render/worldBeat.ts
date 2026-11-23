/** One transport sample shared by the scene and HUD. Chases count subdivisions within the bar. */
export const worldBeat = { enabled: false, kick: 0, eighth: 0, sixteenth: 0, bar: 0, offbeat: 0 };

/** A short decay that reaches zero between beats, with no per-pixel clock reads. */
function pulse(phase: number): number {
  const decay = Math.max(0, 1 - phase * 2.5);
  return decay * decay;
}

export function setWorldBeat(beat: number, enabled = true): void {
  worldBeat.enabled = enabled;
  // Guests align to the host's bar lines while keeping their own bar count.
  const inBar = beat - Math.floor(beat / 4) * 4;
  worldBeat.eighth = inBar * 2;
  worldBeat.sixteenth = inBar * 4;
  const phase = inBar - Math.floor(inBar);
  worldBeat.kick = enabled ? pulse(phase) : 0;
  worldBeat.offbeat = enabled ? pulse((phase + 0.5) % 1) : 0;
  worldBeat.bar = enabled ? pulse(inBar * 1.2) : 0;
}
