import type { Mesh } from "./geometry";
import {
  add,
  clamp,
  dot,
  mul,
  normalize,
  view,
  type V3,
  type View,
} from "./math";
import {
  Buffer3D,
  edge,
  interpolate,
  weighted,
  type Primitive,
} from "./raster";

export const keyLight = normalize([-0.55, 1, 0.45]);
export type Pass = "color" | "normal" | "depth" | "overdraw" | "wire";
export interface Settings {
  pass: Pass;
  perspective: boolean;
  shadows: boolean;
}

/** Orthographic depth pass. The light does not move when the camera orbits. */
export class ShadowMap {
  readonly camera: View;
  readonly buffer: Buffer3D;
  constructor(
    mesh: Mesh,
    readonly radius = 4.8,
    readonly center: V3 = [0, 1, 0],
    size = 640,
  ) {
    this.camera = view(
      {
        eye: add(center, mul(keyLight, 10)),
        target: center,
        near: 0.1,
        far: 20.1,
        fov: 1,
        orthoHalfHeight: radius,
      },
      1,
    );
    this.buffer = new Buffer3D(size, size, 1).draw(mesh, this.camera);
  }
  occlusion(x: number, y: number, z: number, slope: number) {
    const { right, up, forward, eye } = this.camera;
    const side = this.buffer.width;
    x -= eye[0];
    y -= eye[1];
    z -= eye[2];
    const px =
      ((x * right[0] + y * right[1] + z * right[2]) / this.radius + 1) *
        side *
        0.5 -
      0.5;
    const py =
      (1 - (x * up[0] + y * up[1] + z * up[2]) / this.radius) * side * 0.5 -
      0.5;
    const depth = (x * forward[0] + y * forward[1] + z * forward[2] - 0.1) / 20;
    const ix = Math.floor(px),
      iy = Math.floor(py);
    if (ix < 0 || iy < 0 || ix >= side - 1 || iy >= side - 1) return 0;
    const bias = (this.radius / side) * (0.08 + 0.25 * slope);
    const j = iy * side + ix,
      fx = px - ix,
      fy = py - iy,
      d = this.buffer.depth;
    return (
      ((d[j] < depth - bias ? 1 - fx : 0) +
        (d[j + 1] < depth - bias ? fx : 0)) *
        (1 - fy) +
      ((d[j + side] < depth - bias ? 1 - fx : 0) +
        (d[j + side + 1] < depth - bias ? fx : 0)) *
        fy
    );
  }
}

function distanceToEdge(t: Primitive, x: number, y: number) {
  const [a, b, c] = t.v;
  return Math.min(
    edge(a, b, x, y) / Math.hypot(a.x - b.x, a.y - b.y),
    edge(b, c, x, y) / Math.hypot(b.x - c.x, b.y - c.y),
    edge(c, a, x, y) / Math.hypot(c.x - a.x, c.y - a.y),
  );
}
const heat: V3[] = [
  [28, 50, 102],
  [64, 130, 216],
  [66, 198, 187],
  [252, 213, 94],
  [243, 117, 77],
  [190, 48, 91],
  [104, 23, 84],
];

export function resolve(
  buffer: Buffer3D,
  settings: Settings,
  shadows?: ShadowMap,
  probe?: { x: number; y: number; sample: number },
): Uint8ClampedArray {
  const { width: w, height: h, rate } = buffer;
  const image = new Uint8ClampedArray(probe ? 4 : w * h * 4);
  const x0 = probe?.x ?? 0,
    y0 = probe?.y ?? 0,
    s0 = probe?.sample ?? 0;
  if (
    probe &&
    (![x0, y0, s0].every(Number.isInteger) ||
      x0 < 0 ||
      y0 < 0 ||
      s0 < 0 ||
      x0 >= w ||
      y0 >= h ||
      s0 >= rate)
  )
    throw new RangeError("Probe outside framebuffer");
  const sampleCount = probe ? 1 : rate;
  const weights: V3 = [0, 0, 0],
    affine: V3 = [0, 0, 0];
  let near = 1,
    far = 0;
  if (settings.pass === "depth")
    for (const z of buffer.depth)
      if (Number.isFinite(z)) {
        if (z < near) near = z;
        if (z > far) far = z;
      }
  const lights = buffer.primitives.map((p) => clamp(dot(keyLight, p.normal)));
  for (let y = y0; y < (probe ? y0 + 1 : h); y++)
    for (let x = x0; x < (probe ? x0 + 1 : w); x++) {
      const base = y * w + x,
        j = base * rate;
      let r = 0,
        g = 0,
        b = 0;
      for (let s = s0; s < s0 + sampleCount; s++) {
        const idx = j + s,
          id = buffer.owner[idx];
        if (id < 0) {
          const dx = x / w - 0.5,
            dy = y / h - 0.46;
          const v = clamp(1.1 - 1.8 * dx * dx - 1.55 * dy * dy);
          r += 202 + 36 * v;
          g += 205 + 32 * v;
          b += 227 + 21 * v;
          continue;
        }
        const t = buffer.primitives[id],
          n = t.normal;
        if (settings.pass === "normal") {
          r += 127.5 * (1 + n[0]);
          g += 127.5 * (1 + n[1]);
          b += 127.5 * (1 + n[2]);
          continue;
        }
        if (settings.pass === "depth") {
          const shade = 1 - (buffer.depth[idx] - near) / (far - near || 1);
          r += 40 + 217 * shade;
          g += 35 + 205 * shade;
          b += 82 + 114 * shade;
          continue;
        }
        if (settings.pass === "overdraw") {
          const color = heat[Math.min(heat.length - 1, buffer.counts[idx] - 1)];
          r += color[0];
          g += color[1];
          b += color[2];
          continue;
        }
        const px = x + buffer.samples[s][0],
          py = y + buffer.samples[s][1];
        if (settings.pass === "wire") {
          const shade = distanceToEdge(t, px, py) < 0.67 ? 0 : 1;
          r += 40 + shade * 156;
          g += 31 + shade * 177;
          b += 85 + shade * 158;
          continue;
        }
        const { p, color, material, uv } = t.face;
        const diffuse = lights[id];
        interpolate(t, px, py, true, weights);
        const wx = weighted(p, 0, weights),
          wy = weighted(p, 1, weights),
          wz = weighted(p, 2, weights);
        const occult =
          shadows && settings.shadows && diffuse > 0
            ? shadows.occlusion(wx, wy, wz, 1 - diffuse)
            : 0;
        const light = diffuse * (1 - 0.88 * occult);
        const sky = 0.5 + n[1] * 0.5;
        let red = color[0],
          green = color[1],
          blue = color[2];
        if (material === "tiles") {
          const bary = settings.perspective
            ? weights
            : interpolate(t, px, py, false, affine);
          const u = weighted(uv, 0, bary),
            v = weighted(uv, 1, bary);
          const a = Math.floor(u),
            c = Math.floor(v);
          const line = Math.min(u - a, v - c, a + 1 - u, c + 1 - v) < 0.025;
          if (line) {
            red = 92;
            green = 89;
            blue = 122;
          } else if ((a + c) & 1) {
            red = 65;
            green = 79;
            blue = 149;
          }
        }
        if (material === "lit") {
          r += red;
          g += green;
          b += blue;
          continue;
        }
        if (material === "sea") {
          const ripple = Math.sin(wx * 6 + wz * 4) + Math.cos(wz * 9);
          green += ripple * 3;
          blue += ripple * 3;
        }
        const indirect = 0.38 + sky * 0.28;
        r += red * (indirect + light * 0.52) + 9 * (1 - light);
        g += green * (indirect + light * 0.46) + 8 * (1 - light);
        b += blue * (indirect + 0.085 + light * 0.3) + 23 * (1 - light);
      }
      const index = probe ? 0 : base * 4;
      image[index] = r / sampleCount;
      image[index + 1] = g / sampleCount;
      image[index + 2] = b / sampleCount;
      image[index + 3] = 255;
    }
  return image;
}
