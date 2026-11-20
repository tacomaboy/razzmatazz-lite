/**
 * The software framebuffer: color, depth, object-id and shadow planes at the
 * game's internal (low) resolution. Presented to a canvas with putImageData and
 * scaled up by an integer factor with nearest-neighbour CSS scaling.
 */
export class FrameBuffer {
  width = 0;
  height = 0;
  /** Packed 0xAABBGGRR pixels, aliasing `image.data`. */
  color = new Uint32Array(0);
  /** Camera-space depth relative to the camera target plane (+Infinity = nothing drawn). */
  depth = new Float32Array(0);
  /** 0 = world (terrain, water, sky); >0 = sprite-stack object (drives the outline pass). */
  ids = new Uint16Array(0);
  /** Non-zero where an object's cast shadow lands on the world. */
  shadow = new Uint8Array(0);
  image: ImageData = new ImageData(1, 1);

  resize(w: number, h: number): void {
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.image = new ImageData(w, h);
    this.color = new Uint32Array(this.image.data.buffer);
    this.depth = new Float32Array(w * h);
    this.ids = new Uint16Array(w * h);
    this.shadow = new Uint8Array(w * h);
  }

  /** Reset per-frame planes. Color is fully overwritten by the sky/sea pass, so it is not cleared. */
  beginFrame(): void {
    this.depth.fill(Infinity);
    this.ids.fill(0);
    this.shadow.fill(0);
  }
}
