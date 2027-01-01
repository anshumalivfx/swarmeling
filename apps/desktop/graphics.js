import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

import { colors } from "./motion.ts";
export function studio(renderer, scene, light = false) {
  const geometry = new Map(),
    materials = new Map(),
    textures = new Set();
  let env;
  if (renderer && !light) {
    const pmrem = new T.PMREMGenerator(renderer),
      room = new RoomEnvironment();
    env = pmrem.fromScene(room, 0.06);
    room.dispose();
    pmrem.dispose();
    scene.environment = env.texture;
    scene.environmentIntensity = 0.6;
  }
  const cached = (key, fn) => {
    if (!geometry.has(key)) geometry.set(key, fn());
    return geometry.get(key);
  };
  function surface(color, metallic = 0.35, rough = 0.46) {
    const key = [color, metallic, rough].join();
    if (!materials.has(key))
      materials.set(
        key,
        metallic < 0
          ? new T.MeshBasicMaterial({ color, toneMapped: false })
          : light
            ? new T.MeshPhongMaterial({
                color,
                shininess: 32,
                specular: 0x333333,
              })
            : new T.MeshStandardMaterial({
                color,
                metalness: metallic,
                roughness: rough,
              }),
      );
    return materials.get(key);
  }
  const lit = (c) => surface(c, -1);
  const black = surface(0x10121a),
    alloy = surface(0x464853, 0.76, 0.34),
    gold = surface(0xb1783e, 0.72, 0.32);
  const panel = surface(0x292b37, 0.65),
    seam = surface(0x171820),
    ivory = surface(0xffe9cb, 0.45, 0.27);
  const warm = lit(0xffb241),
    white = lit(0xffeaba);
  function put(parent, obj, x, y, z) {
    parent.add(obj);
    obj.position.set(x, y, z);
    return obj;
  }
  const group = (p, ...pos) => put(p, new T.Group(), ...pos);
  const mesh = (p, g, m, ...pos) => put(p, new T.Mesh(g, m), ...pos);
  const box = (p, m, x, y, z, w, h, d, r = 0) => {
    const geo = cached("b" + [w, h, d, r], () =>
      r
        ? new RoundedBoxGeometry(w, h, d, r > 0.12 ? (light ? 2 : 3) : 1, r)
        : new T.BoxGeometry(w, h, d),
    );
    return mesh(p, geo, m, x, y, z);
  };
  function disc(p, m, x, y, z, r, h, r2 = r, n = light ? 16 : 32) {
    return mesh(
      p,
      cached("d" + [r, h, r2, n], () => new T.CylinderGeometry(r, r2, h, n)),
      m,
      x,
      y,
      z,
    );
  }
  const ball = (p, m, x, y, z, r) =>
    mesh(
      p,
      cached(
        "s" + r,
        () => new T.SphereGeometry(r, light ? 10 : 16, light ? 7 : 12),
      ),
      m,
      x,
      y,
      z,
    );
  function ring(p, m, x, y, z, r, t) {
    const o = mesh(
      p,
      cached("r" + [r, t], () => new T.TorusGeometry(r, t, 6, light ? 24 : 48)),
      m,
      x,
      y,
      z,
    );
    o.rotation.x = Math.PI / 2;
    return o;
  }
  function cable(p, m, points, t = 0.016) {
    const path = new T.CatmullRomCurve3(
      points.map((v) => new T.Vector3(...v)),
      false,
      "catmullrom",
      0.12,
    );
    return mesh(
      p,
      cached(
        "c" + points.flat() + "," + t,
        () => new T.TubeGeometry(path, points.length * 5, t, 6),
      ),
      m,
      0,
      0,
      0,
    );
  }
  function texture(w, h, draw) {
    if (!renderer) return null;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"));
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    textures.add(tex);
    return tex;
  }
  const gradient = texture(128, 128, (ctx) => {
    let g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const a of [0, 0.1, 0.25, 0.45, 0.7, 1])
      g.addColorStop(a, "rgba(255,255,255," + (1 - a) ** 3 + ")");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  function glow(p, color, x, y, z, size, opacity = 0.55) {
    const k = "g" + [color, opacity];
    if (!materials.has(k))
      materials.set(
        k,
        new T.SpriteMaterial({
          map: gradient,
          color,
          blending: T.AdditiveBlending,
          transparent: true,
          opacity,
          depthWrite: false,
          toneMapped: false,
        }),
      );
    const s = put(p, new T.Sprite(materials.get(k)), x, y, z);
    s.scale.setScalar(size);
    return s;
  }
  const shade = new T.MeshBasicMaterial({
    map: gradient,
    color: 0,
    transparent: true,
    depthWrite: false,
    opacity: 0.96,
  });
  materials.set("shade", shade);
  function shadow(p, x, y, z, w, d) {
    const o = mesh(
      p,
      cached("plane", () => new T.PlaneGeometry()),
      shade,
      x,
      y,
      z,
    );
    o.rotation.x = -Math.PI / 2;
    o.scale.set(w, d, 1);
    return o;
  }
  function display(p, x, y, z, w, h, color, kind) {
    if (!renderer) {
      const screen = group(p, x, y, z);
      screen.scale.set(w, h, 1);
      box(screen, black, 0, 0, 0, 1, 1, 0.004);
      if (kind.includes("SWARMELING")) {
        for (let j = 0; j < 4; j++) {
          const a = -0.36 + j * 0.24,
            b = j % 2 ? -0.14 : 0.19;
          box(screen, lit(colors[j]), a, b, 0.024, 0.134, 0.225, 0.04, 0.018);
          if (j < 3) {
            box(screen, warm, a + 0.096, b, 0.01, 0.18, 0.012, 0.01);
            box(screen, warm, a + 0.185, 0.025, 0.01, 0.006, 0.34, 0.01);
          }
        }
      } else {
        for (let j = 0; j < 9; j++) {
          const d = 0.07 + ((j * 7) % 9) * 0.036;
          box(
            screen,
            j % 3 ? lit(color) : white,
            -0.42 + d / 2,
            0.36 - j * 0.086,
            0.011,
            d,
            0.016,
            0.01,
          );
          box(
            screen,
            lit(color),
            0.026 + j * 0.05,
            -0.38 + d * 0.8,
            0.01,
            0.026,
            d * 1.6,
            0.01,
          );
        }
      }
      return;
    }
    const key = "screen" + [color, kind];
    if (!materials.has(key)) {
      const tex = texture(640, 320, (c) => {
        const hex = "#" + color.toString(16).padStart(6, "0");
        c.fillStyle = "#0a101a";
        c.fillRect(0, 0, 640, 320);
        for (let i = 0; i < 640; i += 20)
          for (let j = 0; j < 320; j += 20) {
            c.fillStyle = "#34414d";
            c.fillRect(i, j, 1.6, 1.6);
          }
        c.fillStyle = hex;
        c.font = "bold 21px monospace";
        c.fillText(kind, 26, 36);
        for (let i = 0; i < 3; i++) c.fillRect(536 + i * 26, 23, 15, 9);
        c.shadowColor = hex;
        c.shadowBlur = 12;
        if (kind === "SWARMELING   /   HQ") {
          for (let i = 0; i < 4; i++) {
            const a = 67 + 155 * i,
              b = i % 2 ? 236 : 112;
            c.strokeStyle = "#ffb866";
            c.lineWidth = 4;
            if (i < 3) {
              c.beginPath();
              c.moveTo(a, b);
              c.lineTo(a + 98, b);
              c.lineTo(a + 98, 348 - b);
              c.lineTo(a + 155, 348 - b);
              c.stroke();
            }
            c.fillStyle = ["#ffad42", "#b28afa", "#56ddfc", "#66edac"][i];
            c.beginPath();
            c.roundRect(a - 36, b - 27, 79, 54, 9);
            c.fill();
          }
        } else {
          for (let i = 0; i < 11; i++) {
            c.fillStyle = i % 3 === 1 ? "#96acca" : hex;
            c.fillRect(
              25 + 22 * (i % 3),
              65 + i * 22,
              55 + ((i * 53) % 146),
              8,
            );
          }
          for (let i = 0; i < 12; i++) {
            const d = 54 + Math.sin(i * 1.4) * 42 + i * 9;
            c.fillStyle = i % 4 ? "#7896b7" : hex;
            c.fillRect(308 + i * 25, 276 - d, 15, d);
          }
        }
      });
      materials.set(
        key,
        new T.MeshBasicMaterial({
          map: tex,
          color: renderer ? 0xffffff : 0x132338,
          toneMapped: false,
        }),
      );
    }
    const o = mesh(
      p,
      cached("plane", () => new T.PlaneGeometry()),
      materials.get(key),
      x,
      y,
      z,
    );
    o.scale.set(w, h, 1);
    return o;
  }
  function plant(p, x, y, z, s = 1) {
    const a = group(p, x, y, z);
    a.scale.setScalar(s);
    disc(a, alloy, 0, 0.19, 0, 0.26, 0.38, 0.19);
    ring(a, gold, 0, 0.37, 0, 0.25, 0.026);
    disc(a, black, 0, 0.39, 0, 0.23, 0.02);
    for (let i = 0; i < 11; i++) {
      const k = group(a, 0, 0.36, 0);
      k.rotation.y = 2.4 * i;
      const leaf = ball(
        k,
        surface([0x539373, 0x75a552, 0x275546][i % 3], 0.08),
        0,
        0.24 + i * 0.017,
        0.16,
        0.1,
      );
      leaf.scale.set(0.84, 3.3, 0.33);
      leaf.rotation.x = 1 - i * 0.083;
    }
  }
  function lamp(p, x, y, z) {
    disc(p, alloy, x, y + 0.052, z, 0.25, 0.1);
    disc(p, gold, x, y + 0.14, z, 0.16, 0.11);
    const b = ball(p, white, x, y + 0.33, z, 0.115);
    b.scale.y = 1.38;
    glow(p, 0xff8b22, x, y + 0.34, z + 0.08, 1.8, 0.92);
    for (let i = 0; i < 3; i++)
      ring(p, gold, x, y + 0.22 + 0.11 * i, z, 0.16, 0.01);
  }
  function desk(p, color, i) {
    const m = lit(color);
    shadow(p, 0, 0.015, 0.83, 6, 2.5);
    for (const j of [-1, 1]) {
      box(p, seam, j * 1.31, 0.37, 0.88, 0.57, 0.71, 0.87, 0.08);
      box(p, gold, j * 1.31, 0.07, 0.88, 0.61, 0.08, 0.9, 0.03);
      for (let k = 0; k < 3; k++)
        box(p, alloy, j * 1.31, 0.24 + 0.1 * k, 1.318, 0.34, 0.038, 0.02);
    }
    box(p, black, 0, 0.72, 0.87, 3.48, 0.17, 1.23, 0.08);
    box(p, m, 0, 0.819, 0.87, 3.44, 0.029, 1.22, 0.013);
    box(p, panel, 0, 0.88, 0.87, 3.54, 0.12, 1.25, 0.058);
    box(p, black, 0, 0.96, 0.91, 1.42, 0.044, 0.55, 0.02);
    for (let r = 0; r < 3; r++)
      for (let k = 0; k < 12; k++)
        box(
          p,
          (k + r) % 7 ? alloy : m,
          -0.602 + 0.109 * k,
          0.996,
          0.74 + r * 0.16,
          0.088,
          0.031,
          0.117,
          0.012,
        );
    const screen = group(p, 1.12, 0.96, 0.86);
    screen.rotation.order = "YXZ";
    screen.rotation.y = -0.42;
    screen.rotation.x = -0.62;
    box(screen, black, 0, 0.36, 0, 1.05, 0.72, 0.078, 0.037);
    display(
      screen,
      0,
      0.36,
      0.041,
      0.962,
      0.603,
      color,
      ["PLAN", "DEV", "TOOLS", "QA", "REVIEW", "LAB"][i % 6],
    );
    if (i % 2) plant(p, -1.27, 0.95, 0.68, 0.71);
    else lamp(p, -1.27, 0.95, 0.68);
    glow(p, color, 0, 0.8, 1.55, 1.45, 0.32);
  }
  function build(stations, rows) {
    const p = group(scene, 0, 0, 0);
    const depth = rows * 3.5 + 2.65,
      back = -depth / 2,
      front = depth / 2;
    box(p, black, 0, -0.41, 0, 14, 0.72, depth, 0.31);
    box(p, gold, 0, -0.25, 0, 14.02, 0.07, depth + 0.01, 0.032);
    box(p, panel, 0, -0.086, 0, 13.98, 0.17, depth, 0.084);
    for (let j = 0; j < rows; j++) {
      const z = back + 1.93 + j * 3.5;
      box(p, seam, 0, (rows - j) * 0.21 - 0.33, z, 13.48, 0.65, 3.47, 0.14);
      box(p, alloy, 0, (rows - j) * 0.21, z, 13.42, 0.08, 3.39, 0.037);
      for (const x of [-6.5, -2.17, 2.17, 6.5])
        box(p, gold, x, (rows - j) * 0.21 + 0.045, z, 0.035, 0.018, 3.11);
    }
    box(p, black, 0, 2.08, back + 0.04, 13.87, 4.78, 0.52, 0.24);
    for (let i = -1; i <= 1; i++) {
      const x = i * 4.3;
      box(p, alloy, x, 2.46, back + 0.3, 4.23, 3.78, 0.27, 0.13);
      box(p, gold, x, 2.46, back + 0.37, 4.12, 3.69, 0.21, 0.103);
      box(p, seam, x, 2.46, back + 0.4, 4.06, 3.63, 0.21, 0.105);
      box(p, white, x, 4.16, back + 0.62, 2.4, 0.035, 0.066);
      glow(p, 0xff9a3f, x, 4.08, back + 0.76, 3, 0.7);
      if (i !== 1) {
        box(p, black, x, 2.95, back + 0.55, 3.73, 2.02, 0.2, 0.09);
        display(
          p,
          x,
          2.95,
          back + 0.652,
          3.54,
          1.79,
          i ? 0x55d8ff : 0xffb445,
          i ? "ENGINEERING" : "SWARMELING   /   HQ",
        );
      } else {
        for (let j = -1; j <= 1; j++)
          for (let k = 0; k < 6; k++) {
            const a = x + j * 1.24,
              b = 1.12 + k * 0.419;
            box(p, black, a, b, back + 0.68, 1.19, 0.376, 0.55, 0.047);
            box(p, alloy, a - 0.11, b, back + 0.962, 0.76, 0.18, 0.028, 0.012);
            for (let l = 0; l < 3; l++)
              box(
                p,
                (l + k) % 3 ? lit(0x7cefb8) : warm,
                a + 0.334 + l * 0.09,
                b,
                back + 0.97,
                0.052,
                0.06,
                0.03,
              );
          }
        box(p, panel, x, 3.57, back + 0.76, 3.92, 0.125, 0.86, 0.042);
        plant(p, x + 1.45, 3.63, back + 0.79, 0.77);
        lamp(p, x - 1.4, 3.63, back + 0.77);
      }
    }
    for (const j of [-1, 1]) {
      box(p, black, j * 6.72, 0.59, 0, 0.36, 1.29, depth - 0.26, 0.16);
      box(p, warm, j * 6.72, 1.24, 0, 0.071, 0.02, depth - 0.86);
      for (let i = 0; i <= rows; i++) {
        const z = back + 0.66 + i * 3.54;
        box(p, panel, j * 6.51, 0.81, z, 0.77, 1.53, 0.82, 0.092);
        if (i % 2) lamp(p, j * 6.51, 1.58, z);
        else plant(p, j * 6.51, 1.58, z, 1.36);
      }
    }
    stations.forEach(({ x, y, z, color, angle }, i) => {
      const a = group(p, x, y, z);
      a.rotation.y = angle;
      desk(a, color, i);
      if (z > front - 5) {
        const s = Math.sign(x);
        cable(
          p,
          lit(color),
          [
            [x, y + 0.2, z + 1],
            [x, y + 0.1, z + 2.13],
            [x, 0.1, z + 2.48],
            [x - s * 0.45, 0.043, front - 0.83],
            [s * 0.7, 0.043, front - 0.83],
          ],
          0.027,
        );
      }
    });
    for (const side of [-1, 1]) {
      const x = side * 5.35,
        z = front - 0.8;
      box(p, black, x, 0.11, z, 1.79, 0.22, 0.99, 0.104);
      box(p, gold, x, 0.226, z, 1.64, 0.052, 0.839, 0.024);
      box(p, seam, x, 0.265, z, 1.59, 0.06, 0.766, 0.029);
      for (let c = -2; c <= 2; c++)
        box(
          p,
          side === 1 ? lit(0x639cea) : warm,
          x + c * 0.22,
          0.304,
          z,
          0.117,
          0.022,
          0.34 + 0.14 * Math.sin(c * 1.7),
        );
    }
    const hz = front - 0.87;
    disc(p, black, 0, 0.147, hz, 0.93, 0.29, 0.99, 8);
    disc(p, gold, 0, 0.29, hz, 0.868, 0.064, 0.91, 8);
    disc(p, seam, 0, 0.37, hz, 0.736, 0.11);
    ring(p, warm, 0, 0.44, hz, 0.64, 0.021);
    glow(p, 0xffaa42, 0, 0.8, hz, 2.8, 0.65);
    const core = mesh(
      scene,
      cached("core", () => new T.IcosahedronGeometry(0.35)),
      gold,
      0,
      0.87,
      hz,
    );
    const wire = mesh(
      core,
      cached("wire", () => new T.IcosahedronGeometry(0.368)),
      new T.MeshBasicMaterial({ wireframe: true, color: 0xffde7d }),
      0,
      0,
      0,
    );
    materials.set("wire", wire.material);
    batch(p);
    return core;
  }
  // Batch identical static parts. Keep moving joints independent.
  function batch(root) {
    root.updateWorldMatrix(true, true);
    const batches = new Map();
    root.traverse((o) => {
      if (!o.isMesh || o.material.transparent) return;
      const k = o.geometry.uuid + o.material.uuid;
      if (!batches.has(k)) batches.set(k, []);
      batches.get(k).push(o);
    });
    const inv = root.matrixWorld.clone().invert();
    for (const list of batches.values()) {
      if (list.length < 2) continue;
      const b = new T.InstancedMesh(
        list[0].geometry,
        list[0].material,
        list.length,
      );
      list.forEach((o, i) => {
        b.setMatrixAt(i, new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
        o.removeFromParent();
      });
      root.add(b);
    }
  }
  function bot(i, { x, y, z, color, angle }) {
    const root = group(scene, x, y, z),
      body = group(root, 0, 0, 0),
      head = group(body, 0, 1.79, 0);
    root.rotation.y = angle;
    const m = lit(color),
      paint = surface(color, 0.54, 0.25);
    shadow(root, 0, 0.018, 0, 2.7, 1.62);
    const halo = ring(root, m, 0, 0.075, 0, 0.75, 0.036);
    const arms = [],
      legs = [],
      eyes = [];
    box(body, black, 0, 0.995, 0, 0.85, 0.75, 0.63, 0.24);
    box(body, paint, 0, 1.057, 0.078, 0.88, 0.578, 0.59, 0.186);
    box(body, black, 0, 1.06, 0.365, 0.41, 0.235, 0.073, 0.034);
    box(body, m, 0, 1.08, 0.405, 0.26, 0.047, 0.02);
    disc(body, alloy, 0, 1.39, 0, 0.24, 0.2);
    box(head, ivory, 0, 0.073, 0, 1.39, 1.086, 1.123, 0.374);
    box(head, paint, 0, 0.031, 0.249, 1.362, 0.938, 0.769, 0.349);
    box(
      head,
      surface(0x05060d, 0.36, 0.19),
      0,
      0.028,
      0.302,
      1.292,
      0.856,
      0.774,
      0.336,
    );
    box(head, paint, 0, 0.607, -0.018, 0.36, 0.065, 0.48, 0.029);
    for (const s of [-1, 1]) {
      eyes.push(
        box(head, m, s * 0.232, 0.046, 0.698, 0.116, 0.221, 0.067, 0.033),
      );
      glow(head, color, s * 0.232, 0.066, 0.729, 0.85, 0.54);
      for (const [offset, mat, r] of [
        [0.68, black, 0.385],
        [0.742, paint, 0.348],
        [0.802, m, 0.269],
        [0.827, alloy, 0.222],
      ]) {
        disc(head, mat, s * offset, 0.045, 0, r, 0.095).rotation.z =
          Math.PI / 2;
      }
      const arm = group(body, s * 0.55, 1.165, 0);
      arms.push(arm);
      ball(arm, alloy, 0, 0, 0, 0.18);
      disc(arm, ivory, 0, -0.182, 0, 0.152, 0.238);
      ball(arm, black, 0, -0.334, 0, 0.153);
      disc(arm, paint, 0, -0.34, 0.21, 0.163, 0.344, 0.14).rotation.x =
        Math.PI / 2;
      ball(arm, alloy, 0, -0.33, 0.465, 0.158);
      for (const d of [-1, 0, 1])
        box(arm, black, d * 0.078, -0.35, 0.586, 0.065, 0.118, 0.124, 0.029);
      const leg = group(root, s * 0.235, 0.675, 0);
      legs.push(leg);
      disc(leg, black, 0, -0.202, 0, 0.146, 0.423);
      disc(leg, paint, 0, -0.324, 0, 0.183, 0.193);
      box(leg, alloy, 0, -0.524, 0.078, 0.403, 0.28, 0.613, 0.115);
      batch(arm);
      batch(leg);
    }
    if (i % 3 === 0) {
      for (const s of [-1, 1]) {
        disc(head, gold, 0.5 * s, 0.577, -0.15, 0.032, 0.42);
        ball(head, m, 0.5 * s, 0.796, -0.15, 0.094);
      }
    } else if (i % 3 === 1) {
      box(head, paint, 0, 0.46, 0.396, 1.27, 0.123, 0.668, 0.059);
    } else {
      ring(head, paint, 0, 0.067, 0, 0.762, 0.061).rotation.x = 0;
    }
    for (const eye of eyes) eye.removeFromParent();
    batch(head);
    head.add(...eyes);
    return { root, arms, legs, eyes, halo, body, head };
  }
  function dispose() {
    scene.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
    });
    for (const collection of [geometry.values(), materials.values(), textures])
      for (const item of collection) item.dispose();
    env?.dispose();
  }
  return { build, bot, dispose };
}
