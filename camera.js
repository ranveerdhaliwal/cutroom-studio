export function draw(canvas, shot) {
  const g = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height,
    c = shot.camera;
  const a = (c.yaw * Math.PI) / 180,
    f = (w * c.lens) / 36;
  function project(x, y, z) {
    const depth = c.distance + z * Math.cos(a) + x * Math.sin(a);
    if (depth < 0.12) return null;
    return [
      w / 2 + (f * (x * Math.cos(a) - z * Math.sin(a))) / depth,
      h * 0.42 - (f * (y - c.height)) / depth,
    ];
  }
  function line(p, q, color, width = 1) {
    if (!p || !q) return;
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(...p);
    g.lineTo(...q);
    g.stroke();
  }
  g.fillStyle = "#ccd9ca";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#acbdad";
  g.fillRect(0, h * 0.42, w, h * 0.58);
  for (let i = -14; i <= 14; i++)
    for (let j = -10; j < 15; j++) {
      const p = project(i, 0, j);
      line(p, project(i + 1, 0, j), "#91a89b");
      line(p, project(i, 0, j + 1), "#91a89b");
    }
  c.actors
    .map((x, i) => ({ x, z: c.depths?.[i] ?? (i % 2) * 1.5 }))
    .sort((u, v) => (v.z - u.z) * Math.cos(a) + (v.x - u.x) * Math.sin(a))
    .forEach(({ x, z }) => {
      const foot = project(x, 0, z),
        head = project(x, 1.65, z);
      if (!foot || !head) return;
      const size = Math.abs(foot[1] - head[1]),
        ink = "#32534c";
      line(project(x, 1.38, z), project(x, 0.78, z), ink, size * 0.18);
      for (const side of [-1, 1]) {
        line(
          project(x, 1.35, z),
          project(x + side * 0.26, 0.8, z),
          ink,
          size * 0.07,
        );
        line(
          project(x, 0.82, z),
          project(x + side * 0.15, 0, z),
          ink,
          size * 0.09,
        );
      }
      g.fillStyle = ink;
      g.beginPath();
      g.arc(...head, size * 0.095, 0, 2 * Math.PI);
      g.fill();
    });
  if (shot.mesh) {
    const { vertices, edges, x, z, size } = shot.mesh;
    const points = vertices.map(([px, py, pz]) =>
      project(x + size * px, size * py, z + size * pz),
    );
    for (const [u, v] of edges)
      line(points[u], points[v], "#865735", Math.max(1, w / 640));
  }
  for (const stroke of shot.strokes) {
    const pts = stroke.map(([x, y]) => [x * w, y * h]);
    pts.forEach((p, i) => line(pts[Math.max(0, i - 1)], p, "#182a28", w / 260));
  }
}
