import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clip, vertices } from "../src/clip";
import { triangle } from "../src/geometry";
import {
  view,
  orbit,
  sub,
  cross,
  dot,
  add,
  mul,
  type V4,
  type V3,
} from "../src/math";
import { Buffer3D, interpolate } from "../src/raster";
import { resolve, ShadowMap } from "../src/shade";
import { parseObj } from "../src/obj";
import { courtyard, lighthouse } from "../src/scenes";

const camera = view(
  { eye: [0, 0, 0], target: [0, 0, -1], near: 1, far: 11, fov: Math.PI / 2 },
  1,
);
const t = (a: V3, b: V3, c: V3, label = "triangle") =>
  triangle(a, b, c, 0xc1d2e3, label);
const close = (a: number, b: number, eps = 1e-8) =>
  assert.ok(Math.abs(a - b) < eps, a + " ≠ " + b);
const quad = (s: number, z: number) => {
  const a: V3 = [-s, -s, z],
    b: V3 = [s, -s, z],
    c: V3 = [s, s, z],
    d: V3 = [-s, s, z];
  return [t(a, b, c), t(a, c, d)];
};

test("near, far and principal point map to the right coordinates", () => {
  const near = camera.project([0, 0, -1]),
    far = camera.project([0, 0, -11]);
  close(near[2] / near[3], -1);
  close(far[2] / far[3], 1);
  close(near[0], 0);
  close(near[1], 0);
  assert.throws(() => view(orbit(0, 0, 0, [0, 0, 0]), 1));
  assert.throws(() => view(orbit(0, 0, 2, [0, 0, 0]), 0));
});

test("each homogeneous plane clips and preserves input vertex weights", () => {
  for (let axis = 0; axis < 3; axis++)
    for (const sign of [-1, 1]) {
      const a: V4 = [-0.8, -0.1, 0.15, 1],
        b: V4 = [0.3, 0.1, -0.2, 1],
        c: V4 = [-0.4, 0.8, 0, 1];
      a[axis] = 2 * sign;
      const clipped = clip(vertices([a, b, c]));
      assert.equal(clipped.length, 2);
      for (const tri of clipped)
        for (const v of tri) {
          const [x, y, z, w] = v.position;
          assert.ok(
            Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) <= w + 1e-12,
          );
          close(
            v.basis.reduce((p, q) => p + q, 0),
            1,
          );
          for (let i = 0; i < 4; i++)
            close(
              v.position[i],
              a[i] * v.basis[0] + b[i] * v.basis[1] + c[i] * v.basis[2],
            );
        }
    }
});

test("a triangle behind the eye is removed and a near-plane crossing survives", () => {
  const behind = t([-0.5, -0.5, 3], [0.5, -0.5, 3], [0, 0.5, 3]);
  const crossing = t([-0.8, -0.5, -2], [0.8, -0.5, -2], [0, 1, 0.2]);
  const b = new Buffer3D(50, 50, 4).draw([behind, crossing], camera);
  assert.ok(b.covered > 0);
  assert.ok(b.primitives.every((p) => p.id === 1));
  assert.ok(b.depth.every((z) => z === Infinity || (z >= 0 && z <= 1)));
});

for (const rate of [1, 4] as const) {
  test("shared diagonal is covered exactly once at " + rate + "×", () => {
    for (const extent of [1, 4]) {
      const b = new Buffer3D(64, 64, rate).draw(quad(extent, -2), camera);
      const side = extent === 1 ? 32 : 64;
      assert.equal(b.covered, side * side * rate);
      assert.equal(b.tests, b.covered);
      assert.ok(b.counts.every((v) => v <= 1));
    }
  });
}

test("screen winding reversal leaves coverage unchanged", () => {
  const [a, b, c] = quad(1, -2)[0].p;
  const normal = new Buffer3D(39, 39, 4).draw([t(a, b, c)], camera);
  const reversed = new Buffer3D(39, 39, 4).draw([t(b, a, c)], camera);
  assert.deepEqual(normal.owner, reversed.owner);
  assert.deepEqual(normal.depth, reversed.depth);
});

test("depth test selects nearest fragment independent of submission order", () => {
  const [f] = quad(1, -3),
    [n] = quad(1, -2);
  for (const list of [
    [f, n],
    [n, f],
  ]) {
    const b = new Buffer3D(40, 40, 1).draw(list, camera);
    const hits = b.trace(22, 21, 0);
    assert.equal(hits.length, 2);
    const final = hits.find((h) => h.won)!;
    assert.equal(final.primitive.face, n);
    close(final.z, 0.55, 1e-6);
    assert.equal(hits[1].nearer, list[1] === n);
  }
});

test("a strict depth tie keeps the first submitted triangle", () => {
  const [a] = quad(1, -2);
  const b = new Buffer3D(40, 40, 1).draw([a, a], camera);
  const hits = b.trace(22, 21, 0);
  assert.equal(hits.filter((h) => h.won).length, 1);
  assert.ok(hits[0].won && !hits[1].nearer);
});

test("perspective correction divides weights by clip w", () => {
  const f = t([-1, -1, -2], [2, -2, -4], [0, 4, -8]);
  const [prim] = new Buffer3D(100, 100, 1).draw([f], camera).primitives;
  const correct = interpolate(prim, 50, 50, true, [0, 0, 0]);
  const affine = interpolate(prim, 50, 50, false, [0, 0, 0]);
  [0.25, 0.25, 0.5].forEach((v, i) => close(affine[i], v));
  [0.5, 0.25, 0.25].forEach((v, i) => close(correct[i], v));
});

test("subpixel replay matches the bulk raster pass on every sample", () => {
  const mesh = [
    ...quad(1.9, -3),
    t([-0.4, -1.5, -1.4], [0.6, -0.7, -1.2], [0.2, 2, -0.6]),
  ];
  const b = new Buffer3D(32, 32, 4).draw(mesh, camera);
  for (let j = 0; j < b.owner.length; j++) {
    const x = (j >> 2) % 32,
      y = j >> 7,
      s = j % 4;
    const hits = b.trace(x, y, s);
    assert.equal(hits.length, b.counts[j]);
    const win = hits.find((h) => h.won);
    assert.equal(win?.z ?? Infinity, b.depth[j]);
    if (!win) {
      assert.equal(b.owner[j], -1);
      continue;
    }
    assert.equal(win.primitive, b.primitives[b.owner[j]]);
    close(
      win.weights.reduce((a, b) => a + b, 0),
      1,
    );
    const world = win.primitive.face.p.reduce(
      (p, v, i) => add(p, mul(v, win.weights[i])),
      [0, 0, 0] as V3,
    );
    const q = camera.project(world);
    close((q[0] / q[3] + 1) * 16, x + b.samples[s][0], 0.003);
    close((1 - q[1] / q[3]) * 16, y + b.samples[s][1], 0.003);
  }
});

test("an independent ray/plane intersection agrees with unprojected depth", () => {
  const face = t([-0.9, -0.8, -2], [1.4, -1.2, -3], [0, 2, -5]);
  const b = new Buffer3D(100, 100, 1).draw([face], camera);
  const [a, p, q] = face.p,
    n = cross(sub(p, a), sub(q, a));
  let count = 0;
  for (let y = 0; y < 100; y++)
    for (let x = 0; x < 100; x++) {
      const z = b.depth[y * 100 + x];
      if (z === Infinity) continue;
      const dir: V3 = [(x + 0.5) / 50 - 1, 1 - (y + 0.5) / 50, -1];
      const distance = dot(n, a) / dot(n, dir);
      const coord = camera.project(mul(dir, distance));
      close(z, 0.5 + (0.5 * coord[2]) / coord[3], 0.00002);
      count++;
    }
  assert.ok(count > 700);
});

test("an edge can cover just two of the four samples", () => {
  const tri = t([-2, 2, -2], [-1.5, 2, -2], [-2, 1.5, -2]);
  const b = new Buffer3D(8, 8, 4).draw([tri], camera);
  assert.equal(b.covered, 2);
  const pix = resolve(b, { pass: "normal", perspective: true, shadows: false });
  assert.ok(pix[0] > 127 && pix[0] < 230);
  const individual = b.samples.map((_, sample) =>
    resolve(
      b,
      { pass: "normal", perspective: true, shadows: false },
      undefined,
      { x: 0, y: 0, sample },
    ),
  );
  assert.equal(new Set(individual.map((v) => v[0])).size, 2);
  for (let k = 0; k < 3; k++)
    close(individual.reduce((v, x) => v + x[k], 0) / 4, pix[k], 1.1);
});

test("overdraw, depth, normal, edges and shaded colors remain distinct", () => {
  const mesh = courtyard(),
    light = new ShadowMap(mesh, 4.8, [0, 1, 0], 120);
  const b = new Buffer3D(128, 128, 1).draw(
    mesh,
    view(orbit(0.26, 0.47, 10, [0, 0.3, 0]), 1),
  );
  const results = ["normal", "color", "overdraw", "depth", "wire"].map((pass) =>
    resolve(b, { pass, perspective: true, shadows: true }, light),
  );
  for (let i = 0; i < results.length; i++)
    for (let j = 0; j < i; j++)
      assert.ok(!results[i].every((v, k) => v === results[j][k]));
  const affine = resolve(
    b,
    { pass: "color", perspective: false, shadows: true },
    light,
  );
  const flat = resolve(
    b,
    { pass: "color", perspective: true, shadows: false },
    light,
  );
  assert.ok(affine.filter((v, i) => v !== results[1][i]).length > 200);
  assert.ok(flat.filter((v, i) => v !== results[1][i]).length > 100);
});

test("lighthouse fixture projects inside the frame", () => {
  const mesh = lighthouse();
  const b = new Buffer3D(320, 240, 4).draw(
    mesh,
    view(orbit(-0.43, 0.32, 14.1, [0, 1.05, 0], 32), 4 / 3),
  );
  assert.ok(mesh.length > 5000);
  assert.ok(b.covered > 70000 && b.covered < 110000);
  for (const p of b.primitives) {
    assert.ok(p.x0 > 0 && p.x1 < 320 && p.y0 > 0 && p.y1 < 240);
  }
});

test("bounds and invalid primitives are rejected", () => {
  assert.throws(() => new Buffer3D(5000, 5000, 4));
  assert.throws(() => new Buffer3D(11, 11, 1).trace(0, -1, 0));
  assert.throws(() => new Buffer3D(11, 11, 1).trace(0, 0, 1));
  assert.throws(() => t([1, 1, 1], [2, 2, 2], [3, 3, 3]));
});

test("OBJ handles convex faces, negative indices and per-corner coordinates", () => {
  assert.equal(parseObj(readFileSync("models/buoy.obj", "utf8")).length, 16);
  const [f] = parseObj(
    "v 1 0 0\nv 0 1 0\nv 0 0 0\nvt .25 .65\nf -3/1 -2/1 -1/1",
  );
  assert.deepEqual(f.uv[0], [0.25, 0.65]);
  for (const bad of [
    "",
    "v NaN 0 1",
    "f 1 2 3",
    "v 0 0 0\nf 1 1 1",
    "v 1 0 0\nf 1 1 0",
    "mtllib file.mtl",
    "x".repeat(2_000_001),
  ]) {
    assert.throws(() => parseObj(bad));
  }
});
