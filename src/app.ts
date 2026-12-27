import { clamp, orbit, view, type V3 } from "./math";
import { Buffer3D } from "./raster";
import { resolve, ShadowMap, type Pass } from "./shade";
import { lighthouse, courtyard } from "./scenes";
import { parseObj } from "./obj";
import type { Mesh } from "./geometry";

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error("Missing UI element " + id);
  return element as T;
}
const canvas = el<HTMLCanvasElement>("sceneCanvas"),
  overlay = el<HTMLCanvasElement>("overlay");
const ctx = canvas.getContext("2d")!;
const outline = overlay.getContext("2d")!;
const scene = el<HTMLSelectElement>("scene"),
  file = el<HTMLInputElement>("file");
const aa = el<HTMLInputElement>("aa"),
  shadow = el<HTMLInputElement>("shadow"),
  persp = el<HTMLInputElement>("persp");
const passes = document.querySelectorAll<HTMLButtonElement>("[data-pass]");
let en = false,
  pass: Pass = "color",
  mesh: Mesh = [],
  imported: Mesh = [],
  light: ShadowMap;
let image: Uint8ClampedArray, frame: Buffer3D;
let yaw = 0,
  pitch = 0,
  zoom = 1,
  target: V3 = [0, 1, 0],
  baseDistance = 14;
let pickX = 0.43,
  pickY = 0.4,
  sample = 0;
let clicked = false;
const tr = (zh: string, english: string) => (en ? english : zh);
const hex = (channel: number) =>
  channel.toString(16).padStart(2, "0").toUpperCase();

function reset() {
  zoom = 1;
  sample = 0;
  clicked = false;
  if (scene.value === "tower") {
    yaw = -0.43;
    pitch = 0.32;
    target = [0, 1.05, 0];
    baseDistance = 14.1;
    pickX = 0.439;
    pickY = 0.483;
  } else if (scene.value === "courtyard") {
    yaw = 0.29;
    pitch = 0.42;
    target = [0, 0.16, 0];
    baseDistance = 12.6;
    pickX = 0.36;
    pickY = 0.67;
  } else {
    yaw = 0.63;
    pitch = 0.35;
    target = [0, 0, 0];
    baseDistance = 11.8;
    pickX = 0.5;
    pickY = 0.5;
  }
  draw();
}
function change() {
  mesh =
    scene.value === "tower"
      ? lighthouse()
      : scene.value === "courtyard"
        ? courtyard()
        : imported;
  light = new ShadowMap(mesh);
  el("perspLabel").hidden = scene.value !== "courtyard";
  reset();
}

function draw(preview = false) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  const scale = preview
    ? Math.min(0.63, 535 / w)
    : Math.min(1.5, Math.max(1, window.devicePixelRatio), 1150 / w, 950 / h);
  const width = Math.max(1, Math.round(w * scale)),
    height = Math.max(1, Math.round(h * scale));
  const aspect = width / height;
  const fit =
    scene.value === "tower"
      ? Math.max(1, 0.95 / aspect)
      : Math.max(1, 1.21 / aspect);
  const camera = orbit(yaw, pitch, (baseDistance * fit) / zoom, target, 32);
  const rate = aa.checked && !preview ? 4 : 1;
  frame = new Buffer3D(width, height, rate).draw(mesh, view(camera, aspect));
  // Start on an actual red/white boundary so the four samples tell a story.
  if (
    !preview &&
    !clicked &&
    scene.value === "tower" &&
    zoom === 1 &&
    yaw === -0.43 &&
    pitch === 0.32
  ) {
    const mid = Math.floor(width / 2 - (0.102 * height) / fit);
    let best = Infinity;
    for (let x = mid - 14; x <= mid + 14; x++)
      for (let y = Math.floor(height * 0.427); y < height * 0.49; y++) {
        const index = (y * width + x) * rate;
        const a = frame.primitives[frame.owner[index]];
        const b = frame.primitives[frame.owner[index + rate - 1]];
        const c = frame.primitives[frame.owner[index + rate]];
        if (
          a?.face.label !== "Beacon" ||
          b?.face.label !== "Beacon" ||
          c?.face.label !== "Beacon"
        )
          continue;
        const mix = a.face.color[1] !== b.face.color[1];
        if (!mix && a.face.color[1] === c.face.color[1]) continue;
        const score = (mix ? 0 : 100) + Math.abs(mid - x);
        if (score < best) {
          best = score;
          pickX = (x + 0.5) / width;
          pickY = (y + 0.5) / height;
        }
      }
  }
  canvas.width = overlay.width = width;
  canvas.height = overlay.height = height;
  paint(preview);
}
function paint(preview = false) {
  image = resolve(
    frame,
    { pass, perspective: persp.checked, shadows: shadow.checked && !preview },
    light,
  );
  const pixels = ctx.createImageData(frame.width, frame.height);
  pixels.data.set(image);
  ctx.putImageData(pixels, 0, 0);
  if (preview) return;
  updateInfo();
  inspect();
}
function updateInfo() {
  el("dimensions").textContent = frame.width + " × " + frame.height + " px";
  el("counter").textContent =
    mesh.length.toLocaleString("en-US") +
    tr(" 个三角形", " triangles") +
    "  ·  " +
    frame.tests.toLocaleString("en-US") +
    tr(" 次深度测试", " depth tests");
  const copy: Record<Pass, string> = {
    color:
      scene.value === "courtyard"
        ? tr(
            "选中棋盘的地面，关闭透视校正后查看接缝。",
            "Select the floor and turn off Correct UVs to reveal a seam.",
          )
        : tr(
            "按方向键逐像素移动。放大镜显示多次采样合成后的颜色。",
            "Use the arrow keys to move one pixel at a time. The loupe shows resolved color.",
          ),
    wire: tr(
      "线条标出裁剪后的三角形边界。",
      "Edges show the triangles after clipping.",
    ),
    normal: tr(
      "红、绿、蓝通道对应朝向相机一侧的世界法线分量。",
      "RGB encodes the world normal on the camera-facing side.",
    ),
    depth: tr(
      "亮处离镜头近。颜色按当前画面可见的深度范围缩放。",
      "Lighter is nearer. Contrast follows the visible depth range.",
    ),
    overdraw: tr(
      "颜色表示每个采样点参与深度测试的次数，包括被遮挡的面。",
      "Color counts depth tests per sample, including hidden surfaces.",
    ),
  };
  el("why").textContent = copy[pass];
  el("heat").hidden = pass !== "overdraw";
  shadow.disabled = pass !== "color";
  persp.disabled = pass !== "color";
  passes.forEach((b) =>
    b.setAttribute("aria-pressed", String(pass === b.dataset.pass)),
  );
  for (const [id, cn, eng] of [
    ["import", "导入 OBJ", "Import OBJ"],
    ["export", "导出 PNG", "Save PNG"],
  ]) {
    el(id).setAttribute("aria-label", tr(cn, eng));
  }
}

function magnify(x: number, y: number) {
  const c = el<HTMLCanvasElement>("loupe").getContext("2d")!;
  for (let j = -5; j <= 5; j++)
    for (let i = -5; i <= 5; i++) {
      const px = clamp(x + i, 0, frame.width - 1),
        py = clamp(y + j, 0, frame.height - 1),
        p = (py * frame.width + px) * 4;
      c.fillStyle =
        "rgb(" + image[p] + "," + image[p + 1] + "," + image[p + 2] + ")";
      c.fillRect((i + 5) * 14, (j + 5) * 14, 14, 14);
    }
  c.strokeStyle = "#20213a30";
  c.lineWidth = 1;
  for (let i = 0; i < 11; i++) {
    c.beginPath();
    c.moveTo(i * 14 + 0.5, 0);
    c.lineTo(i * 14 + 0.5, 154);
    c.moveTo(0, i * 14 + 0.5);
    c.lineTo(154, i * 14 + 0.5);
    c.stroke();
  }
  c.strokeStyle = "#ffffff";
  c.lineWidth = 4;
  c.strokeRect(70, 70, 14, 14);
  c.strokeStyle = "#221b33";
  c.lineWidth = 2;
  c.strokeRect(70, 70, 14, 14);
}

function inspect() {
  sample = Math.min(sample, frame.rate - 1);
  const x = clamp(Math.floor(pickX * frame.width), 0, frame.width - 1);
  const y = clamp(Math.floor(pickY * frame.height), 0, frame.height - 1);
  const p = (y * frame.width + x) * 4;
  const color = "#" + hex(image[p]) + hex(image[p + 1]) + hex(image[p + 2]);
  el("rgb").textContent = color;
  el("chip").style.background = color;
  el("xy").textContent = "(" + x + ", " + y + ")";
  magnify(x, y);
  const samples = el("samples");
  samples.replaceChildren();
  const grid = el("dotGrid");
  grid.replaceChildren();
  frame.samples.forEach(([u, v], s) => {
    const point = resolve(
      frame,
      { pass, perspective: persp.checked, shadows: shadow.checked },
      light,
      { x, y, sample: s },
    );
    const tint = "#" + hex(point[0]) + hex(point[1]) + hex(point[2]);
    const spot = document.createElement("i");
    spot.style.left = 100 * u + "%";
    spot.style.top = 100 * v + "%";
    spot.style.background = tint;
    if (s === sample) {
      spot.className = "active";
      el("sampleDetail").textContent = tint + "  (" + u + ", " + v + ")";
    }
    grid.append(spot);
    const b = document.createElement("button");
    b.textContent = String(s + 1);
    b.title = tint + " (" + u + ", " + v + ")";
    b.setAttribute("aria-pressed", String(s === sample));
    b.onclick = () => {
      sample = s;
      inspect();
      (samples.children[s] as HTMLButtonElement).focus({ preventScroll: true });
    };
    samples.append(b);
  });
  const hits = frame.trace(
    x,
    y,
    sample,
    scene.value !== "courtyard" || persp.checked,
  );
  const final = hits.find((h) => h.won);
  el("empty").hidden = !!final;
  el("attributes").hidden = !final;
  el("triid").textContent = final ? "#" + final.id : "—";
  outline.clearRect(0, 0, canvas.width, canvas.height);
  if (final) {
    el("material").textContent = final.label;
    el("z").textContent = final.z.toFixed(6);
    el("uv").textContent = final.uv.map((v) => v.toFixed(3)).join(", ");
    el("normal").textContent = final.normal.map((v) => v.toFixed(2)).join(", ");
    const container = el("weights");
    container.replaceChildren();
    final.weights.forEach((v, i) => {
      const b = document.createElement("b"),
        tag = document.createElement("span");
      tag.textContent = "ABC"[i];
      b.append(tag, " " + v.toFixed(3));
      container.append(b);
      (el("bar").children[i] as HTMLElement).style.width = v * 100 + "%";
    });
    if (clicked) {
      outline.beginPath();
      for (const v of final.primitive.v) outline.lineTo(v.x, v.y);
      outline.closePath();
      outline.strokeStyle = "#171128b8";
      outline.lineWidth = 2.5;
      outline.stroke();
      outline.strokeStyle = "#fffaf0";
      outline.lineWidth = 1;
      outline.stroke();
    }
  }
  const k = canvas.width / canvas.clientWidth;
  outline.beginPath();
  outline.arc(x + 0.5, y + 0.5, 6 * k, 0, Math.PI * 2);
  outline.strokeStyle = "#271e3d";
  outline.lineWidth = 4 * k;
  outline.stroke();
  outline.strokeStyle = "white";
  outline.lineWidth = 2 * k;
  outline.stroke();
  outline.beginPath();
  outline.arc(x + 0.5, y + 0.5, 1.4 * k, 0, Math.PI * 2);
  outline.fillStyle = "white";
  outline.fill();
  el("nHits").textContent = hits.length + tr(" 个片元", " fragments");
  const table = el("history");
  table.replaceChildren();
  // Retain submission order. For unusually deep meshes include the winner.
  const list = hits.slice(0, 150);
  if (final && !list.includes(final)) list.push(final);
  for (const hit of list) {
    const row = document.createElement("div");
    row.className = "event" + (hit.won ? " win" : "");
    const name = document.createElement("span"),
      depth = document.createElement("span"),
      state = document.createElement("em");
    name.textContent = "#" + hit.id;
    name.title = hit.label;
    depth.textContent = hit.z.toFixed(6);
    state.textContent = hit.won
      ? tr("最终可见", "Visible")
      : hit.nearer
        ? tr("被覆盖", "Replaced")
        : tr("未通过", "Rejected");
    row.append(name, depth, state);
    table.append(row);
  }
  if (hits.length > list.length)
    table.append(
      tr(
        "只显示前 150 项和最终片元。",
        "Showing the first 150 plus the winner.",
      ),
    );
  if (!hits.length) table.textContent = tr("无覆盖", "No coverage");
  const win = table.querySelector<HTMLElement>(".win");
  if (win)
    table.scrollTop = win.offsetTop - table.offsetTop - table.clientHeight / 2;
}

let drag:
  | { id: number; x: number; y: number; a: number; b: number; moved: boolean }
  | undefined;
let pending = 0;
function queue() {
  if (!pending)
    pending = requestAnimationFrame(() => {
      pending = 0;
      draw(!!drag?.moved);
    });
}
canvas.onpointerdown = (e) => {
  if (drag || e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  drag = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    a: yaw,
    b: pitch,
    moved: false,
  };
};
canvas.onpointermove = (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) < 4 && !drag.moved) return;
  drag.moved = true;
  yaw = drag.a - dx * 0.009;
  pitch = clamp(drag.b + dy * 0.008, -0.62, 1.4);
  queue();
};
function finish(e: PointerEvent) {
  if (!drag || drag.id !== e.pointerId) return;
  const moved = drag.moved;
  drag = undefined;
  cancelAnimationFrame(pending);
  pending = 0;
  if (moved) {
    draw();
    return;
  }
  if (e.type !== "pointerup") return;
  const rect = canvas.getBoundingClientRect();
  pickX = clamp((e.clientX - rect.x) / rect.width);
  pickY = clamp((e.clientY - rect.y) / rect.height);
  clicked = true;
  sample = 0;
  inspect();
}
canvas.onpointerup =
  canvas.onpointercancel =
  canvas.onlostpointercapture =
    finish;
canvas.onkeydown = (e) => {
  const moves: Record<string, number[]> = {
    ArrowDown: [0, 1],
    ArrowUp: [0, -1],
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
  };
  if (!Object.hasOwn(moves, e.key)) return;
  e.preventDefault();
  const [dx, dy] = moves[e.key];
  pickX = clamp(pickX + dx / frame.width, 0, 1 - 0.5 / frame.width);
  pickY = clamp(pickY + dy / frame.height, 0, 1 - 0.5 / frame.height);
  clicked = true;
  inspect();
};
function scaleBy(v: number) {
  zoom = clamp(zoom * v, 0.65, 3.8);
  draw();
}
el("zoomIn").onclick = () => scaleBy(1.2);
el("zoomOut").onclick = () => scaleBy(1 / 1.2);
el("reset").onclick = reset;
passes.forEach(
  (b) =>
    (b.onclick = () => {
      pass = b.dataset.pass as Pass;
      paint();
    }),
);
scene.onchange = change;
aa.onchange = () => draw();
shadow.onchange = persp.onchange = () => paint();
el("import").onclick = () => file.click();
file.onchange = async () => {
  const src = file.files?.[0];
  if (!src) return;
  file.value = "";
  try {
    if (src.size > 2_000_000) throw new Error("OBJ exceeds the 2 MB limit");
    const loaded = parseObj(await src.text());
    imported = loaded;
    const item =
      scene.querySelector<HTMLOptionElement>('[value="obj"]') ||
      new Option("", "obj");
    item.textContent = src.name;
    if (!item.parentNode) scene.add(item);
    scene.value = "obj";
    el("error").textContent = "";
    change();
  } catch (err) {
    el("error").textContent = tr("导入失败。", "Import failed. ") + String(err);
  }
};
el("export").onclick = () =>
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = "raster-peel-" + pass + ".png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  });
document
  .querySelectorAll<HTMLElement>("[data-en]")
  .forEach((n) => (n.dataset.zh = n.textContent || ""));
el("language").onclick = () => {
  en = !en;
  document.documentElement.lang = en ? "en" : "zh-CN";
  el("language").textContent = en ? "中文" : "English";
  document
    .querySelectorAll<HTMLElement>("[data-en]")
    .forEach((n) => (n.textContent = tr(n.dataset.zh!, n.dataset.en!)));
  updateInfo();
  inspect();
};
let last = "";
function checkSize() {
  const key = canvas.clientWidth + "x" + canvas.clientHeight;
  if (last && key !== last) queue();
  last = key;
}
change();
checkSize();
new ResizeObserver(checkSize).observe(el("view"));
