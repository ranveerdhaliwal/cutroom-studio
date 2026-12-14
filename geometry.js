// Scene coordinates are metres, with Y up. A neutral actor faces the camera at -Z.
export const rad = Math.PI / 180;
export const colours = ["#297a81", "#b95a3e", "#6962a4", "#95722f", "#48735b"];
export const poses = [
  "Standing",
  "Walking",
  "Seated",
  "Crouching",
  "Holding phone",
  "Pointing",
  "On radio",
  "Hands up",
  "Reaching",
  "Listening",
];
export function actor(c, i) {
  return {
    x: c.actors[i],
    z: c.depths?.[i] ?? (i % 2) * 1.5,
    height: 1.76,
    angle: 0,
    pose: poses[0],
    name: "Actor " + (i + 1),
    colour: colours[i % colours.length],
    ...c.people?.[i],
  };
}
export function cameraPosition(c) {
  return [
    (c.targetX ?? 0) - Math.sin(c.yaw * rad) * c.distance,
    (c.targetZ ?? 0) - Math.cos(c.yaw * rad) * c.distance,
  ];
}
export function view(c, w, h) {
  const [cx, cz] = cameraPosition(c);
  const yaw = (c.yaw + (c.pan ?? 0)) * rad,
    tilt = (c.tilt ?? 0) * rad,
    roll = (c.roll ?? 0) * rad;
  const f = (w * c.lens) / (c.sensor ?? 36);
  const sy = Math.sin(yaw),
    cy = Math.cos(yaw),
    st = Math.sin(tilt),
    ct = Math.cos(tilt),
    sr = Math.sin(roll),
    cr = Math.cos(roll);
  function project([x, y, z]) {
    const side = (x - cx) * cy - (z - cz) * sy,
      front = (x - cx) * sy + (z - cz) * cy;
    const up = (y - c.height) * ct - front * st,
      depth = front * ct + (y - c.height) * st;
    if (depth < 0.035) return null;
    return [
      w * 0.5 + (f * (side * cr + up * sr)) / depth,
      h * (c.center ?? 0.42) - (f * (up * cr - side * sr)) / depth,
      1 / depth,
    ];
  }
  project.depth = ([x, y, z]) =>
    ((x - cx) * sy + (z - cz) * cy) * ct + (y - c.height) * st;
  return project;
}

export function posture(a) {
  const values = {
    lean: 0,
    bend: 0,
    stance: 5,
    stride: 0,
    leftRaise: 5,
    leftOpen: 11,
    leftBend: 9,
    rightRaise: 5,
    rightOpen: 11,
    rightBend: 9,
  };
  const presets = {
    Walking: {
      stride: 29,
      lean: 6,
      leftRaise: 32,
      rightRaise: -25,
      leftBend: 16,
      rightBend: 12,
    },
    Seated: {
      leftRaise: 13,
      leftBend: 72,
      rightRaise: 13,
      rightBend: 72,
      stance: 8,
    },
    Crouching: {
      bend: 46,
      lean: 36,
      stance: 19,
      leftRaise: 33,
      rightRaise: 33,
      leftBend: 30,
      rightBend: 30,
    },
    "Holding phone": {
      leftRaise: 44,
      rightRaise: 44,
      leftOpen: 0,
      rightOpen: 0,
      leftBend: 81,
      rightBend: 81,
    },
    Pointing: { leftRaise: 89, leftBend: 5, leftOpen: 6 },
    "On radio": { rightRaise: 30, rightBend: 142, rightOpen: 0 },
    "Hands up": {
      leftOpen: 86,
      rightOpen: 86,
      leftRaise: 0,
      rightRaise: 0,
      leftBend: 95,
      rightBend: 95,
    },
    Reaching: { lean: 23, rightRaise: 64, rightBend: 14, rightOpen: 2 },
    Listening: { lean: 9, leftRaise: 28, leftBend: 143, leftOpen: 0 },
  };
  Object.assign(values, presets[a.pose]);
  for (const k in values) values[k] = a[k] ?? values[k];
  return values;
}
export function rig(a) {
  const p = posture(a),
    seated = a.pose === "Seated";
  const reach = Math.hypot(p.stance, p.stride) / 100;
  const drop = seated
    ? 0.375
    : p.bend / 100 + 0.79 - Math.sqrt(Math.max(0.25, 0.79 ** 2 - reach ** 2));
  const tilt = p.lean * rad;
  return {
    p,
    seated,
    drop,
    lean: -0.63 * Math.sin(tilt),
    lower: 0.63 * (1 - Math.cos(tilt)),
  };
}

const plus = (a, b) => a.map((v, i) => v + b[i]);
const minus = (a, b) => a.map((v, i) => v - b[i]);
const times = (a, k) => a.map((v) => v * k);
const cross = ([a, b, c], [x, y, z]) => [
  b * z - c * y,
  c * x - a * z,
  a * y - b * x,
];
const unit = (v) => times(v, 1 / (Math.hypot(...v) || 1));

export function figure(person, face) {
  const { x, z, angle, pose, colour } = person;
  const ca = Math.cos(angle * rad),
    sa = Math.sin(angle * rad),
    scale = person.height / 1.76;
  let head = false;
  const turn = (person.turn ?? 0) * rad,
    nod = (person.nod ?? 0) * rad;
  function world([u, v, w]) {
    if (head) {
      const dy = v - (1.53 - drop - lower),
        dz = w - lean;
      const rotated = dy * Math.sin(nod) + dz * Math.cos(nod);
      v = 1.53 - drop - lower + dy * Math.cos(nod) - dz * Math.sin(nod);
      w = lean + rotated * Math.cos(turn) - u * Math.sin(turn);
      u = u * Math.cos(turn) + rotated * Math.sin(turn);
    }
    return [
      x + scale * (ca * u + sa * w),
      scale * v,
      z + scale * (ca * w - sa * u),
    ];
  }
  const skin = person.skin ?? "#d4a688",
    hair = person.hair ?? "#3c3538",
    pants = "#354357",
    shoes = "#252e37";
  const n = 16;
  function surface(rings, color) {
    const rows = rings.map((row) => row.map(world));
    for (let i = 1; i < rows.length; i++)
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n;
        face(rows[i - 1][j], rows[i][j], rows[i][k], rows[i - 1][k], color);
      }
  }
  function ring(origin, right, forward) {
    return Array.from({ length: n }, (_, i) => {
      const theta = (2 * Math.PI * i) / n;
      return plus(
        origin,
        plus(times(right, Math.cos(theta)), times(forward, Math.sin(theta))),
      );
    });
  }
  function profile(rows, color) {
    surface(
      rows.map(([y, r, d, offset = 0, side = 0]) =>
        ring([side, y, offset], [r, 0, 0], [0, 0, d]),
      ),
      color,
    );
  }
  function limb(p, q, r, s, color) {
    const axis = unit(minus(q, p));
    const a = unit(
        cross(axis, Math.abs(axis[0]) > 0.9 ? [0, 0, 1] : [1, 0, 0]),
      ),
      b = cross(a, axis);
    surface(
      [
        [-0.14, 0],
        [-0.08, r * 0.76],
        [0, r],
        [0.22, r],
        [0.92, s],
        [1, s * 0.93],
        [1.095, 0],
      ].map(([t, width]) =>
        ring(plus(p, times(minus(q, p), t)), times(a, width), times(b, width)),
      ),
      color,
    );
  }
  const { p, seated, drop, lean, lower } = rig(person);
  const body = (y, depth = 0) => {
    const t = Math.min(1, Math.max(0, (y - 0.9) / 0.63));
    return [y - drop - t * lower, depth + lean * t];
  };
  const torso = (rows, color) =>
    profile(
      rows.map(([y, r, d, dz = 0]) => {
        const [v, b] = body(y, dz);
        return [v, r, d, b];
      }),
      color,
    );
  torso(
    [
      [0.79, 0.06, 0.08],
      [0.875, 0.169, 0.117],
      [1.02, 0.152, 0.115],
    ],
    pants,
  );
  torso(
    [
      [0.92, 0.169, 0.118],
      [0.96, 0.176, 0.126],
      [1.1, 0.151, 0.108],
      [1.31, 0.194, 0.132, -0.01],
      [1.406, 0.213, 0.099],
      [1.47, 0.094, 0.077],
      [1.468, 0, 0],
    ],
    colour,
  );
  torso(
    [
      [1.427, 0.066, 0.063],
      [1.55, 0.065, 0.064],
    ],
    skin,
  );
  head = true;
  torso(
    [
      [1.49, 0.012, 0.03, -0.064],
      [1.51, 0.058, 0.063, -0.043],
      [1.56, 0.083, 0.092, -0.022],
      [1.63, 0.091, 0.11, -0.01],
      [1.695, 0.084, 0.095],
      [1.74, 0.038, 0.04],
    ],
    skin,
  );
  torso(
    [
      [1.56, 0.08, 0.055, 0.045],
      [1.64, 0.099, 0.093, 0.022],
      [1.68, 0.097, 0.124, -0.006],
      [1.735, 0.081, 0.097],
      [1.763, 0.039, 0.05],
      [1.77, 0, 0],
    ],
    hair,
  );
  torso(
    [
      [1.575, 0.019, 0.021, -0.114],
      [1.585, 0.017, 0.022, -0.126],
      [1.63, 0.013, 0.013, -0.107],
    ],
    skin,
  );
  // Small facial planes and ears make eyelines and profile angles readable.
  function detail(x, y, z, width, height, depth, color) {
    const center = body(y, z);
    profile(
      [
        [-1, 0],
        [0, 1],
        [1, 0],
      ].map(([dy, r]) => [
        center[0] + height * dy,
        r * width,
        r * depth,
        center[1],
        x,
      ]),
      color,
    );
  }
  detail(0, 1.546, -0.114, 0.024, 0.004, 0.005, "#774f45");
  for (const side of [-1, 1]) {
    detail(0.034 * side, 1.618, -0.114, 0.013, 0.006, 0.005, hair);
    detail(0.036 * side, 1.636, -0.112, 0.022, 0.004, 0.006, hair);
    detail(0.093 * side, 1.597, -0.005, 0.012, 0.03, 0.021, skin);
  }
  head = false;
  for (const side of [-1, 1]) {
    const point = (x, y, z = 0) => [side * x, ...body(y, z)];
    const hip = point(0.09, 0.89);
    const foot = [
      side * (0.09 + p.stance / 100),
      0.104,
      seated ? -0.405 + (side * p.stride) / 100 : (side * p.stride) / 100,
    ];
    // Solve the knee in the forward half-plane with the ankle fixed on the floor.
    const leg = minus(foot, hip),
      axis = unit(leg);
    const forward = unit(cross([1, 0, 0], axis));
    const reach = Math.sqrt(
      Math.max(0, 0.397 ** 2 - (Math.hypot(...leg) / 2) ** 2),
    );
    const knee = plus(plus(hip, times(leg, 0.5)), times(forward, reach));
    limb(hip, knee, 0.09, 0.067, pants);
    limb(knee, foot, 0.068, 0.047, pants);
    profile(
      [
        [0.012, 0.061, 0.129, foot[2] - 0.055, foot[0]],
        [0.068, 0.064, 0.134, foot[2] - 0.055, foot[0]],
        [0.12, 0.05, 0.075, foot[2], foot[0]],
        [0.125, 0, 0, foot[2], foot[0]],
      ],
      shoes,
    );
    const arm = side === 1 ? "left" : "right";
    const pitch = p[arm + "Raise"] * rad,
      spread = p[arm + "Open"] * rad,
      flex = p[arm + "Bend"] * rad;
    const shoulder = point(0.176, 1.36);
    const upper = [
      side * Math.sin(spread),
      -Math.cos(pitch) * Math.cos(spread),
      -Math.sin(pitch) * Math.cos(spread),
    ];
    const elbow = plus(shoulder, times(upper, 0.29));
    const hinge = [0, Math.sin(pitch), -Math.cos(pitch)];
    const up = [
      -side * Math.cos(spread),
      Math.cos(pitch) * Math.sin(spread),
      Math.sin(pitch) * Math.sin(spread),
    ];
    const mix = Math.min(1, Math.max(0, (p[arm + "Open"] - 30) / 55));
    const tangent = unit(plus(times(hinge, 1 - mix), times(up, mix)));
    const fore = plus(
      times(upper, Math.cos(flex)),
      times(tangent, Math.sin(flex)),
    );
    const wrist = plus(elbow, times(fore, 0.25));
    if (pose === "Holding phone") wrist[0] = side * 0.085;
    if (pose === "On radio" && side === -1)
      limb(
        plus(wrist, [0, -0.03, 0]),
        plus(wrist, [0, 0.14, 0]),
        0.04,
        0.036,
        shoes,
      );
    limb(shoulder, elbow, 0.074, 0.05, colour);
    limb(elbow, wrist, 0.052, 0.034, colour);
    limb(
      wrist,
      plus(wrist, times(unit(minus(wrist, elbow)), 0.112)),
      0.036,
      0.028,
      skin,
    );
  }
  if (pose === "Holding phone") {
    const y =
      body(1.36)[0] -
      0.29 * Math.cos(p.leftRaise * rad) -
      0.25 * Math.cos((p.leftRaise + p.leftBend) * rad);
    const z =
      body(1.36)[1] -
      0.29 * Math.sin(p.leftRaise * rad) -
      0.25 * Math.sin((p.leftRaise + p.leftBend) * rad);
    profile(
      [
        [y, 0.097, 0.013, z],
        [y + 0.103, 0.097, 0.013, z],
        [y + 0.103, 0, 0, z],
      ],
      shoes,
    );
  }
}

export function shade(a, b, d, hex, light) {
  const normal = unit(cross(minus(b, a), minus(d, a)));
  const k =
    0.55 +
    0.57 *
      Math.max(
        0,
        normal[0] * light[0] + normal[1] * light[1] + normal[2] * light[2],
      ) +
    0.095 * normal[1];
  const rgb = parseInt(hex.slice(1), 16);
  return [
    Math.min(255, (rgb >> 16) * k + 8),
    Math.min(255, ((rgb >> 8) & 255) * k + 8),
    Math.min(255, (rgb & 255) * k + 10),
  ];
}
