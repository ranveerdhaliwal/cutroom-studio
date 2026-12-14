import { cityAssets, cityShot, cityExcerpts } from "./city-inserts.js";
import { person, prop } from "./set.js";
import { scene, shot } from "./model.js";

const bridgeFilm =
  "e19b23712f7ba72a6efaacefd3cf7840f078889048373149562cd5925f00fca9";
const portFilm =
  "16ab9da1fee252eb4e38b67dfe8d9b2b524567141fa278c036815a6792cbbbeb";
const narrationDuration = 175 / 24;
const excerpts = [
  // Retain footage links for saved Paper Bridge projects.
  { hash: bridgeFilm, start: 97, duration: 5, name: "span" },
  { hash: bridgeFilm, start: 981, duration: 5, name: "crossing" },
  {
    hash: portFilm,
    start: 232.5,
    duration: narrationDuration,
    name: "viewpoints",
  },
  ...cityExcerpts,
];

export function exampleExcerpt(asset, board) {
  const match = excerpts.find(
    (e) =>
      e.hash === asset?.sourceHash &&
      board.start >= e.start &&
      board.start + board.duration <= e.start + e.duration + 0.001,
  );
  if (!match) return null;
  return {
    offset: match.start,
    video: "./examples/sf/" + match.name + ".mp4",
    still: "./examples/sf/" + match.name + ".jpg",
  };
}

function line(s, type, text) {
  const l = { id: crypto.randomUUID(), type, text };
  s.lines.push(l);
  return l.id;
}
function recorded(cue, caption, asset, start, duration) {
  return { ...shot(cue, caption), asset: asset.id, start, duration };
}
function portOpening() {
  const archive = "https://archive.org/details/csf_000566";
  const source = {
    id: "port-1967",
    name: "Port of San Francisco (1967)",
    sourceHash: portFilm,
    url: archive,
    path: "",
    audio: true,
    rights:
      "San Francisco Port Commission · California Revealed. The item states “Public Domain. No restrictions on use.” Original film narration.",
    evidenceURLs: [archive, "https://archive.org/metadata/csf_000566"],
    acquisition: {
      basis: "Archive offered download",
      url: "https://archive.org/download/csf_000566/csf_000566_access.mp4",
    },
  };
  const past = scene("EXT. SAN FRANCISCO - ARCHIVE - DAY");
  past.lines[1].text =
    "A succession of faces. A cable car fills the frame. The old film dissolves to a view across the city.";
  line(past, "Character", "PORT FILM NARRATOR (V.O.)");
  const voice = line(
    past,
    "Dialogue",
    "They gave San Francisco its cosmopolitan character as a city with as many viewpoints as views.",
  );
  past.shots = [
    recorded(
      voice,
      "1967 · faces, street, skyline",
      source,
      232.5,
      narrationDuration,
    ),
  ];

  return { past, source };
}
export function sanFranciscoFilm() {
  const { past, source } = portOpening();
  const room = scene("INT. PIER 41 - PORT RADIO ROOM - LATE AFTERNOON");
  room.countdown = true;
  const jo = person(0, {
    name: "Jo Reyes",
    x: -0.53,
    z: 0.05,
    angle: -32,
    height: 1.71,
    colour: "#248985",
    skin: "#c28b69",
    hair: "#251e27",
    pose: "Seated",
    turn: 2,
  });
  const eli = person(1, {
    name: "Eli Park",
    x: 0.66,
    z: 0.27,
    angle: 46,
    colour: "#ad4b29",
    skin: "#e2af86",
    hair: "#35282a",
    nod: -21,
  });
  const radio = prop("Radio", -0.12, -0.58, { y: 0.76, angle: 10 });
  room.set = {
    backdrop: "bay",
    cast: [jo, eli],
    props: [
      prop("Window", 0, 1.58, { width: 6.5, height: 2.65 }),
      prop("Wall", 2.36, 0, { angle: 90, width: 4.5, colour: "#41616b" }),
      prop("Door", 2.22, 0.13, { angle: 90 }),
      prop("Wall", -2.6, 0, { angle: -90, width: 5, colour: "#36535d" }),
      prop("Rail", 0, 2.74, { width: 7 }),
      prop("Chair", -0.53, 0.05, { angle: -32 }),
      prop("Desk", -0.06, -0.65, {
        width: 2.21,
        depth: 0.67,
        colour: "#895939",
      }),
      radio,
      prop("Monitor", 0.69, -0.52, { angle: -22, y: 0.76 }),
      prop("Box", -1.91, 0.85, {
        width: 0.93,
        height: 0.96,
        depth: 0.84,
        colour: "#45525b",
      }),
      prop("Box", -1.95, 0.9, {
        width: 0.72,
        height: 0.45,
        colour: "#876a4e",
        y: 0.96,
      }),
    ],
  };
  function camera(
    lens,
    distance,
    height,
    yaw,
    targetX,
    targetZ,
    tilt = 0,
    roll = 0,
  ) {
    return {
      actors: [],
      grid: false,
      lens,
      distance,
      height,
      yaw,
      targetX,
      targetZ,
      tilt,
      roll,
      sun: -58,
      center: 0.5,
    };
  }
  const master = camera(32, 2.66, 1.35, -8, 0, 0, -3);
  const joCU = camera(62, 1.48, 1.24, -34, -0.55, 0.05, -2);
  const eliCU = camera(65, 1.75, 1.42, 39, 0.66, 0.27, 5);
  const insert = camera(62, 1, 0.99, 6, -0.12, -0.58, -6, -4);
  const high = camera(26, 2.38, 2.62, 29, 0, -0.36, -33);
  const reverse = camera(30, 1.56, 1.45, 157, -0.17, -0.35, -13);
  room.views = [
    ["Room", master],
    ["Jo", joCU],
    ["Eli", eliCU],
    ["Channel 6", insert],
    ["Ceiling", high],
    ["Reverse", reverse],
  ].map(([name, camera]) => ({ name, camera: { ...camera } }));
  room.lines[1].text =
    "A worn training reel snags on the word VIEWS. On the live feed, a ferry cuts a white seam across the bay. The berth gate starts its one-minute cycle.";
  room.shots = [cityShot(room.lines[1].id, "Pier 41 · inbound camera", "wake")];
  function board(
    seconds,
    caption,
    cam,
    speaker,
    text,
    joAction = {},
    eliAction = {},
  ) {
    if (speaker) line(room, "Character", speaker);
    const cue = line(room, speaker ? "Dialogue" : "Action", text);
    const changes = [
      { id: jo.id, ...joAction },
      { id: eli.id, ...eliAction },
    ].filter((d) => Object.keys(d).length > 1);
    room.shots.push({
      ...shot(cue, caption),
      duration: seconds,
      camera: { ...cam },
      changes,
    });
  }
  board(
    4,
    "Master · a second carrier breaks in",
    master,
    "ELI",
    "Channel six is playing the training reel. Jo, the projector's unplugged.",
  );
  board(
    3,
    "Insert · the needle jumps",
    insert,
    "MAN (RADIO)",
    "Joey. Look for the pelicans.",
  );
  const crossing = line(room, "Action", "A line of pelicans skims the wake.");
  room.shots.push(cityShot(crossing, "Live feed · pelicans", "pelicans"));
  board(
    3.25,
    "Jo punches the talk key",
    joCU,
    "JO",
    "Nobody's called me Joey since I was six.",
    { lean: 12, rightRaise: 46, rightBend: 38, nod: -10 },
  );
  board(
    4,
    "Reverse · the man knows the crossing",
    reverse,
    "MAN (RADIO)",
    "You put your tooth in my coat pocket. I still owe you a dollar.",
  );
  board(2, "Jo looks up", joCU, "JO", "Dad?", { turn: 42, nod: 11 });
  board(
    4,
    "Eli checks the passenger log",
    eliCU,
    "ELI",
    "Jo. Your dad went overboard in ninety-eight.",
    { turn: -17, nod: 23 },
    { turn: 5, nod: -18 },
  );
  board(
    4,
    "High wide · Jo reaches across the desk",
    high,
    "JO",
    "That's his voice. Open the gate.",
    { lean: 18, leftRaise: 53, leftBend: 23 },
    { pose: "Reaching", angle: 51 },
  );
  board(
    4,
    "Insert · the carrier changes pitch",
    insert,
    "PORT AUTOMATION (V.O.)",
    "Berth full. Speak the name of one departing passenger.",
  );
  board(
    4,
    "Eli backs away from the radio",
    master,
    "ELI",
    "Don't say a word. That mic is live.",
    { nod: 19, turn: -25 },
    { pose: "Hands up", angle: 60, x: 0.95 },
  );
  board(
    3,
    "The voice cracks",
    joCU,
    "DAD (RADIO)",
    "Honey, the water's up to my chin.",
    { turn: 22, nod: -11 },
  );
  board(
    3,
    "Jo turns away from the mic",
    camera(54, 1.23, 1.32, -47, -0.53, 0.05, -5),
    "JO",
    "Eli, kill the power!",
    { turn: -39, nod: 20 },
  );
  board(
    3,
    "Hold on Eli · he realizes first",
    eliCU,
    "PORT AUTOMATION (V.O.)",
    "Thank you, Eli.",
    { turn: -39 },
    { nod: 0, angle: 29, turn: 6 },
  );
  board(
    3,
    "Overhead · he tears out the cable",
    high,
    null,
    "Eli dives for the plug. The monitor goes dark. The radio stays lit.",
    {},
    { pose: "Reaching", lean: 52, angle: 26, nod: -23 },
  );
  board(
    4,
    "Locked master · hold the empty mark",
    master,
    null,
    "A ferry bell. Eli is gone. Jo looks at the empty doorway, then back at her desk.",
    { turn: -15, nod: 6 },
    { hidden: true },
  );
  board(
    3,
    "A familiar voice on six",
    insert,
    "ELI (RADIO)",
    "Jo? It's me. I'm on the boat.",
    {},
    { hidden: true },
  );
  board(
    3,
    "Match the earlier close-up · no recognition",
    joCU,
    "JO",
    "Can I get your name, sir?",
    { nod: -7, turn: 0 },
    { hidden: true },
  );

  for (const b of room.shots.slice(-4))
    b.changes.push({
      id: room.set.props.find((m) => m.kind === "Monitor").id,
      off: true,
    });
  return {
    version: 1,
    title: "The Return Channel",
    scenes: [past, room],
    assets: [source, ...cityAssets()],
  };
}

// Earlier Cutroom examples share the same rights records and preview resolver.
function pickup(cue, caption, duration, camera, strokes) {
  return { ...shot(cue, "To film · " + caption), duration, camera, strokes };
}

export function inThePicture() {
  const { past, source } = portOpening();
  const now = scene("EXT. SAN FRANCISCO WATERFRONT - DAY");
  now.lines[1].text =
    "Cut to the ferry wake. The Golden Gate hangs in the haze. Two passengers turn to look back.";
  const opening = cityShot(
    now.lines[1].id,
    "Looking back at the bridge",
    "wake",
  );
  line(
    now,
    "Action",
    "At the rail, Jo holds her phone horizontally. A thumb nudges Eli out of the frame.",
  );
  line(now, "Character", "JO");
  const request = line(
    now,
    "Dialogue",
    "Duck a second. I promised Mom a picture.",
  );
  const phone = pickup(
    request,
    "Over Jo's shoulder · frame the bridge inside her phone",
    4,
    {
      lens: 50,
      distance: 3.2,
      height: 1.55,
      yaw: 0,
      actors: [-1.25],
      depths: [0],
    },
    [
      [
        [0.34, 0.28],
        [0.84, 0.28],
        [0.84, 0.67],
        [0.34, 0.67],
        [0.34, 0.28],
      ],
      [
        [0.36, 0.53],
        [0.82, 0.51],
      ],
      [
        [0.49, 0.53],
        [0.49, 0.37],
      ],
      [
        [0.72, 0.52],
        [0.72, 0.35],
      ],
      [
        [0.48, 0.37],
        [0.58, 0.47],
        [0.63, 0.47],
        [0.72, 0.35],
      ],
      [
        [0.24, 0.88],
        [0.38, 0.65],
        [0.44, 0.64],
      ],
    ],
  );
  const crossing = line(
    now,
    "Action",
    "Pelicans skim the bay. Jo follows them with the phone. By the time she finds the shutter, they're gone.",
  );
  const flight = cityShot(
    crossing,
    "Pelicans cross low over the water",
    "pelicans",
  );
  line(now, "Action", "Eli stays crouched below the rail. He looks up.");
  line(now, "Character", "ELI");
  const answer = line(now, "Dialogue", "She's seen the bridge, Jo.");
  const reverse = pickup(
    answer,
    "Low reverse · Eli looks up at Jo",
    3,
    {
      lens: 65,
      distance: 4.2,
      height: 1.1,
      yaw: -8,
      actors: [0.25],
      depths: [0],
    },
    [
      [
        [0.02, 0.81],
        [0.99, 0.7],
      ],
      [
        [0.1, 0.8],
        [0.1, 0.99],
      ],
      [
        [0.87, 0.72],
        [0.87, 0.99],
      ],
    ],
  );
  const end = line(
    now,
    "Action",
    "Jo flips the camera. Eli rises into the space beside her. We see the two of them. Her thumb taps the shutter.",
  );
  const selfie = pickup(
    end,
    "Phone POV · both faces settle into frame; cut on the tap",
    4,
    {
      lens: 28,
      distance: 2.3,
      height: 1.5,
      yaw: 0,
      actors: [-0.36, 0.36],
      depths: [0, 0.06],
    },
    [
      [
        [0.09, 0.27],
        [0.09, 0.14],
        [0.22, 0.14],
      ],
      [
        [0.78, 0.14],
        [0.91, 0.14],
        [0.91, 0.27],
      ],
      [
        [0.09, 0.72],
        [0.09, 0.86],
        [0.22, 0.86],
      ],
      [
        [0.78, 0.86],
        [0.91, 0.86],
        [0.91, 0.72],
      ],
    ],
  );
  now.shots = [opening, phone, flight, reverse, selfie];
  return {
    version: 1,
    title: "In the Picture",
    scenes: [past, now],
    assets: [source, ...cityAssets()],
  };
}

export function paperBridge() {
  const hash = bridgeFilm,
    archive = "https://archive.org/details/Bridging1937";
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
    camera: {
      lens: 65,
      distance: 3,
      height: 1.1,
      yaw: 0,
      actors: [],
      depths: [],
    },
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
