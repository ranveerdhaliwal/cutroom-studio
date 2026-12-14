import { reference } from "./references.js";
import { buildProp } from "./set.js";
import { actor, view, figure, rad, shade, cameraPosition } from "./geometry.js";

// Depth-test the projected triangles in software so a shoulder, nose or prop
// can occlude another subject regardless of creation order.
function surface(canvas, project, camera) {
  const w = canvas.width,
    h = canvas.height,
    g = canvas.getContext("2d");
  const image = g.getImageData(0, 0, w, h),
    pixels = image.data,
    depth = new Float32Array(w * h);
  const sun = (camera.sun ?? -40) * rad;
  const light = [Math.sin(sun) * 0.8, 0.6, -Math.cos(sun) * 0.8];
  function triangle(p, q, r, colour) {
    if (!p || !q || !r) return;
    const [x, y, z] = p,
      dx = q[0] - x,
      dy = q[1] - y,
      ex = r[0] - x,
      ey = r[1] - y;
    const area = dx * ey - dy * ex;
    if (Math.abs(area) < 0.001) return;
    const left = Math.max(0, Math.floor(Math.min(x, q[0], r[0]))),
      right = Math.min(w - 1, Math.ceil(Math.max(x, q[0], r[0])));
    const top = Math.max(0, Math.floor(Math.min(y, q[1], r[1]))),
      bottom = Math.min(h - 1, Math.ceil(Math.max(y, q[1], r[1])));
    for (let j = top; j <= bottom; j++)
      for (let i = left; i <= right; i++) {
        const u = ((i + 0.5 - x) * ey - (j + 0.5 - y) * ex) / area,
          v = ((j + 0.5 - y) * dx - (i + 0.5 - x) * dy) / area;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const d = z + u * (q[2] - z) + v * (r[2] - z),
          k = j * w + i;
        if (d <= depth[k]) continue;
        depth[k] = d;
        pixels[4 * k] = colour[0];
        pixels[4 * k + 1] = colour[1];
        pixels[4 * k + 2] = colour[2];
      }
  }
  return {
    face(a, b, d, e, colour) {
      const fill = shade(a, b, e, colour, light);
      const p = project(a),
        q = project(b),
        r = project(d),
        s = project(e);
      if (p && q && r && s) {
        triangle(p, q, r, fill);
        triangle(p, r, s, fill);
      } else if (p || q || r || s) {
        // Preserve a wall or table crossing the camera's near plane.
        const clipped = [];
        let prev = e,
          z = project.depth(e);
        for (const v of [a, b, d, e]) {
          const next = project.depth(v);
          if (z >= 0.036 !== next >= 0.036) {
            const t = (0.036 - z) / (next - z);
            clipped.push(project(v.map((n, i) => prev[i] + t * (n - prev[i]))));
          }
          if (next >= 0.036) clipped.push(project(v));
          prev = v;
          z = next;
        }
        for (let i = 2; i < clipped.length; i++)
          triangle(clipped[0], clipped[i - 1], clipped[i], fill);
      }
    },
    finish() {
      g.putImageData(image, 0, 0);
    },
  };
}
// Paint the distant shoreline behind the stage, in world coordinates.
function bayBackdrop(g, w, h, project) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#334b67");
  sky.addColorStop(0.48, "#efa477");
  sky.addColorStop(0.7, "#f5c89b");
  sky.addColorStop(1, "#668598");
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  function stroke(points, colour, size, fill = false) {
    const pts = points.map(project);
    if (pts.some((p) => !p)) return;
    g.beginPath();
    for (const p of pts) g.lineTo(p[0], p[1]);
    if (fill) {
      g.fillStyle = colour;
      g.fill();
    } else {
      g.strokeStyle = colour;
      g.lineWidth = Math.max(0.45, w * size);
      g.stroke();
    }
  }
  for (let i = -26; i < 26; i++) {
    const peak = (n) => 2 + Math.sin(n * 0.87) + 0.64 * Math.cos(n * 1.9);
    stroke(
      [
        [i * 4, -18, 75],
        [i * 4, peak(i), 75],
        [(i + 1) * 4, peak(i + 1), 75],
        [(i + 1) * 4, -18, 75],
      ],
      "#637684",
      0,
      true,
    );
  }
  stroke(
    [
      [-75, 0.1, 46],
      [75, 0.1, 46],
      [75, -15, 46],
      [-75, -15, 46],
    ],
    "#55778a",
    0,
    true,
  );
  for (let i = 0; i < 64; i++) {
    const x = Math.sin(i * 241) * 28,
      y = -Math.abs(Math.cos(i * 23)) * 3;
    stroke(
      [
        [x, y, 44],
        [x + 1.4, y, 44],
      ],
      "#a2c8ca77",
      0.0008,
    );
  }
  const steel = "#8e463a";
  const path = (x, y) => [x, y, 32];
  for (const x of [-8, 6]) {
    for (const dx of [-0.16, 0.16])
      stroke([path(x + dx, -1), path(x + dx, 4.56)], steel, 0.0035);
    for (let i = 0; i < 5; i++)
      stroke(
        [path(x - 0.17, 1.31 + 0.73 * i), path(x + 0.17, 1.31 + 0.73 * i)],
        steel,
        0.003,
      );
  }
  stroke([path(-36, 1.17), path(34, 1.17)], steel, 0.004);
  for (const start of [-22, -8, 6]) {
    const cable = [];
    for (let i = 0; i <= 28; i++) {
      const x = start + i / 2,
        y = 1.45 + 2.94 * ((i - 14) / 14) ** 2;
      cable.push(path(x, y));
      if (i % 2 === 0) stroke([path(x, 1.17), path(x, y)], steel, 0.0007);
    }
    stroke(cable, steel, 0.0019);
  }
}
function environment(g, w, h, c, project, bay) {
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#879fae");
  bg.addColorStop(0.64, "#f6ecda");
  bg.addColorStop(1, "#fff9ea");
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  if (bay) bayBackdrop(g, w, h, project);
  const [cx, cz] = cameraPosition(c);
  const angle = (c.yaw + (c.pan ?? 0)) * rad;
  function ground(x, z) {
    return project([
      cx + x * Math.cos(angle) + z * Math.sin(angle),
      0,
      cz + z * Math.cos(angle) - x * Math.sin(angle),
    ]);
  }
  const horizon = ground(0, bay ? 6 : 300),
    slope = Math.tan((c.roll ?? 0) * rad);
  const y = horizon ? horizon[1] - slope * horizon[0] : c.tilt < 0 ? -h : 2 * h;
  const floor = g.createLinearGradient(0, 0, 0, h);
  floor.addColorStop(0, bay ? "#536275" : "#d8d0c4");
  floor.addColorStop(1, bay ? "#283542" : "#a9a495");
  g.fillStyle = floor;
  g.beginPath();
  g.moveTo(0, y);
  g.lineTo(w, y + w * slope);
  g.lineTo(w, h);
  g.lineTo(0, h);
  g.fill();
  if (c.grid !== false) {
    g.strokeStyle = "#433f392c";
    g.lineWidth = Math.max(0.6, w / 1550);
    g.beginPath();
    function line(p, q) {
      if (p && q) {
        g.moveTo(p[0], p[1]);
        g.lineTo(q[0], q[1]);
      }
    }
    // Clip a fixed world grid in camera space. The grid stays registered
    // to the actors when orbiting or moving the lens.
    function gridEdge(x, z, dx, dz) {
      const sine = Math.sin(angle),
        cosine = Math.cos(angle);
      const front = (x - cx) * sine + (z - cz) * cosine,
        rise = dx * sine + dz * cosine;
      const near = Math.max(
        0.03,
        (0.04 + c.height * Math.sin((c.tilt ?? 0) * rad)) /
          Math.cos((c.tilt ?? 0) * rad),
      );
      if (front < near && front + rise < near) return;
      const f = front < near ? (near - front) / rise : 0,
        t = front + rise < near ? (near - front) / rise : 1;
      line(
        project([x + dx * f, 0, z + dz * f]),
        project([x + dx * t, 0, z + dz * t]),
      );
    }
    const x0 = Math.floor(cx),
      z0 = Math.floor(cz);
    for (let i = -28; i <= 28; i++) {
      gridEdge(x0 + i, z0 - 28, 0, 56);
      gridEdge(x0 - 28, z0 + i, 56, 0);
    }
    g.stroke();
  }
  for (let i = 0; i < c.actors.length; i++) {
    const { x, z } = actor(c, i);
    const p = project([x, 0, z]);
    if (!p) continue;
    const size = ((w * c.lens) / (c.sensor ?? 36)) * p[2];
    g.save();
    g.translate(p[0], p[1]);
    g.rotate((c.roll ?? 0) * rad);
    g.scale(size * 0.54, size * 0.106);
    const shadow = g.createRadialGradient(0, 0, 0.01, 0, 0, 1);
    shadow.addColorStop(0, "#37261d70");
    shadow.addColorStop(1, "#37261d00");
    g.fillStyle = shadow;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
}
export function layer(shot) {
  return shot.paper
    ? shot.showPicture
      ? shot.pictureInk
      : shot.sketch
    : shot.strokes;
}
export function paint(g, w, h, stroke) {
  const points = Array.isArray(stroke) ? stroke : stroke.points;
  if (!points.length) return;
  g.strokeStyle = stroke.colour ?? "#182a28";
  g.lineWidth = ((stroke.width ?? 3) * w) / 768;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(points[0][0] * w, points[0][1] * h);
  if (points.length === 1) g.lineTo(points[0][0] * w + 0.01, points[0][1] * h);
  for (const [x, y] of points) g.lineTo(x * w, y * h);
  g.stroke();
}
export function draw(canvas, shot) {
  const g = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height,
    c = shot.camera;
  if (shot.paper) {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, w, h);
  } else {
    const project = view(c, w, h);
    environment(g, w, h, c, project, shot.backdrop === "bay");
    const renderer = surface(canvas, project, c);
    for (let i = 0; i < c.actors.length; i++)
      figure(actor(c, i), renderer.face);
    const wires = [];
    for (const m of shot.props ?? (shot.mesh ? [shot.mesh] : [])) {
      if (m.kind) {
        buildProp(m, renderer.face);
        continue;
      }
      const a = (m.angle ?? 0) * rad;
      const vertices = m.vertices.map(([x, y, z]) => [
        m.x + m.size * (x * Math.cos(a) + z * Math.sin(a)),
        (m.y ?? 0) + m.size * y,
        m.z + m.size * (z * Math.cos(a) - x * Math.sin(a)),
      ]);
      for (const [u, v, k] of m.faces ?? [])
        renderer.face(
          vertices[u],
          vertices[v],
          vertices[k],
          vertices[k],
          "#bb925d",
        );
      if (!m.faces?.length) wires.push({ m, vertices });
    }
    renderer.finish();
    for (const { m, vertices } of wires) {
      g.lineWidth = 1;
      g.strokeStyle = "#704426";
      g.beginPath();
      for (const [u, v] of m.edges) {
        const p = project(vertices[u]),
          q = project(vertices[v]);
        if (p && q) {
          g.moveTo(p[0], p[1]);
          g.lineTo(q[0], q[1]);
        }
      }
      g.stroke();
    }
  }
  reference(canvas, shot, draw);
  for (const stroke of layer(shot) ?? []) paint(g, w, h, stroke);
}
