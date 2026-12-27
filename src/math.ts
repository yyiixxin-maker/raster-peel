export type V2 = [number, number];
export type V3 = [number, number, number];
export type V4 = [number, number, number, number];
export const add = (a: V3, b: V3): V3 => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];
export const sub = (a: V3, b: V3): V3 => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export function normalize(v: V3): V3 {
  const n = Math.hypot(...v);
  if (!Number.isFinite(n) || n < 1e-12)
    throw new RangeError("Degenerate vector");
  return mul(v, 1 / n);
}
export const clamp = (x: number, lo = 0, hi = 1) =>
  Math.max(lo, Math.min(hi, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export interface Camera {
  eye: V3;
  target: V3;
  near: number;
  far: number;
  fov: number;
  orthoHalfHeight?: number;
}
export interface View {
  eye: V3;
  forward: V3;
  right: V3;
  up: V3;
  aspect: number;
  project: (p: V3) => V4;
}
export function view(camera: Camera, aspect: number): View {
  const { eye, target, near, far, fov, orthoHalfHeight } = camera;
  if (
    ![...eye, ...target, near, far, fov, aspect, orthoHalfHeight ?? 1].every(
      Number.isFinite,
    ) ||
    near <= 0 ||
    far <= near ||
    aspect <= 0 ||
    fov <= 0 ||
    fov >= Math.PI ||
    (orthoHalfHeight ?? 1) <= 0
  ) {
    throw new RangeError("Invalid frustum");
  }
  const forward = normalize(sub(target, eye));
  const right = normalize(
    cross(forward, Math.abs(forward[1]) > 0.9999 ? [0, 0, 1] : [0, 1, 0]),
  );
  const up = cross(right, forward);
  const focal = 1 / (orthoHalfHeight ?? Math.tan(fov / 2));
  const project = (p: V3): V4 => {
    const d = sub(p, eye),
      z = dot(d, forward);
    const x = (dot(d, right) * focal) / aspect,
      y = dot(d, up) * focal;
    if (orthoHalfHeight !== undefined)
      return [x, y, (2 * z - near - far) / (far - near), 1];
    return [x, y, ((far + near) * z - 2 * near * far) / (far - near), z];
  };
  return { eye, forward, right, up, aspect, project };
}

export function orbit(
  yaw: number,
  pitch: number,
  distance: number,
  target: V3,
  fov = 36,
): Camera {
  const off: V3 = [
    Math.cos(pitch) * Math.sin(yaw),
    Math.sin(pitch),
    Math.cos(pitch) * Math.cos(yaw),
  ];
  return {
    eye: add(target, mul(off, distance)),
    target,
    fov: (fov * Math.PI) / 180,
    near: 0.18,
    far: 55,
  };
}
