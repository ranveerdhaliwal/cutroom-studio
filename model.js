import { furniture, joints } from "./set.js";
import { poses } from "./geometry.js";
import { validMesh } from "./mesh.js";
export const types = [
  "Heading",
  "Action",
  "Character",
  "Dialogue",
  "Parenthetical",
  "Transition",
];
export const id = () => crypto.randomUUID();
export function shot(cue, caption = "New shot") {
  return {
    id: id(),
    cue,
    caption,
    duration: 3,
    start: 0,
    asset: "",
    strokes: [],
    camera: {
      lens: 40,
      distance: 4.7,
      height: 1.34,
      yaw: 0,
      tilt: -5,
      center: 0.5,
      actors: [0],
    },
  };
}
export function scene(heading = "INT. NEW LOCATION - DAY") {
  const lines = [
    { id: id(), type: "Heading", text: heading },
    { id: id(), type: "Action", text: "" },
  ];
  return { id: id(), lines, shots: [shot(lines[1].id, "Establishing shot")] };
}
export function project() {
  return { version: 1, title: "Untitled film", scenes: [scene()], assets: [] };
}
const validColour = (value) =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
function validateObject(o, isPerson, check) {
  check(
    o &&
      (o.off === undefined || typeof o.off === "boolean") &&
      (o.hidden === undefined || typeof o.hidden === "boolean") &&
      typeof o.name === "string" &&
      [o.x, o.z].every(Number.isFinite),
  );
  if (!isPerson && !o.kind) return check(validMesh(o));
  check(
    validColour(o.colour) &&
      Number.isFinite(o.height) &&
      o.height > 0 &&
      Number.isFinite(o.angle),
  );
  if (!isPerson)
    return check(
      Object.hasOwn(furniture, o.kind) &&
        [o.width, o.depth].every((n) => Number.isFinite(n) && n > 0) &&
        Number.isFinite(o.y),
    );
  check(
    poses.includes(o.pose) &&
      [o.turn ?? 0, o.nod ?? 0].every(Number.isFinite) &&
      [o.skin, o.hair].every((v) => v === undefined || validColour(v)) &&
      Object.keys(joints).every((k) => o[k] == null || Number.isFinite(o[k])),
  );
}
function validateSet(set, check, key) {
  check(
    set &&
      [undefined, "studio", "bay"].includes(set.backdrop) &&
      Array.isArray(set.cast) &&
      Array.isArray(set.props),
  );
  for (const a of [...set.cast, ...set.props]) {
    validateObject(a, set.cast.includes(a), check);
    key(a.id);
  }
}
function validateChanges(set, b, check) {
  if (b.changes === undefined) return;
  check(set && Array.isArray(b.changes));
  const ids = new Set();
  for (const diff of b.changes) {
    const a = set.cast.find((a) => a.id === diff?.id);
    const item = a ?? set.props.find((a) => a.id === diff?.id);
    check(
      item &&
        !ids.has(diff.id) &&
        Object.keys(diff).every((k) =>
          [
            "id",
            "off",
            "hidden",
            "name",
            "x",
            "y",
            "z",
            "colour",
            "height",
            "angle",
            ...(a
              ? ["turn", "nod", "pose", "hair", "skin", ...Object.keys(joints)]
              : ["size", "width", "depth"]),
          ].includes(k),
        ),
    );
    validateObject({ ...item, ...diff }, !!a, check);
    ids.add(diff.id);
  }
}
export function validate(p) {
  const ids = new Set();
  function check(ok) {
    if (!ok) throw Error("Invalid Cutroom project file");
  }
  function key(v) {
    check(typeof v === "string" && v && !ids.has(v));
    ids.add(v);
  }
  check(
    p?.version === 1 &&
      typeof p.title === "string" &&
      Array.isArray(p.assets) &&
      Array.isArray(p.scenes) &&
      p.scenes.length,
  );
  for (const a of p.assets) {
    key(a.id);
    for (const k of ["name", "url", "path", "rights"])
      check(typeof a[k] === "string");
  }
  for (const s of p.scenes) {
    key(s.id);
    check(
      Array.isArray(s.lines) &&
        s.lines.length &&
        Array.isArray(s.shots) &&
        s.shots.length,
    );
    for (const l of s.lines) {
      key(l.id);
      check(l.breakBefore === undefined || typeof l.breakBefore === "boolean");
      check(types.includes(l.type) && typeof l.text === "string");
    }
    check(s.countdown === undefined || typeof s.countdown === "boolean");
    if (s.poses !== undefined) {
      check(Array.isArray(s.poses));
      for (const p of s.poses) {
        check(
          typeof p.name === "string" &&
            p.settings &&
            poses.includes(p.settings.pose),
        );
        check(
          Object.entries(p.settings).every(
            ([k, v]) =>
              k === "pose" ||
              ((Object.hasOwn(joints, k) || k === "turn" || k === "nod") &&
                Number.isFinite(v)),
          ),
        );
      }
    }
    if (s.set !== undefined) validateSet(s.set, check, key);
    if (s.views !== undefined) {
      check(Array.isArray(s.views));
      for (const v of s.views) {
        check(
          typeof v.name === "string" &&
            v.camera &&
            Array.isArray(v.camera.actors) &&
            !v.camera.actors.length &&
            v.camera.lens > 0 &&
            v.camera.distance > 0 &&
            [
              v.camera.lens,
              v.camera.distance,
              v.camera.yaw,
              v.camera.height,
            ].every(Number.isFinite),
        );
        for (const k of [
          "sun",
          "tilt",
          "center",
          "pan",
          "targetX",
          "targetZ",
          "sensor",
          "roll",
        ])
          check(v.camera[k] === undefined || Number.isFinite(v.camera[k]));
        check(v.camera.sensor === undefined || v.camera.sensor > 0);
      }
    }
    for (const b of s.shots) {
      if (b.isolated !== undefined) validateSet(b.isolated, check, key);
      validateChanges(b.isolated ?? s.set, b, check);
      key(b.id);
      check(
        typeof b.caption === "string" && s.lines.some((l) => l.id === b.cue),
      );
      check(
        typeof b.asset === "string" &&
          (!b.asset || p.assets.some((a) => a.id === b.asset)),
      );
      check(
        Number.isFinite(b.start) &&
          b.start >= 0 &&
          Number.isFinite(b.duration) &&
          b.duration >= 1 / 24,
      );
      check(b.paper === undefined || typeof b.paper === "boolean");
      check(b.showPicture === undefined || typeof b.showPicture === "boolean");
      check(!b.showPicture || (b.paper && b.picture));
      check(b.fillImage === undefined || typeof b.fillImage === "boolean");
      check(
        b.picture === undefined ||
          (typeof b.picture === "string" &&
            b.picture.length <= 24000000 &&
            /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(b.picture)),
      );
      for (const strokes of [b.strokes, b.sketch ?? [], b.pictureInk ?? []]) {
        check(Array.isArray(strokes));
        for (const stroke of strokes) {
          const points = Array.isArray(stroke) ? stroke : stroke?.points;
          if (!Array.isArray(stroke))
            check(
              stroke &&
                validColour(stroke.colour) &&
                Number.isFinite(stroke.width) &&
                stroke.width > 0 &&
                stroke.width <= 50,
            );
          check(
            Array.isArray(points) &&
              points.every(
                (pt) =>
                  Array.isArray(pt) &&
                  pt.length === 2 &&
                  pt.every(Number.isFinite),
              ),
          );
        }
      }
      if (b.mesh) check(validMesh(b.mesh));
      const c = b.camera;
      check(c && Array.isArray(c.actors));
      for (const field of [
        "targetX",
        "targetZ",
        "pan",
        "tilt",
        "roll",
        "sensor",
        "center",
        "sun",
      ])
        check(c[field] === undefined || Number.isFinite(c[field]));
      check(c.sensor === undefined || c.sensor > 0);
      if (c.people !== undefined) {
        check(Array.isArray(c.people) && c.people.length === c.actors.length);
        for (const p of c.people) {
          check(
            p &&
              typeof p === "object" &&
              !Array.isArray(p) &&
              Object.keys(p).every((k) =>
                [
                  "angle",
                  "height",
                  "colour",
                  "pose",
                  "name",
                  "turn",
                  "nod",
                ].includes(k),
              ),
          );
          for (const field of ["angle", "turn", "nod"])
            check(p[field] === undefined || Number.isFinite(p[field]));
          check(
            p.height === undefined ||
              (Number.isFinite(p.height) && p.height > 0),
          );
          check(p.colour === undefined || validColour(p.colour));
          check(p.pose === undefined || poses.includes(p.pose));
          check(p.name === undefined || typeof p.name === "string");
        }
      }
      check(
        c &&
          [c.lens, c.distance, c.height, c.yaw].every(Number.isFinite) &&
          c.distance > 0 &&
          c.lens > 0 &&
          Array.isArray(c.actors) &&
          c.actors.every(Number.isFinite) &&
          (c.depths === undefined ||
            (Array.isArray(c.depths) &&
              c.depths.length === c.actors.length &&
              c.depths.every(Number.isFinite))),
      );
    }
  }
  return p;
}
export function mediaURL(path) {
  let s = path
    .replaceAll("\\", "/")
    .replace(/^\/mnt\/([a-z])\//i, (_, c) => c.toUpperCase() + ":/");
  if (!/^(?:[a-z]:\/|\/(?!\/))/i.test(s))
    throw Error("Resolve needs an absolute local path: " + path);
  return (
    "file://" +
    (s.startsWith("/") ? "" : "/") +
    s
      .split("/")
      .map((v) => (/^[a-z]:$/i.test(v) ? v : encodeURIComponent(v)))
      .join("/")
  );
}
export function timeline(p) {
  validate(p);
  const esc = (s) =>
    s
      .replaceAll("&", "&amp;")
      .replaceAll('"', "&quot;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  const time = (n) => n + "/24s",
    resources = [],
    track = [],
    refs = new Map();
  let offset = 0;
  for (const s of p.scenes)
    for (const b of s.shots) {
      const a = p.assets.find((x) => x.id === b.asset),
        len = Math.max(1, Math.round(b.duration * 24)),
        start = Math.round(b.start * 24);
      const name = esc(b.caption || "Shot");
      if (a?.path) {
        if (!refs.has(a.id)) {
          const ref = "r" + (refs.size + 2);
          refs.set(a.id, ref);
          resources.push(
            '<asset id="' +
              ref +
              '" name="' +
              esc(a.name) +
              '" start="0s" hasVideo="1" hasAudio="' +
              (a.audio === false ? "0" : "1") +
              '" format="r1"><media-rep kind="original-media" src="' +
              esc(mediaURL(a.path)) +
              '"/></asset>',
          );
        }
        track.push(
          '<asset-clip ref="' +
            refs.get(a.id) +
            '" name="' +
            name +
            '" offset="' +
            time(offset) +
            '" start="' +
            time(start) +
            '" duration="' +
            time(len) +
            '"/>',
        );
      } else
        track.push(
          '<gap name="' +
            name +
            '" offset="' +
            time(offset) +
            '" start="0s" duration="' +
            time(len) +
            '"/>',
        );
      offset += len;
    }
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE fcpxml>\n<fcpxml version="1.10"><resources><format id="r1" name="FFVideoFormat1080p24" frameDuration="1/24s" width="1920" height="1080"/>' +
    resources.join("") +
    '</resources><library><event name="Cutroom"><project name="' +
    esc(p.title) +
    '"><sequence format="r1" duration="' +
    time(offset) +
    '" tcStart="0s" tcFormat="NDF"><spine>' +
    track.join("") +
    "</spine></sequence></project></event></library></fcpxml>"
  );
}
