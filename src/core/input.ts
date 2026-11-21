/** Keyboard + mouse state, polled once per frame by the game loop. */
export class Input {
  mouseX: number;
  mouseY: number;
  mouseInside: boolean;
  mouseMoved: boolean;
  wheel: number;
  /** Printable characters typed (or pasted) this frame, for text fields. */
  typed = '';

  private target: HTMLElement;
  private keysDown = new Set<string>();
  private keysPressed = new Set<string>();
  private keysReleased = new Set<string>();
  private mouseDownSet = new Set<number>();
  private buttonsPressed = new Set<number>();
  private buttonsReleased = new Set<number>();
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
    this.typed += e.clipboardData?.getData('text') ?? '';
  };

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
  }

  down(code: string): boolean {
    return this.keysDown.has(code);
  }

  pressed(code: string): boolean {
    return this.keysPressed.has(code);
  }

  released(code: string): boolean {
    return this.keysReleased.has(code);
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
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.repeat) {
      e.preventDefault();
      return;
    }
    this.keysDown.add(e.code);
    this.keysPressed.add(e.code);
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) this.typed += e.key;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
      e.preventDefault();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keysDown.delete(e.code);
    this.keysReleased.add(e.code);
  }

  private handleMouseDown(e: MouseEvent): void {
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
    this.mouseX = e.clientX - rect.left;
    this.mouseY = e.clientY - rect.top;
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
