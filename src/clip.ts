import { mix, type V3, type V4 } from "./math";

// Keep coordinates in the *input* triangle through all six clipping planes.
// This lets a clipped fragment still report three weights for the original face.
export interface Vertex {
  position: V4;
  basis: V3;
}
export type Triple<T> = [T, T, T];

export function vertices(p: Triple<V4>): Triple<Vertex> {
  return [
    { position: p[0], basis: [1, 0, 0] },
    { position: p[1], basis: [0, 1, 0] },
    { position: p[2], basis: [0, 0, 1] },
  ];
}

function crossing(a: Vertex, b: Vertex, da: number, db: number): Vertex {
  // Always traverse a crossing from inside to outside. Adjacent faces that
  // share an edge then compute matching intersection coordinates.
  if (da < 0) return crossing(b, a, db, da);
  const t = da / (da - db);
  const position = a.position.map((v, i) => mix(v, b.position[i], t)) as V4;
  const basis = a.basis.map((v, i) => mix(v, b.basis[i], t)) as V3;
  return { position, basis };
}

export function clip(input: Triple<Vertex>): Triple<Vertex>[] {
  let poly: Vertex[] = input;
  for (let axis = 0; axis < 3; axis++)
    for (const sign of [1, -1]) {
      const distance = (v: Vertex) => v.position[3] + sign * v.position[axis];
      if (!poly.length) return [];
      if (poly.every((v) => distance(v) >= 0)) continue;
      const next: Vertex[] = [];
      let prev = poly[poly.length - 1],
        dp = distance(prev);
      for (const curr of poly) {
        const d = distance(curr);
        if ((dp > 0 && d < 0) || (dp < 0 && d > 0))
          next.push(crossing(prev, curr, dp, d));
        if (d >= 0) next.push(curr);
        prev = curr;
        dp = d;
      }
      poly = next;
    }
  const result: Triple<Vertex>[] = [];
  for (let j = 1; j < poly.length - 1; j++)
    result.push([poly[0], poly[j], poly[j + 1]]);
  return result;
}
