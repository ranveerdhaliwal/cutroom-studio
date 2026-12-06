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
    camera: { lens: 35, distance: 6, height: 1.6, yaw: 0, actors: [0] },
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
      check(types.includes(l.type) && typeof l.text === "string");
    }
    for (const b of s.shots) {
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
      check(
        Array.isArray(b.strokes) &&
          b.strokes.every(
            (st) =>
              Array.isArray(st) &&
              st.every(
                (pt) =>
                  Array.isArray(pt) &&
                  pt.length === 2 &&
                  pt.every(Number.isFinite),
              ),
          ),
      );
      if (b.mesh) check(validMesh(b.mesh));
      const c = b.camera;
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
