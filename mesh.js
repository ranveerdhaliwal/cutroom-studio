/** A small Wavefront OBJ mesh for blocking a prop within the camera preview. */
export function readMesh(text, name) {
  const vertices = [],
    edges = [],
    seen = new Set();
  for (const raw of text.split(/\r?\n/)) {
    const [kind, ...fields] = raw.split("#", 1)[0].trim().split(/\s+/);
    if (kind === "v") {
      const point = fields.slice(0, 3).map(Number);
      if (point.length !== 3 || !point.every(Number.isFinite))
        throw Error("Invalid OBJ vertex");
      vertices.push(point);
    } else if (kind === "f" || kind === "l") {
      const face = fields
        .map((s) => Number(s.split("/")[0]))
        .map((n) => (n < 0 ? vertices.length + n : n - 1));
      if (
        face.length < 2 ||
        face.some((n) => !Number.isInteger(n) || n < 0 || n >= vertices.length)
      )
        throw Error("Invalid OBJ index");
      for (let i = 0; i < face.length - (kind === "l" ? 1 : 0); i++) {
        const p = face[i],
          q = face[(i + 1) % face.length],
          key = Math.min(p, q) + "," + Math.max(p, q);
        if (!seen.has(key)) {
          edges.push([p, q]);
          seen.add(key);
        }
      }
    }
    if (vertices.length > 2500 || edges.length > 6000)
      throw Error(
        "Choose a low-poly reference (up to 2,500 vertices and 6,000 edges)",
      );
  }
  if (!edges.length) throw Error("This OBJ needs mesh faces or lines");
  const axes = [0, 1, 2].map((i) => vertices.map((p) => p[i]));
  const lo = axes.map((a) => Math.min(...a)),
    hi = axes.map((a) => Math.max(...a));
  const extent = Math.max(...hi.map((v, i) => v - lo[i]));
  if (!extent) throw Error("Empty OBJ bounds");
  const origin = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2];
  return {
    name,
    vertices: vertices.map((p) => p.map((v, i) => (v - origin[i]) / extent)),
    edges,
    x: 1,
    z: 0,
    size: 1.5,
  };
}
export function validMesh(m) {
  return (
    m &&
    typeof m.name === "string" &&
    [m.x, m.z, m.size].every(Number.isFinite) &&
    m.size > 0 &&
    Array.isArray(m.vertices) &&
    m.vertices.length <= 2500 &&
    m.vertices.every(
      (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite),
    ) &&
    Array.isArray(m.edges) &&
    m.edges.length <= 6000 &&
    m.edges.every(
      (p) =>
        Array.isArray(p) &&
        p.length === 2 &&
        p.every((i) => Number.isInteger(i) && i >= 0 && i < m.vertices.length),
    )
  );
}
