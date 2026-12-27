import { cross, dot, normalize, sub, type V2, type V3 } from "./math";

export interface Face {
  p: [V3, V3, V3];
  uv: [V2, V2, V2];
  color: V3;
  normal: V3;
  label: string;
  material: "matte" | "tiles" | "lit" | "sea";
}
export type Mesh = Face[];
export const rgb = (hex: number): V3 => [
  (hex >> 16) & 255,
  (hex >> 8) & 255,
  hex & 255,
];

export function triangle(
  a: V3,
  b: V3,
  c: V3,
  color: number,
  label: string,
  material: Face["material"] = "matte",
  uv: Face["uv"] = [
    [0, 0],
    [1, 0],
    [0, 1],
  ],
): Face {
  const raw = cross(sub(b, a), sub(c, a));
  if (dot(raw, raw) < 1e-20) throw new RangeError("Triangle area is zero");
  return {
    p: [a, b, c],
    uv,
    normal: normalize(raw),
    color: rgb(color),
    label,
    material,
  };
}
