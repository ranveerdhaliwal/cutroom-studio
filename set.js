import { actor, colours, rad } from "./geometry.js";

// The scene owns the physical layout. A shot stores only differences.
export const furniture = {
  Desk: [1.75, 0.76, 0.78, "#995f41"],
  Chair: [0.48, 0.88, 0.5, "#577177"],
  Wall: [4, 2.8, 0.12, "#506a73"],
  Window: [5, 2.8, 0.16, "#435660"],
  Door: [1, 2.2, 0.14, "#855339"],
  Rail: [4, 1.08, 0.1, "#90a4a6"],
  Monitor: [0.63, 0.48, 0.22, "#253840"],
  Radio: [0.34, 0.18, 0.2, "#374652"],
  Box: [0.6, 0.6, 0.6, "#ac7953"],
};
export function prop(kind, x = 0, z = 0, attrs = {}) {
  const [width, height, depth, colour] = furniture[kind];
  return {
    id: crypto.randomUUID(),
    kind,
    name: kind,
    x,
    z,
    y: 0,
    angle: 0,
    width,
    height,
    depth,
    colour,
    ...attrs,
  };
}
export function person(i, attrs = {}) {
  return {
    id: crypto.randomUUID(),
    name: "Actor " + (i + 1),
    x: 0,
    z: 0,
    angle: 0,
    height: 1.76,
    pose: "Standing",
    colour: colours[i % colours.length],
    ...attrs,
  };
}
export function optics({ actors, depths, people, ...settings }) {
  return { ...settings, actors: [] };
}
function oldLayout(b) {
  return {
    cast: b.camera.actors.map((_, i) => actor(b.camera, i)),
    props: b.mesh ? [b.mesh] : [],
  };
}
export function prepare(s) {
  if (s.set) return;
  const layout = oldLayout(s.shots[0]);
  const convert = (l) => ({
    cast: l.cast.map((a, i) => person(i, a)),
    props: l.props.map((m) => ({ ...m, id: crypto.randomUUID() })),
  });
  s.set = convert(layout);
  for (const b of s.shots) {
    const own = oldLayout(b);
    if (JSON.stringify(own) !== JSON.stringify(layout))
      b.isolated = convert(own);
    b.camera = optics(b.camera);
    delete b.mesh;
  }
}
export function resolveSet(s, b) {
  const set = b.isolated ?? s.set;
  const resolve = (item) => ({
    ...item,
    ...b.changes?.find((d) => d.id === item.id),
  });
  return { cast: set.cast.map(resolve), props: set.props.map(resolve) };
}
export function staging(s, b) {
  const set = resolveSet(s, b),
    cast = set.cast.filter((a) => !a.hidden),
    props = set.props.filter((a) => !a.hidden);
  return {
    ...b,
    props,
    backdrop: (b.isolated ?? s.set).backdrop,
    camera: {
      ...b.camera,
      actors: cast.map((a) => a.x),
      depths: cast.map((a) => a.z),
      people: cast,
    },
  };
}
export function update(s, b, item, patch, local) {
  const set = b.isolated ?? s.set;
  const base = [...set.cast, ...set.props].find((a) => a.id === item.id);
  if (!base) throw Error("Object no longer in this scene");
  const existing = b.changes?.find((a) => a.id === item.id);
  if (local && !b.isolated) {
    const diff = existing ?? { id: item.id };
    if (!existing) (b.changes ??= []).push(diff);
    Object.assign(diff, patch);
  } else {
    Object.assign(base, patch);
    // Return the edited fields of this shot to the shared values.
    if (existing) {
      for (const k of Object.keys(patch)) delete existing[k];
      if (Object.keys(existing).length === 1) resetItem(b, item);
    }
  }
}
export function resetItem(b, item) {
  b.changes = b.changes?.filter((a) => a.id !== item.id);
}
export function removeItem(s, b, item) {
  const set = b.isolated ?? s.set;
  for (const k of ["cast", "props"])
    set[k] = set[k].filter((a) => a.id !== item.id);
  for (const shot of s.shots) resetItem(shot, item);
}
export const joints = {
  lean: ["Lean", -25, 55],
  stance: ["Stance", 0, 40],
  stride: ["Step", -38, 38],
  bend: ["Squat", 0, 48],
  leftRaise: ["Left lift", -50, 175],
  rightRaise: ["Right lift", -50, 175],
  leftOpen: ["Left out", 0, 150],
  rightOpen: ["Right out", 0, 150],
  leftBend: ["Left elbow", 0, 145],
  rightBend: ["Right elbow", 0, 145],
};

// Coordinates in local metres. Each piece faces -Z.
export function buildProp(m, face) {
  const { width: w, height: h, depth: d, colour: c } = m,
    a = m.angle * rad,
    cs = Math.cos(a),
    sn = Math.sin(a);
  const trim = "#263842",
    steel = "#829797",
    glow = "#86d5cb";
  function box(x, y, z, u, v, t, col = c) {
    const points = [];
    for (const j of [-1, 1])
      for (const k of [-1, 1])
        for (const i of [-1, 1]) {
          const X = x + (i * u) / 2,
            Z = z + (k * t) / 2;
          points.push([
            m.x + cs * X + sn * Z,
            m.y + y + (j * v) / 2,
            m.z + cs * Z - sn * X,
          ]);
        }
    for (const f of [
      [0, 4, 5, 1],
      [2, 3, 7, 6],
      [4, 6, 7, 5],
      [0, 1, 3, 2],
      [0, 2, 6, 4],
      [1, 5, 7, 3],
    ])
      face(...f.map((i) => points[i]), col);
  }
  switch (m.kind) {
    case "Chair":
    case "Desk": {
      const chair = m.kind === "Chair",
        top = chair ? h * 0.53 : h;
      box(0, top - 0.042, 0, w, 0.084, d);
      for (const i of [-1, 1])
        for (const k of [-1, 1])
          box(
            i * w * 0.4,
            top * 0.48,
            k * d * 0.4,
            0.047,
            top * 0.96,
            0.047,
            trim,
          );
      if (chair) box(0, h * 0.74, d * 0.43, w, h * 0.52, d * 0.14);
      else box(0, h * 0.76, d * 0.38, w * 0.92, h * 0.39, 0.045, trim);
      break;
    }
    case "Window":
      box(0, h * 0.15, 0, w, h * 0.3, d);
      box(0, h * 0.95, 0, w, h * 0.1, d);
      box(0, h * 0.3, 0, w, h * 0.03, d * 1.8, steel);
      for (let i = -2; i <= 2; i++)
        box(i * w * 0.245, h * 0.6, 0, w * 0.015, h * 0.62, d, trim);
      box(0, h * 0.77, 0, w, h * 0.014, d, trim);
      break;
    case "Door":
      box(0, h * 0.5, 0, w, h, d);
      box(0, h * 0.72, -d * 0.51, w * 0.62, h * 0.24, 0.02, steel);
      box(w * 0.32, h * 0.455, -d * 0.7, w * 0.18, 0.036, d * 0.5, trim);
      break;
    case "Monitor":
      box(0, h * 0.06, 0, w * 0.55, h * 0.12, d, trim);
      box(0, h * 0.25, 0, 0.05, h * 0.4, 0.05, steel);
      box(0, h * 0.62, 0, w, h * 0.76, d * 0.24);
      box(0, h * 0.62, -d * 0.125, w * 0.91, h * 0.63, 0.01, "#153441");
      if (!m.off)
        for (let i = -9; i <= 9; i++)
          box(
            w * i * 0.044,
            h * 0.62,
            -d * 0.16,
            w * 0.024,
            h * (0.04 + 0.41 * Math.pow(Math.sin(i * 7.13), 6)),
            0.01,
            glow,
          );
      break;
    case "Radio":
      box(0, h * 0.5, 0, w, h, d);
      for (let i = -3; i <= 3; i++)
        box(
          -w * 0.18,
          h * 0.5 + i * h * 0.09,
          -d * 0.51,
          w * 0.44,
          0.007,
          0.01,
          trim,
        );
      box(w * 0.23, h * 0.67, -d * 0.52, w * 0.28, h * 0.23, 0.02, "#f8ac4e");
      box(w * 0.3, h * 1.72, d * 0.3, 0.01, h * 1.5, 0.01, steel);
      break;
    case "Rail":
      for (const f of [-0.48, 0, 0.48])
        box(f * w, h * 0.5, 0, 0.055, h, d * 0.55);
      for (const f of [0.49, 0.97]) box(0, h * f, 0, w, 0.06, d);
      break;
    default:
      box(0, h * 0.5, 0, w, h, d);
  }
}
