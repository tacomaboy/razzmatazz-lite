export type DebugEnemy =
  | { type: 'pirate'; cls: number }
  | { type: 'titan'; cls: number }
  | { type: 'race'; race: number; cls: number }
  | { type: 'wing' }
  | { type: 'derelict' };

const MODIFIERS = new Set(['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'CapsLock']);

/** Physical key presses only: held keys and a pad's menu buttons cannot open DEBUG. */
export class DebugTrigger {
  private count = 0;
  private until = 0;

  reset(): void { this.count = 0; }

  key(code: string, repeat: boolean, now: number, allowed: boolean): boolean {
    if (!allowed || now > this.until) this.reset();
    if (!allowed || repeat) return false;
    // (Typing ~ is SHIFT and the backquote key: modifiers pressed between the presses do not break the chord.)
    if (MODIFIERS.has(code)) return false;
    if (code === 'Backquote') {
      if (!this.count) this.until = now + 3000;
      this.count++;
      return false;
    }
    const open = code === 'Enter' && this.count === 3;
    this.reset();
    return open;
  }
}
