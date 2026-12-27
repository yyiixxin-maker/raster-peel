/** Original low-poly scenes built from indexed rings, prisms and rods. */
import { add, cross, mul, normalize, sub, type V3 } from "./math";
import { triangle, type Face, type Mesh } from "./geometry";

type Material = Face["material"];
const tau = Math.PI * 2;
const at = (
  x: number,
  y: number,
  z: number,
  r: number,
  i: number,
  n: number,
): V3 => [x + Math.cos((tau * i) / n) * r, y, z + Math.sin((tau * i) / n) * r];

class Model {
  readonly faces: Mesh = [];
  tri(
    a: V3,
    b: V3,
    c: V3,
    col: number,
    label: string,
    mat: Material = "matte",
  ) {
    this.faces.push(triangle(a, b, c, col, label, mat));
  }
  quad(
    a: V3,
    b: V3,
    c: V3,
    d: V3,
    col: number,
    label: string,
    mat: Material = "matte",
  ) {
    this.tri(a, b, c, col, label, mat);
    this.tri(a, c, d, col, label, mat);
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    label: string,
    mat: Material = "matte",
  ) {
    const p: V3[] = [];
    for (let i = 0; i < 8; i++)
      p.push([
        x + (i & 1 ? 0.5 : -0.5) * w,
        y + (i & 2 ? 0.5 : -0.5) * h,
        z + (i & 4 ? 0.5 : -0.5) * d,
      ]);
    for (const [a, b, c, e] of [
      [0, 1, 3, 2],
      [4, 6, 7, 5],
      [0, 2, 6, 4],
      [1, 5, 7, 3],
      [0, 4, 5, 1],
      [2, 3, 7, 6],
    ])
      this.quad(p[a], p[b], p[c], p[e], color, label, mat);
  }
  ring(
    x: number,
    z: number,
    y: number,
    top: number,
    r: number,
    s: number,
    n: number,
    col: number,
    label: string,
    mat: Material = "matte",
  ) {
    for (let i = 0; i < n; i++) {
      const a = at(x, y, z, r, i, n),
        b = at(x, y, z, r, i + 1, n),
        c = at(x, top, z, s, i + 1, n),
        d = at(x, top, z, s, i, n);
      this.tri(a, b, c, col, label, mat);
      if (s > 0) {
        this.tri(a, c, d, col, label, mat);
        this.tri(d, c, [x, top, z], col, label, mat);
      }
      this.tri(b, a, [x, y, z], col, label, mat);
    }
  }
  rod(a: V3, b: V3, r: number, color: number, label: string, n = 6) {
    const direction = normalize(sub(b, a));
    const u = normalize(
      cross(direction, Math.abs(direction[1]) < 0.98 ? [0, 1, 0] : [1, 0, 0]),
    );
    const v = cross(direction, u);
    const point = (c: V3, i: number) =>
      add(
        c,
        add(
          mul(u, r * Math.cos((tau * i) / n)),
          mul(v, r * Math.sin((tau * i) / n)),
        ),
      );
    for (let i = 0; i < n; i++) {
      const p = point(a, i),
        q = point(a, i + 1),
        t = point(b, i + 1),
        s = point(b, i);
      this.quad(p, q, t, s, color, label);
      this.tri(p, q, a, color, label);
      this.tri(s, t, b, color, label);
    }
  }
}

const coral = 0xdf4939,
  white = 0xfff2d9,
  metal = 0x273653,
  gold = 0xffb838;
function tower(m: Model, x: number, z: number) {
  const label = "Beacon";
  m.ring(x, z, 0.18, 0.38, 0.78, 0.73, 16, 0xa2a2aa, "Foundation");
  m.ring(x, z, 0.38, 0.53, 0.7, 0.65, 16, metal, "Footing");
  for (let i = 0; i < 5; i++) {
    const y = 0.53 + i * 0.493;
    m.ring(
      x,
      z,
      y,
      y + 0.493,
      0.65 - i * 0.049,
      0.65 - (i + 1) * 0.049,
      16,
      i % 2 ? coral : white,
      label,
    );
  }
  for (let i = 0; i < 3; i++) {
    const y = 0.83 + i * 0.9,
      r = 0.64 - i * 0.091;
    if (i === 0) {
      m.box(x, 0.629, z + r - 0.003, 0.3, 0.51, 0.105, 0x243856, "Doorway");
      m.box(
        x,
        0.625,
        z + r + 0.061,
        0.236,
        0.46,
        0.033,
        0x345b74,
        "Beacon door",
      );
      m.box(
        x + 0.062,
        0.62,
        z + r + 0.088,
        0.032,
        0.032,
        0.023,
        gold,
        "Handle",
      );
      m.box(x, 0.364, z + r + 0.165, 0.425, 0.086, 0.244, 0xd9bb91, "Doorstep");
      continue;
    }
    m.box(x, y, z + r, 0.182, 0.3, 0.066, 0x343c55, "Window");
    m.box(x, y, z + r + 0.036, 0.11, 0.224, 0.012, 0x7ec0ca, "Window");
    m.box(x, y, z + r + 0.044, 0.135, 0.027, 0.012, white, "Window");
    m.box(x + r, y + 0.07, z, 0.066, 0.245, 0.14, metal, "Window");
  }
  m.ring(x, z, 2.96, 3.1, 0.43, 0.69, 20, metal, "Balcony");
  m.ring(x, z, 3.1, 3.17, 0.695, 0.695, 20, 0x303d54, "Balcony");
  m.ring(x, z, 3.17, 3.24, 0.4, 0.4, 12, coral, "Lantern room");
  m.ring(x, z, 3.24, 3.76, 0.36, 0.36, 12, 0xffc560, "Lantern room", "lit");
  for (let i = 0; i < 12; i++) {
    const a = at(x, 3.17, z, 0.64, i, 12),
      b = at(x, 3.44, z, 0.64, i, 12);
    m.rod(a, b, 0.017, metal, "Railing", 4);
    m.rod(b, at(x, 3.44, z, 0.64, i + 1, 12), 0.019, metal, "Railing", 4);
    if (i % 2 === 0)
      m.rod(
        at(x, 3.23, z, 0.36, i, 12),
        at(x, 3.77, z, 0.36, i, 12),
        0.03,
        metal,
        "Mullion",
        5,
      );
  }
  m.ring(x, z, 3.73, 3.8, 0.5, 0.5, 16, metal, "Eaves");
  m.ring(x, z, 3.8, 4.11, 0.51, 0.118, 16, coral, "Lantern roof");
  m.ring(x, z, 4.11, 4.19, 0.12, 0.085, 10, 0x902f36, "Cap");
  m.rod([x, 4.15, z], [x, 4.57, z], 0.026, metal, "Mast");
  m.tri(
    [x, 4.56, z],
    [x + 0.47, 4.46, z - 0.04],
    [x, 4.35, z],
    gold,
    "Signal flag",
  );
}

function cottage(m: Model, x: number, z: number) {
  const w = 0.62,
    y = 0.24,
    b = y + 0.71,
    t = b + 0.44,
    d = 0.46;
  m.box(x, y + 0.355, z, w * 2, 0.71, d * 2, 0xf7dcaf, "Station");
  for (const s of [-1, 1]) {
    const end = x + w * s;
    m.tri([end, b, z - d], [end, t, z], [end, b, z + d], white, "Gable");
    const front = z + s * (d + 0.13);
    m.quad(
      [x - w - 0.11, t + 0.035, z],
      [x + w + 0.11, t + 0.035, z],
      [x + w + 0.11, b - 0.075, front],
      [x - w - 0.11, b - 0.075, front],
      coral,
      "Clay roof",
    );
    for (let i = -5; i <= 5; i++) {
      const u = x + i * 0.124;
      m.rod(
        [u, t + 0.035, z],
        [u, b - 0.075, front],
        0.014,
        0xee5c45,
        "Roof tile",
        4,
      );
    }
    m.rod(
      [x - w - 0.11, b - 0.075, front],
      [x + w + 0.11, b - 0.075, front],
      0.032,
      0x8f3433,
      "Roof edge",
    );
    m.box(
      x + s * 0.405,
      y + 0.42,
      z + d + 0.01,
      0.25,
      0.26,
      0.04,
      metal,
      "Shutter",
    );
    m.box(
      x + s * 0.405,
      y + 0.42,
      z + d + 0.035,
      0.18,
      0.19,
      0.02,
      0x83babe,
      "Glass",
    );
    m.box(
      x + s * 0.405,
      y + 0.42,
      z + d + 0.05,
      0.022,
      0.22,
      0.012,
      white,
      "Window bar",
    );
  }
  m.box(x + w + 0.02, y + 0.43, z, 0.055, 0.25, 0.23, metal, "Side window");
  m.box(x + 0.32, 1.33, z - 0.18, 0.19, 0.53, 0.2, 0xbd693f, "Chimney");
  m.box(x + 0.32, 1.615, z - 0.18, 0.235, 0.075, 0.24, metal, "Chimney cap");
  m.box(x, y + 0.29, z + d + 0.02, 0.275, 0.58, 0.06, 0x2f6465, "Door");
  m.box(x + 0.087, y + 0.27, z + d + 0.054, 0.04, 0.04, 0.023, gold, "Handle");
  m.box(x, 0.291, z + d + 0.14, 0.43, 0.1, 0.21, 0xd7b68d, "Step");
}

function pine(m: Model, x: number, z: number, h: number) {
  const base = 0.2;
  m.ring(
    x,
    z,
    base,
    base + h * 0.49,
    h * 0.058,
    h * 0.045,
    6,
    0x714537,
    "Pine trunk",
  );
  for (let i = 0; i < 3; i++)
    m.ring(
      x,
      z,
      base + h * (0.17 + i * 0.21),
      base + h * (0.7 + i * 0.18),
      h * (0.34 - i * 0.07),
      0,
      7,
      [0x17574e, 0x24735e, 0x349475][i],
      "Pine",
    );
}

function terrain(m: Model) {
  let seed = 789;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  m.ring(0, 0, -0.92, -0.8, 3.06, 3.18, 40, 0x164268, "Deep water");
  m.ring(0, 0, -0.8, -0.38, 3.18, 3.18, 40, 0x237997, "Coast");
  m.ring(0, 0, -0.38, -0.32, 3.18, 3.16, 40, 0x41c4ca, "Sea", "sea");
  const n = 22,
    base: V3[] = [],
    shelf: V3[] = [],
    grass: V3[] = [];
  for (let i = 0; i < n; i++) {
    const radius = 1.98 + rand() * 0.35;
    base.push(at(0, -0.36, 0, radius + 0.18, i, n));
    shelf.push(at(0, 0.11 + rand() * 0.06, 0, radius, i, n));
    grass.push(at(0, 0.245, 0, radius - 0.13, i, n));
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    m.tri(
      base[i],
      shelf[i],
      base[j],
      [0x62617a, 0x505977, 0x877c82][i % 3],
      "Basalt",
    );
    m.tri(shelf[i], shelf[j], base[j], i % 2 ? 0x9e8d8a : 0x716d84, "Basalt");
    m.quad(shelf[i], shelf[j], grass[j], grass[i], 0x718d57, "Grass bank");
    m.tri(
      grass[i],
      grass[j],
      [0, 0.245, 0],
      [0xb5c765, 0xb6c764, 0xb4c365][i % 3],
      "Headland",
    );
    const [a, , c] = base[i],
      r = 0.09 + rand() * 0.19;
    if (i % 3 !== 2)
      m.ring(
        a,
        c,
        -0.355,
        -0.25 + rand() * 0.26,
        r * 1.4,
        r * 0.72,
        5,
        0x716d83,
        "Boulder",
      );
  }
  for (let i = 0; i < 50; i++) {
    const angle = rand() * tau,
      r = 2.44 + rand() * 0.54;
    const x = Math.cos(angle) * r,
      z = Math.sin(angle) * r;
    const dx = (rand() * 0.105 + 0.038) * Math.sin(angle),
      dz = -(rand() * 0.105 + 0.038) * Math.cos(angle);
    m.rod(
      [x - dx, -0.314, z - dz],
      [x + dx, -0.314, z + dz],
      0.008 + rand() * 0.01,
      i % 3 ? 0x9df6ef : 0xf0f6d7,
      "Foam",
      4,
    );
  }
  for (let i = 0; i < 32; i++) {
    const a = rand() * tau,
      r = 1.4 + rand() * 0.5;
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r;
    if (x < 1.24 && x > -0.2 && z > 0.5) continue;
    m.ring(
      x,
      z,
      0.23,
      0.3 + rand() * 0.065,
      0.06 + rand() * 0.06,
      0.038,
      5,
      i % 2 ? 0x689054 : 0x91b854,
      "Heather",
    );
  }
}

function dock(m: Model) {
  for (let i = 0; i < 10; i++) {
    const x = 0.71,
      z = 0.87 + i * 0.21;
    m.box(
      x,
      0.285 - Math.max(0, i - 5) * 0.045,
      z,
      0.61,
      0.07,
      0.195,
      i % 2 ? 0xbb7143 : 0xd68850,
      "Jetty",
    );
    if (i > 4 && i % 2 === 1)
      for (const s of [-1, 1]) {
        m.ring(
          x + s * 0.28,
          z,
          -0.34,
          0.55 - (i - 3) * 0.036,
          0.048,
          0.048,
          7,
          0x704434,
          "Piling",
        );
        m.ring(
          x + s * 0.28,
          z,
          0.51 - (i - 3) * 0.036,
          0.56 - (i - 3) * 0.036,
          0.05,
          0.05,
          7,
          white,
          "Piling cap",
        );
      }
  }
  for (let i = 0; i < 5; i++)
    m.box(
      -0.73 + i * 0.27,
      0.252,
      0.62 + i * 0.21,
      0.28,
      0.03,
      0.19,
      0xe3c994,
      "Path",
    );
  for (const z of [1.2, 1.41, 1.62]) {
    m.rod([-1.44, 0.28, z], [-1.44, 0.59, z], 0.033, white, "Fence");
  }
  m.rod([-1.44, 0.48, 1.14], [-1.44, 0.48, 1.66], 0.036, white, "Fence");
}

function gull(m: Model, p: V3, s: number) {
  for (const sign of [-1, 1]) {
    const mid = add(p, [s * 0.5 * sign, s * 0.18, 0]),
      tip = add(p, [s * sign, s * 0.04, s * 0.17]);
    const back = add(p, [sign * s * 0.5, s * 0.156, s * 0.21]);
    m.tri(p, mid, back, 0x595a79, "Gull");
    m.tri(mid, tip, back, 0x414464, "Gull");
  }
}

function skiff(m: Model, x: number, z: number) {
  const c: V3 = [x, -0.212, z];
  const bow: V3 = [x + 0.43, -0.19, z + 0.06],
    stern: V3 = [x - 0.4, -0.19, z - 0.06];
  for (const k of [-1, 1]) {
    const a: V3 = [x - 0.18, -0.21, z + k * 0.147],
      b: V3 = [x + 0.17, -0.21, z + k * 0.14];
    m.quad(stern, a, b, bow, white, "Skiff");
    m.tri(a, b, [x, -0.4, z], coral, "Hull");
    m.tri(a, stern, [x, -0.4, z], coral, "Hull");
    m.tri(b, bow, [x, -0.4, z], coral, "Hull");
  }
  m.rod(c, [x, 0.57, z], 0.014, metal, "Boat mast");
  m.tri(
    [x - 0.015, 0.5, z],
    [x - 0.015, -0.12, z],
    [x - 0.37, -0.12, z - 0.04],
    0xfffaf2,
    "Mainsail",
  );
  m.tri(
    [x + 0.026, 0.37, z],
    [x + 0.026, -0.12, z],
    [x + 0.304, -0.12, z + 0.04],
    gold,
    "Jib",
  );
}

export function lighthouse(): Mesh {
  const m = new Model();
  terrain(m);
  dock(m);
  skiff(m, -1.77, 2.08);
  tower(m, -0.76, -0.32);
  cottage(m, 0.85, -0.24);
  for (const [x, z, h] of [
    [-1.55, 0.59, 1.12],
    [-1.77, -0.22, 0.82],
    [1.3, -1, 0.96],
    [1.63, 0.36, 1.23],
    [1.61, 0.74, 0.74],
    [0.07, -1.34, 1.44],
    [-1.18, 1.2, 0.62],
  ])
    pine(m, x, z, h);
  gull(m, [1.33, 2.87, -0.28], 0.46);
  gull(m, [1.94, 3.38, -0.05], 0.31);
  gull(m, [-1.89, 3.01, 0.21], 0.27);
  return m.faces;
}

export function courtyard(): Mesh {
  const m = new Model();
  const a: V3 = [-2.7, 0, 2.45],
    b: V3 = [2.7, 0, 2.45],
    c: V3 = [2.7, 0, -3.2],
    d: V3 = [-2.7, 0, -3.2];
  m.faces.push(
    triangle(a, b, c, white, "Floor A", "tiles", [
      [0, 0],
      [12, 0],
      [12, 12],
    ]),
  );
  m.faces.push(
    triangle(a, c, d, white, "Floor B", "tiles", [
      [0, 0],
      [12, 12],
      [0, 12],
    ]),
  );
  m.box(0, -0.105, -0.375, 5.4, 0.206, 5.65, metal, "Slab");
  m.ring(-1.14, -1.46, 0, 1.96, 0.61, 0, 18, coral, "Cone");
  m.box(0.57, 0.565, -0.12, 1.13, 1.13, 1.13, gold, "Block");
  m.ring(0.8, -2.06, 0, 1.57, 0.42, 0.42, 12, 0x279d9d, "Column");
  return m.faces;
}
