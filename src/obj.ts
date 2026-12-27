import { triangle, type Mesh } from "./geometry";
import { add, mul, sub, type V2, type V3 } from "./math";

// A deliberately small OBJ subset. Nothing here follows external mtllib paths.
export function parseObj(text: string): Mesh {
  if (text.length > 2_000_000) throw new Error("OBJ exceeds the 2 MB limit");
  const points: V3[] = [],
    uvs: V2[] = [];
  const min: V3 = [Infinity, Infinity, Infinity],
    max: V3 = [-Infinity, -Infinity, -Infinity];
  type Corner = [number, number | undefined];
  const faces: [Corner, Corner, Corner, number][] = [];
  const lines = text.split(/\r?\n/);
  function index(raw: string, size: number, line: number) {
    if (!/^[+-]?\d+$/.test(raw))
      throw new Error("Invalid index at line " + line);
    const i = Number(raw);
    const j = i > 0 ? i - 1 : size + i;
    if (j < 0 || j >= size)
      throw new Error("Out-of-range OBJ index at line " + line);
    return j;
  }
  for (const [i, source] of lines.entries()) {
    const line = i + 1;
    const [name, ...args] = source.split("#")[0].trim().split(/\s+/);
    if (name === "v" || name === "vt") {
      const n = name === "v" ? 3 : 2;
      const values = args.slice(0, n).map(Number);
      if (
        values.length < n ||
        values.some((x) => !Number.isFinite(x) || Math.abs(x) > 1e9)
      )
        throw new Error("Invalid vertex at line " + line);
      if (name === "vt") {
        uvs.push(values as V2);
        continue;
      }
      for (let j = 0; j < 3; j++) {
        min[j] = Math.min(min[j], values[j]);
        max[j] = Math.max(max[j], values[j]);
      }
      points.push(values as V3);
    } else if (name === "f") {
      if (args.length < 3) throw new Error("Incomplete face at line " + line);
      if (faces.length + args.length - 2 > 12000)
        throw new Error("Limit is 12,000 triangles");
      const corners = args.map((s): Corner => {
        const [p, uv] = s.split("/");
        return [
          index(p, points.length, line),
          uv ? index(uv, uvs.length, line) : undefined,
        ];
      });
      for (let k = 1; k < corners.length - 1; k++)
        faces.push([corners[0], corners[k], corners[k + 1], line]);
    }
  }
  if (!faces.length) throw new Error("No faces in OBJ");
  const extent = Math.max(...sub(max, min));
  if (extent < 1e-8) throw new Error("Empty bounding box");
  const center = mul(add(min, max), 0.5);
  const norm = points.map((p) => mul(sub(p, center), 4 / extent));
  const mesh: Mesh = [];
  for (const [a, b, c, line] of faces) {
    const uv = (k: Corner, i: number): V2 =>
      k[1] === undefined ? [i === 1 ? 1 : 0, i === 2 ? 1 : 0] : uvs[k[1]];
    try {
      mesh.push(
        triangle(
          norm[a[0]],
          norm[b[0]],
          norm[c[0]],
          0xef785c,
          "OBJ · " + line,
          "matte",
          [uv(a, 0), uv(b, 1), uv(c, 2)],
        ),
      );
    } catch {
      throw new Error("Degenerate face at line " + line);
    }
  }
  return mesh;
}
