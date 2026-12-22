// Draws a blank in any pose with WebGL 2. Pieces are moved on the processor,
// because there are at most a few thousand corners; the graphics card does the
// light, the shadow and the print.
import type { Blank } from "@/box/blank";
import { apply, applyTurn, dot, join, type Mat, minus, type Vec } from "@/box/matrix";
import { contains, type Point, type Rect, triangles } from "@/box/shapes";
import { lamp } from "@/box/solid";
import { boardFragment, boardVertex, depthFragment, depthVertex, groundFragment, groundVertex } from "./shaders";

export type Camera = {
  /** Turns and moves the box in front of the viewer. */
  view: Mat;
  /** Pixels for one millimetre at the distance where z is 0. */
  scale: number;
  /** Where the middle of the view lies on the canvas, in pixels from its top left corner. */
  centre: Point;
  /** How far away the eye is, in millimetres. */
  distance: number;
};
/** What the shadow falls on: a table under the box, or the page behind it. */
export type Ground = { kind: "table"; level: number } | { kind: "page"; depth: number } | undefined;
export type Frame = {
  pose: readonly Mat[];
  camera: Camera;
  ground: Ground;
  /** Darkness of the shadow on the ground, 0 to 1. */
  shadow: number;
  /** The panel under the pointer. */
  hover?: number;
  /** The panel that was just chosen, and how strongly it still glows, 0 to 1. */
  chosen?: number;
  glow?: number;
};
export type Material = {
  stock: string;
  inside: string;
  board: number;
  /** The fleck tile: where it starts on the pattern, how many millimetres it measures, how strongly it shows. */
  fibre: { x: number; y: number; size: number; strength: number };
};
export type Hit = { panel: number; facet: number; point: Point; front: boolean };

const rgb = (hex: string): Vec => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
};
const shadowSize = 1024;
/** The softness of shadows on the box itself, as a part of the shadow map. */
const boardBlur = 0.0024;

export class Stage {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private programs: { board: Program; depth: Program; ground: Program };
  private moving: WebGLBuffer;
  private fixed: WebGLBuffer;
  private boardShape: WebGLVertexArrayObject;
  private groundShape: WebGLVertexArrayObject;
  private groundCorners: WebGLBuffer;
  private shadowMap: WebGLTexture;
  private shadowTarget: WebGLFramebuffer;
  private print: WebGLTexture;
  private flecks: WebGLTexture;
  private printArea: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private printed = false;
  private fleckless = true;
  private blank: Blank | undefined;
  private material: Material = { stock: "#cfa173", inside: "#c0946a", board: 0.5, fibre: { x: 0, y: 0, size: 80, strength: 1 } };
  /** Per corner: the piece it belongs to, then where it is and which way it faces before folding. */
  private pieces = new Uint16Array(0);
  private corners = new Float32Array(0);
  private moved = new Float32Array(0);
  private last: Frame | undefined;
  lost = false;

  /** Throws when the browser has no WebGL 2. The caller then shows a drawing instead. */
  constructor(canvas: HTMLCanvasElement, { keep = false } = {}) {
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: keep });
    if (!gl) throw new Error("WebGL 2 is not available.");
    this.canvas = canvas;
    this.gl = gl;
    this.programs = {
      board: program(gl, boardVertex, boardFragment),
      depth: program(gl, depthVertex, depthFragment),
      ground: program(gl, groundVertex, groundFragment),
    };
    this.moving = gl.createBuffer();
    this.fixed = gl.createBuffer();
    this.boardShape = gl.createVertexArray();
    gl.bindVertexArray(this.boardShape);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.moving);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fixed);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 16, 0);
    this.groundShape = gl.createVertexArray();
    this.groundCorners = gl.createBuffer();
    gl.bindVertexArray(this.groundShape);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.groundCorners);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.shadowMap = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowMap);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, shadowSize, shadowSize);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.shadowTarget = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowTarget);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowMap, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.print = emptyTexture(gl);
    this.flecks = emptyTexture(gl);
    gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  setBlank(blank: Blank, material: Material): void {
    this.material = material;
    this.blank = blank;
    const { gl } = this;
    const pieces: number[] = [];
    const corners: number[] = [];
    const board: number[] = [];
    const deep = -material.board;
    blank.facets.forEach((facet, index) => {
      const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, side: number) => {
        pieces.push(index);
        corners.push(x, -y, z, nx, ny, nz);
        board.push(x, y, side, facet.panel);
      };
      const faces = triangles(facet.outline, facet.holes);
      for (let at = 0; at < faces.length; at += 3) {
        const corner = [faces[at], faces[at + 1], faces[at + 2]];
        for (const [x, y] of corner) put(x, y, 0, 0, 0, 1, 0);
        for (const [x, y] of corner) put(x, y, deep, 0, 0, -1, 1);
      }
      for (const loop of [facet.outline, ...facet.holes]) {
        const way = turning(loop) > 0 === (loop === facet.outline) ? 1 : -1;
        loop.forEach(([x1, y1], at) => {
          const [x2, y2] = loop[(at + 1) % loop.length];
          const long = Math.hypot(x2 - x1, y2 - y1);
          if (long < 1e-6) return;
          const nx = (way * (y2 - y1)) / long;
          const ny = (way * (x2 - x1)) / long;
          for (const [x, y, z] of [[x1, y1, 0], [x2, y2, 0], [x2, y2, deep], [x1, y1, 0], [x2, y2, deep], [x1, y1, deep]]) put(x, y, z, nx, ny, 0, 2);
        });
      }
    });
    this.pieces = Uint16Array.from(pieces);
    this.corners = Float32Array.from(corners);
    this.moved = new Float32Array(corners.length);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fixed);
    gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(board), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.moving);
    gl.bufferData(gl.ARRAY_BUFFER, this.moved.byteLength, gl.DYNAMIC_DRAW);
  }

  setMaterial(material: Omit<Material, "board">): void {
    this.material = { ...material, board: this.material.board };
  }

  /** The print as a picture of a part of the pattern, or nothing for plain board. */
  setPrint(source: TexImageSource | null, area: Rect): void {
    this.printed = source !== null;
    this.printArea = area;
    if (source) fill(this.gl, this.print, source, false);
  }
  setFlecks(source: TexImageSource): void {
    this.fleckless = false;
    fill(this.gl, this.flecks, source, true);
  }

  draw(frame: Frame): void {
    const { gl, blank } = this;
    if (!blank || this.lost || gl.isContextLost()) return;
    this.last = frame;
    const { camera } = frame;
    const mats = frame.pose.map((mat) => join(camera.view, mat));
    const low = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
    const high = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
    const { corners, moved, pieces } = this;
    for (let index = 0; index < pieces.length; index += 1) {
      const m = mats[pieces[index]];
      const at = index * 6;
      const x = corners[at];
      const y = corners[at + 1];
      const z = corners[at + 2];
      const nx = corners[at + 3];
      const ny = corners[at + 4];
      const nz = corners[at + 5];
      for (let axis = 0; axis < 3; axis += 1) {
        const value = m[axis] * x + m[4 + axis] * y + m[8 + axis] * z + m[12 + axis];
        moved[at + axis] = value;
        moved[at + 3 + axis] = m[axis] * nx + m[4 + axis] * ny + m[8 + axis] * nz;
        if (value < low[axis]) low[axis] = value;
        if (value > high[axis]) high[axis] = value;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.moving);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, moved);

    const middle: Vec = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2];
    const reach = Math.max(1, Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 2);
    const ground = frame.ground && this.groundCornersOf(frame.ground, camera, middle, reach);
    // The shadow of a box that floats above its ground lands further away.
    const wide = reach * (frame.ground?.kind === "page" ? 1.9 : 2.1);
    const light = lampOver(middle, wide);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowTarget);
    gl.viewport(0, 0, shadowSize, shadowSize);
    gl.colorMask(false, false, false, false);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    switchTo(gl, this.programs.depth);
    gl.uniformMatrix4fv(this.programs.depth.at("lamp"), false, light);
    gl.bindVertexArray(this.boardShape);
    gl.drawArrays(gl.TRIANGLES, 0, pieces.length);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.colorMask(true, true, true, true);

    const { width, height } = this.canvas;
    const lens = lensOf(camera, width, height, reach + Math.hypot(...middle));
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowMap);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.print);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.flecks);
    gl.activeTexture(gl.TEXTURE0);

    if (ground && frame.shadow > 0) {
      const { ground: g } = this.programs;
      switchTo(gl, g);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      gl.uniformMatrix4fv(g.at("camera"), false, lens);
      gl.uniformMatrix4fv(g.at("lamp"), false, light);
      gl.uniform1i(g.at("shade"), 0);
      gl.uniform1f(g.at("soft"), frame.ground?.kind === "page" ? 0.04 : 0.022);
      gl.uniform1f(g.at("strength"), frame.shadow);
      gl.uniform3f(g.at("tint"), 0.1, 0.05, 0.02);
      gl.bindVertexArray(this.groundShape);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.groundCorners);
      gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(ground.flat()), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLE_FAN, 0, 4);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    const { board: b } = this.programs;
    const { stock, inside, fibre } = this.material;
    switchTo(gl, b);
    gl.uniformMatrix4fv(b.at("camera"), false, lens);
    gl.uniformMatrix4fv(b.at("lamp"), false, light);
    gl.uniform1f(b.at("blur"), boardBlur * 2 * wide + (2 * wide) / shadowSize);
    gl.uniform1i(b.at("shade"), 0);
    gl.uniform1i(b.at("print"), 1);
    gl.uniform1i(b.at("flecks"), 2);
    gl.uniform1f(b.at("soft"), boardBlur);
    gl.uniform1f(b.at("shadow"), 1);
    gl.uniform4f(b.at("area"), this.printArea.x, this.printArea.y, this.printArea.w, this.printArea.h);
    gl.uniform4f(b.at("fibre"), fibre.x, fibre.y, fibre.size, this.fleckless ? 0 : fibre.strength);
    gl.uniform3f(b.at("stock"), ...rgb(stock));
    gl.uniform3f(b.at("inside"), ...rgb(inside));
    gl.uniform3f(b.at("light"), ...lamp);
    gl.uniform3f(b.at("mark"), ...rgb("#1c5bb8"));
    gl.uniform1f(b.at("printed"), this.printed ? 1 : 0);
    gl.uniform1f(b.at("hover"), frame.hover ?? -9);
    gl.uniform1f(b.at("chosen"), frame.chosen ?? -9);
    gl.uniform1f(b.at("glow"), frame.glow ?? 0);
    gl.bindVertexArray(this.boardShape);
    gl.drawArrays(gl.TRIANGLES, 0, pieces.length);
    gl.bindVertexArray(null);
  }

  /** Draws the last frame again and waits for it: how many milliseconds that takes on this machine. */
  time(): number {
    const { gl, last } = this;
    if (!last || this.lost || gl.isContextLost()) return 0;
    const pixel = new Uint8Array(4);
    const finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    // What was asked for before has to be done first.
    finish();
    const before = performance.now();
    this.draw(last);
    finish();
    return performance.now() - before;
  }

  private groundCornersOf(ground: NonNullable<Ground>, camera: Camera, middle: Vec, reach: number): Vec[] {
    const far = reach * 6;
    if (ground.kind === "page") {
      return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]): Vec => [middle[0] + x * far, middle[1] + y * far, ground.depth]);
    }
    const under = apply(undoTurn(camera.view), minus(middle, [camera.view[12], camera.view[13], camera.view[14]]));
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => apply(camera.view, [under[0] + (x * far) / 2, ground.level, under[2] + (z * far) / 2]));
  }

  /** Which panel lies under a point of the canvas, in the pose that was drawn last. */
  pick(x: number, y: number): Hit | undefined {
    const { blank, last } = this;
    return blank && last ? pick(blank, last.pose, last.camera, x, y) : undefined;
  }

  dispose(): void {
    const { gl } = this;
    for (const texture of [this.shadowMap, this.print, this.flecks]) gl.deleteTexture(texture);
    for (const buffer of [this.moving, this.fixed, this.groundCorners]) gl.deleteBuffer(buffer);
    for (const shape of [this.boardShape, this.groundShape]) gl.deleteVertexArray(shape);
    gl.deleteFramebuffer(this.shadowTarget);
    for (const { id } of Object.values(this.programs)) gl.deleteProgram(id);
  }
}

/** Follows the line of sight through a point of the picture to the first piece it meets. */
export function pick(blank: Blank, pose: readonly Mat[], camera: Camera, x: number, y: number): Hit | undefined {
  const eye: Vec = [0, 0, camera.distance];
  const way: Vec = [(x - camera.centre[0]) / camera.scale, -(y - camera.centre[1]) / camera.scale, -camera.distance];
  let nearest = Number.POSITIVE_INFINITY;
  let hit: Hit | undefined;
  blank.facets.forEach((facet, index) => {
    const mat = join(camera.view, pose[index]);
    const up = applyTurn(mat, [0, 0, 1]);
    const home: Vec = [mat[12], mat[13], mat[14]];
    const slant = dot(up, way);
    if (Math.abs(slant) < 1e-9) return;
    const far = dot(up, minus(home, eye)) / slant;
    if (far <= 0 || far >= nearest) return;
    const place = minus([way[0] * far, way[1] * far, eye[2] + way[2] * far], home);
    const point: Point = [dot(place, [mat[0], mat[1], mat[2]]), -dot(place, [mat[4], mat[5], mat[6]])];
    if (!contains(facet.outline, point) || facet.holes.some((hole) => contains(hole, point))) return;
    nearest = far;
    hit = { panel: facet.panel, facet: index, point, front: slant < 0 };
  });
  return hit;
}

const undoTurn = (m: Mat): Mat => [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, 0, 0, 0, 1];

/** Perspective that leaves everything at z = 0 at its exact size and place on the canvas. */
function lensOf({ scale, centre, distance }: Camera, width: number, height: number, reach: number): Float32Array {
  const near = Math.max(distance * 0.04, distance - reach * 1.6);
  const far = distance + reach * 6;
  const a = (far + near) / (far - near);
  const b = (-2 * far * near) / (far - near);
  const sx = (2 * centre[0]) / width - 1;
  const sy = 1 - (2 * centre[1]) / height;
  return Float32Array.from([(2 * scale * distance) / width, 0, 0, 0, 0, (2 * scale * distance) / height, 0, 0, -sx, -sy, -a, -1, sx * distance, sy * distance, a * distance + b, distance]);
}

/** Looks from the lamp at everything within a distance of a point. */
function lampOver(middle: Vec, reach: number): Float32Array {
  const z = lamp;
  const long = Math.hypot(z[2], z[0]);
  const x: Vec = [z[2] / long, 0, -z[0] / long];
  const y: Vec = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const k = 1 / reach;
  return Float32Array.from([x[0] * k, y[0] * k, -z[0] * k, 0, x[1] * k, y[1] * k, -z[1] * k, 0, x[2] * k, y[2] * k, -z[2] * k, 0, -dot(x, middle) * k, -dot(y, middle) * k, dot(z, middle) * k, 1]);
}

function turning(loop: readonly Point[]): number {
  return loop.reduce((sum, [x1, y1], index) => {
    const [x2, y2] = loop[(index + 1) % loop.length];
    return sum + x1 * y2 - x2 * y1;
  }, 0);
}

// biome-ignore lint/correctness/useHookAtTopLevel: this is a call of WebGL, not a hook
const switchTo = (gl: WebGL2RenderingContext, { id }: Program): void => gl.useProgram(id);
type Program = { id: WebGLProgram; at: (name: string) => WebGLUniformLocation | null };
function program(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program {
  const id = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind);
    if (!shader) throw new Error("The graphics card gave no shader.");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(id, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(id);
  if (!gl.getProgramParameter(id, gl.LINK_STATUS)) throw new Error(`The box cannot be drawn: ${gl.getProgramInfoLog(id) ?? "unknown shader error"}`);
  const known = new Map<string, WebGLUniformLocation | null>();
  return {
    id,
    at: (name) => {
      if (!known.has(name)) known.set(name, gl.getUniformLocation(id, name));
      return known.get(name) ?? null;
    },
  };
}

function emptyTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  return texture;
}
function fill(gl: WebGL2RenderingContext, texture: WebGLTexture, source: TexImageSource, repeat: boolean): void {
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
  if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number));
}
