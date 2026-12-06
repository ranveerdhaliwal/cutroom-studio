import { scene, shot } from "./model.js";

const hash = "e19b23712f7ba72a6efaacefd3cf7840f078889048373149562cd5925f00fca9";
const archive = "https://archive.org/details/Bridging1937";
const excerpts = [
  { start: 97, name: "span" },
  { start: 981, name: "crossing" },
];

export function exampleExcerpt(asset, board) {
  if (asset?.sourceHash !== hash) return null;
  const match = excerpts.find(
    (e) =>
      board.start >= e.start && board.start + board.duration <= e.start + 5.001,
  );
  return (
    match && {
      offset: match.start,
      video: "./examples/sf/" + match.name + ".mp4",
      still: "./examples/sf/" + match.name + ".jpg",
    }
  );
}

export function sanFranciscoFilm() {
  const source = {
    id: "bridging-1937",
    name: "Bridging San Francisco Bay (ca. 1937)",
    sourceHash: hash,
    url: archive,
    path: "",
    audio: false,
    rights:
      "Jam Handy Organization · Prelinger Archives. The Archive item carries the legacy public-domain dedication. Both demo excerpts use picture only.",
    evidenceURLs: [
      archive,
      "https://archive.org/metadata/Bridging1937",
      "https://www.panix.com/~footage/prelarch.html",
    ],
    acquisition: {
      basis: "Archive offered download",
      url: "https://archive.org/download/Bridging1937/Bridging1937.mp4",
    },
  };
  const day = scene("EXT. EMBARCADERO - DAY");
  const night = scene("EXT. BAY BRIDGE WATERFRONT - DUSK");
  function line(s, type, text) {
    const l = { id: crypto.randomUUID(), type, text };
    s.lines.push(l);
    return l.id;
  }
  day.lines[1].text =
    "In the old film the bridge cuts across the water, a single pencil stroke.";
  const wide = shot(day.lines[1].id, "Archive wide · the bridge by daylight");
  Object.assign(wide, { asset: source.id, start: 97, duration: 5 });
  const hands = line(
    day,
    "Action",
    "At the railing, Jo folds a paper map until Oakland touches San Francisco.",
  );
  line(day, "Character", "JO");
  line(day, "Dialogue", "There. Now we're neighbors.");
  const insert = shot(hands, "Insert · fold the map on the line of the bridge");
  Object.assign(insert, {
    duration: 4,
    camera: { lens: 65, distance: 3, height: 1.1, yaw: 0, actors: [], depths: [] },
    strokes: [
      [
        [0.22, 0.28],
        [0.69, 0.2],
        [0.83, 0.7],
        [0.32, 0.81],
        [0.22, 0.28],
      ],
      [
        [0.46, 0.25],
        [0.56, 0.75],
      ],
      [
        [0.27, 0.64],
        [0.48, 0.51],
        [0.75, 0.38],
      ],
    ],
  });
  day.shots = [wide, insert];
  night.lines[1].text =
    "In the same old film the deck lights come on. The line becomes a road.";
  const lights = shot(night.lines[1].id, "Match cut · bridge lights at dusk");
  Object.assign(lights, { asset: source.id, start: 981, duration: 5 });
  line(night, "Character", "ELI");
  const reply = line(night, "Dialogue", "Great. Tell that to the bus.");
  const last = shot(reply, "Two-shot · hold on Jo as Eli pockets the map");
  Object.assign(last, {
    duration: 4,
    camera: {
      lens: 40,
      distance: 5,
      height: 1.45,
      yaw: 10,
      actors: [-0.7, 0.7],
      depths: [0, 0.25],
    },
    strokes: [
      [
        [0.02, 0.74],
        [0.96, 0.62],
      ],
      [
        [0.12, 0.72],
        [0.12, 0.98],
      ],
      [
        [0.85, 0.65],
        [0.85, 0.95],
      ],
    ],
  });
  night.shots = [lights, last];
  return {
    version: 1,
    title: "Paper Bridge",
    scenes: [day, night],
    assets: [source],
  };
}
