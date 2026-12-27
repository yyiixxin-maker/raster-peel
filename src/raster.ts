import { clip, vertices, type Vertex, type Triple } from "./clip";
import type { Face, Mesh } from "./geometry";
import {
  clamp,
  dot,
  mul,
  sub,
  type V2,
  type V3,
  type V4,
  type View,
} from "./math";

const offsets: Record<1 | 4, V2[]> = {
  1: [[0.5, 0.5]],
  4: [
    [0.375, 0.125],
    [0.875, 0.375],
    [0.125, 0.625],
    [0.625, 0.875],
  ],
};
export interface Point {
  x: number;
  y: number;
  z: number;
  iw: number;
  basis: V3;
}
export interface Primitive {
  v: Triple<Point>;
  id: number;
  normal: V3;
  face: Face;
  area: number;
  inside: Triple<boolean>;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
export interface Hit {
  id: number;
  label: string;
  weights: V3;
  uv: V2;
  z: number;
  won: boolean;
  nearer: boolean;
  normal: V3;
  primitive: Primitive;
}

// Eight subpixel bits keep shared-edge decisions identical. With the buffer
// limits below every edge product is exactly representable as a JS number.
const snap = (v: number) => Math.round(v * 256) / 256;
function screen(p: Vertex, width: number, height: number): Point {
  const [x, y, z, w] = p.position;
  return {
    x: snap((x / w + 1) * width * 0.5),
    y: snap((1 - y / w) * height * 0.5),
    z: (z / w + 1) * 0.5,
    iw: 1 / w,
    basis: p.basis,
  };
}
export const edge = (a: Point, b: Point, x: number, y: number) =>
  (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
// Screen y points down. Winding is made positive after projection.
const topLeft = (a: Point, b: Point) => b.y < a.y || (b.y === a.y && b.x > a.x);
const allow = (d: number, inclusive: boolean) =>
  d > 0 || (d === 0 && inclusive);

export function project(
  mesh: Mesh,
  camera: View,
  width: number,
  height: number,
): Primitive[] {
  const out: Primitive[] = [];
  mesh.forEach((face, id) => {
    const p = face.p.map(camera.project) as Triple<V4>;
    const normal =
      dot(face.normal, sub(camera.eye, face.p[0])) < 0
        ? mul(face.normal, -1)
        : face.normal;
    for (const poly of clip(vertices(p))) {
      if (poly.some((q) => q.position[3] <= 1e-10)) continue;
      const a = screen(poly[0], width, height);
      let b = screen(poly[1], width, height),
        c = screen(poly[2], width, height);
      let area = edge(a, b, c.x, c.y);
      if (area === 0) continue;
      if (area < 0) {
        [b, c] = [c, b];
        area = -area;
      }
      const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
      const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
      const x1 = Math.min(width, Math.ceil(Math.max(a.x, b.x, c.x)));
      const y1 = Math.min(height, Math.ceil(Math.max(a.y, b.y, c.y)));
      out.push({
        v: [a, b, c],
        id,
        normal,
        face,
        area,
        inside: [topLeft(b, c), topLeft(c, a), topLeft(a, b)],
        x0,
        x1,
        y0,
        y1,
      });
    }
  });
  return out;
}

// Per-sample z/w is affine in screen coordinates. Attributes are not.
function depth(
  a: Point,
  b: Point,
  c: Point,
  l0: number,
  l1: number,
  l2: number,
  area: number,
) {
  return Math.fround(clamp((a.z * l0 + b.z * l1 + c.z * l2) / area));
}

export function interpolate(
  t: Primitive,
  x: number,
  y: number,
  perspective: boolean,
  out: V3,
): V3 {
  const [a, b, c] = t.v;
  const p = edge(b, c, x, y) * (perspective ? a.iw : 1);
  const q = edge(c, a, x, y) * (perspective ? b.iw : 1);
  const r = edge(a, b, x, y) * (perspective ? c.iw : 1);
  const inv = 1 / (p + q + r);
  for (let k = 0; k < 3; k++)
    out[k] = (a.basis[k] * p + b.basis[k] * q + c.basis[k] * r) * inv;
  return out;
}
export function weighted(values: Triple<V2> | Triple<V3>, k: number, w: V3) {
  return values[0][k] * w[0] + values[1][k] * w[1] + values[2][k] * w[2];
}

export class Buffer3D {
  readonly depth: Float32Array;
  readonly owner: Int32Array;
  readonly counts: Uint16Array;
  readonly samples: V2[];
  primitives: Primitive[] = [];
  covered = 0;
  tests = 0;
  constructor(
    readonly width: number,
    readonly height: number,
    readonly rate: 1 | 4,
  ) {
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 1 ||
      height < 1 ||
      width > 4096 ||
      height > 4096 ||
      ![1, 4].includes(rate) ||
      width * height * rate > 12_000_000
    )
      throw new RangeError("Unsupported framebuffer dimensions");
    const size = width * height * rate;
    this.depth = new Float32Array(size).fill(Infinity);
    this.owner = new Int32Array(size).fill(-1);
    this.counts = new Uint16Array(size);
    this.samples = offsets[rate];
  }

  draw(mesh: Mesh, camera: View) {
    this.primitives = project(mesh, camera, this.width, this.height);
    this.owner.fill(-1);
    this.depth.fill(Infinity);
    this.counts.fill(0);
    this.covered = 0;
    this.tests = 0;
    this.primitives.forEach((t, i) => {
      const [a, b, c] = t.v,
        [ia, ib, ic] = t.inside;
      for (let s = 0; s < this.rate; s++) {
        const [dx, dy] = this.samples[s];
        for (let y = t.y0; y < t.y1; y++) {
          let p = edge(b, c, t.x0 + dx, y + dy),
            q = edge(c, a, t.x0 + dx, y + dy),
            r = edge(a, b, t.x0 + dx, y + dy);
          let idx = (y * this.width + t.x0) * this.rate + s;
          for (let x = t.x0; x < t.x1; x++) {
            if (allow(p, ia) && allow(q, ib) && allow(r, ic)) {
              this.tests++;
              if (this.counts[idx] < 65535) this.counts[idx]++;
              const z = depth(a, b, c, p, q, r, t.area);
              if (z < this.depth[idx]) {
                if (this.owner[idx] === -1) this.covered++;
                this.depth[idx] = z;
                this.owner[idx] = i;
              }
            }
            p += b.y - c.y;
            q += c.y - a.y;
            r += a.y - b.y;
            idx += this.rate;
          }
        }
      }
    });
    return this;
  }

  /** Replay a single sample. Rejected fragments need no full-frame history. */
  trace(x: number, y: number, s: number, perspective = true): Hit[] {
    if (
      ![x, y, s].every(Number.isInteger) ||
      x < 0 ||
      y < 0 ||
      x >= this.width ||
      y >= this.height ||
      s < 0 ||
      s >= this.rate
    )
      throw new RangeError("Sample outside framebuffer");
    const px = x + this.samples[s][0],
      py = y + this.samples[s][1];
    const winner = this.owner[(y * this.width + x) * this.rate + s];
    const hits: Hit[] = [];
    let nearest = Infinity;
    this.primitives.forEach((t, i) => {
      if (x < t.x0 || x >= t.x1 || y < t.y0 || y >= t.y1) return;
      const [a, b, c] = t.v;
      const p = edge(b, c, px, py),
        q = edge(c, a, px, py),
        r = edge(a, b, px, py);
      if (
        !allow(p, t.inside[0]) ||
        !allow(q, t.inside[1]) ||
        !allow(r, t.inside[2])
      )
        return;
      const z = depth(a, b, c, p, q, r, t.area);
      const weights = interpolate(t, px, py, perspective, [0, 0, 0]);
      const uv: V2 = [
        weighted(t.face.uv, 0, weights),
        weighted(t.face.uv, 1, weights),
      ];
      hits.push({
        id: t.id,
        label: t.face.label,
        weights,
        uv,
        z,
        won: winner === i,
        nearer: z < nearest,
        normal: t.normal,
        primitive: t,
      });
      nearest = Math.min(nearest, z);
    });
    return hits;
  }
}
