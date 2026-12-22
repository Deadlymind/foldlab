// How finely a stage is drawn. At rest it is finer than the screen, which smooths
// the edges of large letters. A computer without a graphics card cannot keep that
// up while something moves, so a few frames are timed, and motion gets as many
// pixels as can be drawn fluently.
import type { Stage } from "./stage";

/** Milliseconds that a frame may take while something moves, and once it rests. */
const fluent = 30;
const patient = 600;
/** Motion is over when no frame has followed for this long. */
const pause = 160;
/** A machine that needs longer than this for a small frame is not asked for a large one. */
const small = 30;

export class Sharpness {
  private readonly canvas: HTMLCanvasElement;
  private readonly paint: () => void;
  private readonly rested: () => void;
  /** Milliseconds for one pixel, on slow machines only. */
  private cost = 0;
  private timed = false;
  private moving = false;
  /** Set while a frame is drawn from here, which is not a motion. */
  private own = false;
  private timer = 0;

  /** `paint` draws a frame and calls `frame` first. `rested` is called when a motion is over. */
  constructor(canvas: HTMLCanvasElement, paint: () => void, rested: () => void = () => undefined) {
    this.canvas = canvas;
    this.paint = paint;
    this.rested = rested;
  }

  private ratioFor(milliseconds: number): number {
    const { clientWidth, clientHeight } = this.canvas;
    const best = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1), 3000 / Math.max(1, clientWidth));
    return this.cost ? Math.min(best, Math.max(0.5, Math.sqrt(milliseconds / (this.cost * Math.max(1, clientWidth * clientHeight))))) : best;
  }
  /** Pixels of the canvas for one on the page, once everything rests. */
  get finest(): number {
    return this.ratioFor(patient);
  }

  /** Gives the canvas its size. Returns false while it takes no room on the page. */
  fit(ratio = this.ratioFor(this.moving ? fluent : patient)): boolean {
    const { canvas } = this;
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (!width || !height) return false;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    return true;
  }

  /** Comes before every frame. */
  frame(): void {
    if (this.own) return;
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.settle(), pause);
    if (!this.cost || this.moving) return;
    this.moving = true;
    this.fit();
  }
  private settle(): void {
    if (this.moving) {
      this.moving = false;
      this.fit();
      this.drawn();
    }
    this.rested();
  }
  private drawn(): void {
    this.own = true;
    this.paint();
    this.own = false;
  }

  /** Times a small frame and, if that goes well, a full one. Call it once everything that will be drawn is there. */
  trial(stage: Stage): void {
    if (this.timed || !this.fit(0.5)) return;
    this.timed = true;
    this.drawn();
    // The first one still prepares things, and says little about those that follow.
    stage.time();
    let spent = stage.time();
    let limit = small;
    if (spent <= small) {
      this.fit();
      this.drawn();
      spent = stage.time();
      limit = fluent;
    }
    if (spent > limit) this.cost = spent / (this.canvas.width * this.canvas.height);
    this.fit();
  }

  stop(): void {
    window.clearTimeout(this.timer);
  }
}
