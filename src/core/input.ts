import type { KeySink } from './gamepad';

/** Where the last input came from: the touch controls show while it is touch (OPTIONS > CONTROLS: AUTO). */
export type InputSource = 'keys' | 'mouse' | 'touch' | 'pad';

/** Fingers the flight controls may take (core/touch.ts). Coordinates in framebuffer pixels, time in seconds. */
export interface TouchSink {
  down(id: number, x: number, y: number, t: number): boolean;
  move(id: number, x: number, y: number, t: number): void;
  up(id: number, x: number, y: number, t: number): void;
  cancel(): void;
}

/**
 * Keyboard + mouse state, polled once per frame by the game loop; touch and game controllers
 * feed it too (docs/mobile-plan.md, phase 0):
 *
 * - A finger the touch flight controls do not take (a menu, a port, the comms panel) works as the
 *   left mouse button, so every screen that reads clicks works by tap.
 * - Pretend keys (`tapKey`, `holdKey`): a touch button or a pad's button stands for the key the
 *   game already reads (MAP is M, PAUSE is Esc...), so those screens need no changes.
 * - The phone's own keyboard: `softKeyboard(true)` focuses a hidden text field, and what is typed
 *   there arrives in `typed` (and Backspace / Enter as keys), as from a real keyboard.
 */
export class Input implements KeySink {
  mouseX: number;
  mouseY: number;
  mouseInside: boolean;
  mouseMoved: boolean;
  wheel: number;
  /** Printable characters typed (or pasted) this frame, for text fields. */
  typed = '';
  /** Where the last input came from. */
  source: InputSource = 'mouse';
  /** Framebuffer pixels per CSS pixel (main.ts keeps it current), for the touch controls' coordinates. */
  fbScale = 1;
  /** The touch flight controls, when they are on screen; else every finger is a tap. */
  touch: TouchSink | null = null;
  /** After a finger lifts, the pointer leaves the screen (no hover where the last tap was): touch mode. */
  tapLeaves = false;
  /** Called inside a touch's or a click's user gesture (fullscreen, sound and the keyboard need one). */
  onGesture: (() => void) | null = null;
  /** An optional shortcut that consumes a physical key before the current screen sees it. */
  onKeyDown: ((e: KeyboardEvent) => boolean) | null = null;

  private target: HTMLElement;
  private keysDown = new Set<string>();
  private keysPressed = new Set<string>();
  private keysReleased = new Set<string>();
  /** Keys held by a touch button or a pad. */
  private virtualDown = new Set<string>();
  private mouseDownSet = new Set<number>();
  private buttonsPressed = new Set<number>();
  private buttonsReleased = new Set<number>();
  /** Fingers the touch controls took; the one finger working as the mouse. */
  private claimed = new Set<number>();
  private mouseFinger = -1;
  private leaveAfterFrame = false;
  /** Backspaces from the phone's keyboard still to be delivered (one a frame). */
  private backs = 0;
  private field: HTMLInputElement | null = null;
  private fieldWanted = false;
  private fieldLast = '';
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundMouseDown: (e: MouseEvent) => void;
  private boundMouseUp: (e: MouseEvent) => void;
  private boundMouseMove: (e: MouseEvent) => void;
  private boundMouseEnter: (e: MouseEvent) => void;
  private boundMouseLeave: (e: MouseEvent) => void;
  private boundWheel: (e: WheelEvent) => void;
  private boundContextMenu: (e: MouseEvent) => void;
  private boundBlur: () => void;
  private boundPaste = (e: ClipboardEvent): void => {
    // (A paste into the phone keyboard's field arrives as typing there instead.)
    if (e.target === this.field || this.otherField(e.target)) return;
    this.typed += e.clipboardData?.getData('text') ?? '';
  };

  /** A text field of the page's own (the feedback form), not the game's: what is typed there is not the game's. */
  private otherField(t: EventTarget | null): boolean {
    // (By its shape, not `instanceof HTMLElement`: the headless tests have no DOM.)
    const el = t as { tagName?: unknown; isContentEditable?: boolean; closest?: (sel: string) => unknown } | null;
    if (!el || typeof el.tagName !== 'string' || t === this.field) return false;
    return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable === true || (typeof el.closest === 'function' && el.closest('form') !== null);
  }
  private boundPointerDown = (e: PointerEvent): void => this.pointer('down', e);
  private boundPointerMove = (e: PointerEvent): void => this.pointer('move', e);
  private boundPointerUp = (e: PointerEvent): void => this.pointer('up', e);
  private boundPointerCancel = (e: PointerEvent): void => this.pointer('cancel', e);

  constructor(target: HTMLElement) {
    this.target = target;
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseInside = false;
    this.mouseMoved = false;
    this.wheel = 0;

    this.boundKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);
    this.boundKeyUp = (e: KeyboardEvent) => this.handleKeyUp(e);
    this.boundMouseDown = (e: MouseEvent) => this.handleMouseDown(e);
    this.boundMouseUp = (e: MouseEvent) => this.handleMouseUp(e);
    this.boundMouseMove = (e: MouseEvent) => this.handleMouseMove(e);
    this.boundMouseEnter = (e: MouseEvent) => this.handleMouseEnter(e);
    this.boundMouseLeave = (e: MouseEvent) => this.handleMouseLeave(e);
    this.boundWheel = (e: WheelEvent) => this.handleWheel(e);
    this.boundContextMenu = (e: MouseEvent) => e.preventDefault();
    this.boundBlur = () => {
      this.keysDown.clear();
      this.keysPressed.clear();
      this.keysReleased.clear();
      this.mouseDownSet.clear();
      this.buttonsPressed.clear();
      this.buttonsReleased.clear();
      this.virtualDown.clear();
      this.claimed.clear();
      this.mouseFinger = -1;
      this.touch?.cancel();
    };

    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    target.addEventListener('mousedown', this.boundMouseDown);
    window.addEventListener('mouseup', this.boundMouseUp);
    window.addEventListener('mousemove', this.boundMouseMove);
    target.addEventListener('mouseenter', this.boundMouseEnter);
    target.addEventListener('mouseleave', this.boundMouseLeave);
    target.addEventListener('wheel', this.boundWheel, { passive: false });
    target.addEventListener('contextmenu', this.boundContextMenu);
    window.addEventListener('blur', this.boundBlur);
    window.addEventListener('paste', this.boundPaste);
    // Fingers (a mouse keeps its own events above, exactly as before).
    target.addEventListener('pointerdown', this.boundPointerDown);
    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
    window.addEventListener('pointercancel', this.boundPointerCancel);
  }

  down(code: string): boolean {
    return this.keysDown.has(code) || this.virtualDown.has(code);
  }

  pressed(code: string): boolean {
    return this.keysPressed.has(code);
  }

  released(code: string): boolean {
    return this.keysReleased.has(code);
  }

  /** A pretend key press and release this frame (a touch button, a pad's button). */
  tapKey(code: string): void {
    this.keysPressed.add(code);
    this.keysReleased.add(code);
  }

  /** A pretend key held down or let go. */
  holdKey(code: string, on: boolean): void {
    if (on === this.virtualDown.has(code)) return;
    if (on) { this.virtualDown.add(code); this.keysPressed.add(code); }
    else { this.virtualDown.delete(code); this.keysReleased.add(code); }
  }

  /**
   * The pad's pointer (ui/padPointer.ts): the mouse put at (x, y) in CSS pixels, and with `click` a
   * press and release of the left button this frame, as a real click would be.
   */
  padPointer(x: number, y: number, click: boolean): void {
    this.mouseX = x;
    this.mouseY = y;
    this.mouseInside = true;
    if (click) { this.buttonsPressed.add(0); this.buttonsReleased.add(0); }
  }

  /** Take back a press this frame (a pad's START that opened the pause menu, not a step back). */
  unpress(code: string): void {
    this.keysPressed.delete(code);
  }

  /** Text typed by a pad's on-screen keyboard (ui/osk.ts), as if typed on a real one. */
  type(text: string): void {
    this.typed += text;
  }

  mouseDown(button: number): boolean {
    return this.mouseDownSet.has(button);
  }

  mousePressed(button: number): boolean {
    return this.buttonsPressed.has(button);
  }

  mouseReleased(button: number): boolean {
    return this.buttonsReleased.has(button);
  }

  endFrame(): void {
    this.keysPressed.clear();
    this.keysReleased.clear();
    this.buttonsPressed.clear();
    this.buttonsReleased.clear();
    this.wheel = 0;
    this.mouseMoved = false;
    this.typed = '';
    if (this.leaveAfterFrame) { this.leaveAfterFrame = false; if (this.mouseFinger < 0) this.mouseInside = false; }
    if (this.backs > 0) { this.backs--; this.tapKey('Backspace'); }
  }

  /**
   * The phone's keyboard, for a text field (a name, a session code, chat). Showing it needs a
   * user gesture on most phones: it is focused now if the browser allows, and again when the
   * finger that asked for it lifts.
   */
  softKeyboard(on: boolean): void {
    if (on === this.fieldWanted) return;
    this.fieldWanted = on;
    if (on) this.focusField();
    else if (this.field) { this.field.blur(); this.resetField(); }
  }

  get softKeyboardOn(): boolean {
    return this.fieldWanted;
  }

  private focusField(): void {
    if (typeof document === 'undefined') return;
    if (!this.field) {
      const f = document.createElement('input');
      f.type = 'text';
      f.setAttribute('autocomplete', 'off');
      f.setAttribute('autocorrect', 'off');
      f.setAttribute('autocapitalize', 'characters');
      f.setAttribute('spellcheck', 'false');
      f.setAttribute('enterkeyhint', 'done');
      f.setAttribute('aria-label', 'Text entry');
      // Out of sight but focusable; 16px keeps iOS from zooming in on it.
      f.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;border:0;padding:0;font-size:16px;pointer-events:none;';
      f.addEventListener('input', () => this.fieldInput());
      f.addEventListener('keydown', (e) => {
        // Phone keyboards often send no key code: Enter is read here.
        if (e.key === 'Enter') { this.tapKey('Enter'); e.preventDefault(); }
      });
      document.body.appendChild(f);
      this.field = f;
      this.resetField();
    }
    try { this.field.focus({ preventScroll: true }); } catch { /* not allowed yet: the next tap tries again */ }
  }

  /** The field holds two spaces so a Backspace always has something to delete (and so fires). */
  private resetField(): void {
    if (!this.field) return;
    this.field.value = '  ';
    this.fieldLast = '  ';
  }

  private fieldInput(): void {
    const f = this.field!, v = f.value, was = this.fieldLast;
    let k = 0;
    while (k < v.length && k < was.length && v[k] === was[k]) k++;
    // What changed: characters removed (Backspace, or a word corrected) and characters added.
    let back = was.length - k;
    const add = v.slice(k);
    while (back > 0 && this.typed.length > 0) { this.typed = this.typed.slice(0, -1); back--; }
    if (back > 0) { this.tapKey('Backspace'); this.backs += back - 1; }
    this.typed += add;
    this.fieldLast = v;
    this.source = 'touch';
    if (v.length < 2 || v.length > 40) this.resetField();
  }

  /** Fingers. (A mouse or a pen keeps the mouse events, exactly as before.) */
  private pointer(kind: 'down' | 'move' | 'up' | 'cancel', e: PointerEvent): void {
    if (e.pointerType !== 'touch') return;
    const rect = this.target.getBoundingClientRect();
    const cx = e.clientX - rect.left, cy = e.clientY - rect.top;
    const fx = cx * this.fbScale, fy = cy * this.fbScale, t = e.timeStamp / 1000;
    const id = e.pointerId;
    if (kind === 'down') {
      // No mouse events after this one: the touch is handled here (and the browser's gestures are off by CSS).
      e.preventDefault();
      this.source = 'touch';
      // (Not while typing: the text field keeps the focus, and the phone its keyboard.)
      if (!this.fieldWanted) this.target.focus({ preventScroll: true });
      if (this.touch && this.touch.down(id, fx, fy, t)) { this.claimed.add(id); return; }
      if (this.mouseFinger >= 0) return;
      this.mouseFinger = id;
      this.mouseX = cx;
      this.mouseY = cy;
      this.mouseInside = true;
      this.mouseMoved = true;
      this.mouseDownSet.add(0);
      this.buttonsPressed.add(0);
      return;
    }
    if (kind === 'move') {
      if (this.claimed.has(id)) this.touch?.move(id, fx, fy, t);
      else if (id === this.mouseFinger) { this.mouseX = cx; this.mouseY = cy; this.mouseMoved = true; }
      return;
    }
    // Up or cancelled.
    if (this.claimed.delete(id)) this.touch?.up(id, fx, fy, t);
    else if (id === this.mouseFinger) {
      this.mouseFinger = -1;
      this.mouseDownSet.delete(0);
      this.buttonsReleased.add(0);
      if (this.tapLeaves) this.leaveAfterFrame = true;
    }
    // A lifting finger is a user gesture: fullscreen, sound and the keyboard may start now.
    if (kind === 'up') {
      this.onGesture?.();
      if (this.fieldWanted && this.field) {
        // The phone may have put its keyboard away (its back button) with the field still focused:
        // focusing it afresh brings the keyboard back.
        const vv = window.visualViewport, shown = vv ? vv.height < window.innerHeight * 0.8 : true;
        if (document.activeElement === this.field && !shown) this.field.blur();
        if (document.activeElement !== this.field) this.focusField();
      }
    }
  }

  dispose(): void {
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    this.target.removeEventListener('mousedown', this.boundMouseDown);
    window.removeEventListener('mouseup', this.boundMouseUp);
    window.removeEventListener('mousemove', this.boundMouseMove);
    this.target.removeEventListener('mouseenter', this.boundMouseEnter);
    this.target.removeEventListener('mouseleave', this.boundMouseLeave);
    this.target.removeEventListener('wheel', this.boundWheel);
    this.target.removeEventListener('contextmenu', this.boundContextMenu);
    window.removeEventListener('blur', this.boundBlur);
    window.removeEventListener('paste', this.boundPaste);
    this.target.removeEventListener('pointerdown', this.boundPointerDown);
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);
    window.removeEventListener('pointercancel', this.boundPointerCancel);
    this.field?.remove();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.otherField(e.target)) return;
    const inField = this.field !== null && e.target === this.field;
    if (!inField) this.source = 'keys';
    if (!inField && this.onKeyDown?.(e)) { e.preventDefault(); return; }
    if (e.repeat) {
      e.preventDefault();
      return;
    }
    if (e.code) {
      this.keysDown.add(e.code);
      this.keysPressed.add(e.code);
    }
    // (In the phone keyboard's field the letters arrive through its input event.)
    if (!inField && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) this.typed += e.key;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
      e.preventDefault();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    if (!e.code) return;
    this.keysDown.delete(e.code);
    this.keysReleased.add(e.code);
  }

  private handleMouseDown(e: MouseEvent): void {
    this.source = 'mouse';
    this.onGesture?.();
    // A press carries its own position (taps and synthetic clicks may not move first).
    this.handleMouseMove(e);
    if (e.button === 1) e.preventDefault(); // the middle button fires missiles, not autoscroll
    this.mouseDownSet.add(e.button);
    this.buttonsPressed.add(e.button);
  }

  private handleMouseUp(e: MouseEvent): void {
    this.mouseDownSet.delete(e.button);
    this.buttonsReleased.add(e.button);
  }

  private handleMouseMove(e: MouseEvent): void {
    const rect = this.target.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    // A real mouse moving takes over from touch (a laptop with a touch screen); a still one does not.
    if (e.movementX || e.movementY) this.source = 'mouse';
    this.mouseX = x;
    this.mouseY = y;
    this.mouseInside = this.mouseX >= 0 && this.mouseY >= 0 && this.mouseX < rect.width && this.mouseY < rect.height;
    this.mouseMoved = true;
  }

  private handleMouseEnter(_e: MouseEvent): void {
    this.mouseInside = true;
  }

  private handleMouseLeave(_e: MouseEvent): void {
    this.mouseInside = false;
  }

  private handleWheel(e: WheelEvent): void {
    e.preventDefault();
    let delta = e.deltaY;
    if (e.deltaMode === 1) { // DOM_DELTA_LINE
      delta *= 16;
    } else if (e.deltaMode === 2) { // DOM_DELTA_PAGE
      delta *= 400;
    }
    this.wheel += delta;
  }
}
