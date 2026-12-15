import { validate } from "./model.js";
import { prepare, staging } from "./set.js";
import { draw } from "./camera.js";
import {
  sanFranciscoFilm,
  inThePicture,
  paperBridge,
  exampleExcerpt,
} from "./sf-example.js";

export const examples = [
  {
    make: sanFranciscoFilm,
    note: "A port operator has one minute to bring a voice back from the bay.",
    scene: 1,
    shot: 1,
  },
  {
    make: inThePicture,
    note: "Jo tries to take a picture on the ferry for her mother.",
    scene: 1,
    shot: 0,
  },
  {
    make: paperBridge,
    note: "A paper map, a missed bus and two views of the Bay Bridge.",
    scene: 0,
    shot: 0,
  },
];
export const oldKeys = [
  "cutroom.v1",
  "cutroom.blocking.v1",
  "cutroom.signal.v1",
];
const connection = new Promise((resolve, reject) => {
  const req = indexedDB.open("cutroom-projects", 1);
  req.onupgradeneeded = () =>
    req.result.createObjectStore("projects", { keyPath: "id" });
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
export async function records(id) {
  const db = await connection;
  return new Promise((resolve, reject) => {
    const store = db.transaction("projects").objectStore("projects");
    const req = id ? store.get(id) : store.getAll();
    req.onsuccess = () =>
      resolve(
        id ? req.result : req.result.sort((a, b) => b.modified - a.modified),
      );
    req.onerror = () => reject(req.error);
  });
}
// A transaction checks the revision before overwriting an existing film. Two
// open editors must never silently replace each other's script.
export async function put(entry) {
  const db = await connection;
  return new Promise((resolve, reject) => {
    const tx = db.transaction("projects", "readwrite"),
      store = tx.objectStore("projects");
    const req = store.get(entry.id);
    let error;
    req.onsuccess = () => {
      if ((req.result?.revision ?? 0) !== entry.revision) {
        error = Error(
          "Changed in another tab. Export this copy before reopening.",
        );
        tx.abort();
        return;
      }
      store.put({ ...entry, revision: entry.revision + 1 });
    };
    tx.oncomplete = () => resolve(entry.revision + 1);
    tx.onabort = () =>
      reject(error ?? tx.error ?? Error("Could not save project"));
  });
}
export async function readLibrary() {
  const entries = await records(),
    bad = [];
  for (const key of oldKeys) {
    if (entries.some((e) => e.id === key)) continue;
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    try {
      const film = validate(JSON.parse(raw));
      const entry = {
        id: key,
        film,
        revision: 0,
        modified: 0,
        legacy: true,
        files: {},
        ...startPoint(film),
      };
      entry.revision = await put(entry);
      entries.push(entry);
    } catch {
      bad.push({ key, raw });
    }
  }
  return { entries, bad };
}
export function startPoint(film) {
  const s =
    film.scenes.find((s) => s.countdown) ??
    (film.title === "In the Picture" ? film.scenes[1] : null) ??
    film.scenes[0];
  return {
    sceneId: s.id,
    shotId: (s.shots.find((b) => !b.asset) ?? s.shots[0]).id,
  };
}
export function duration(shots) {
  const secs = Math.round(shots.reduce((n, b) => n + b.duration, 0));
  return Math.floor(secs / 60) + ":" + String(secs % 60).padStart(2, "0");
}
export function poster(film, s, b) {
  const a = film.assets.find((a) => a.id === b.asset);
  const still = exampleExcerpt(a, b);
  if (still && !b.paper && !b.strokes.length) {
    const img = new Image();
    img.src = still.still;
    img.alt = "";
    return img;
  }
  const cv = document.createElement("canvas");
  cv.width = 480;
  cv.height = 270;
  prepare(s);
  draw(cv, staging(s, b));
  return cv;
}
export function projectCard(entry, action, description) {
  const { film } = entry;
  const s = film.scenes.find((s) => s.id === entry.sceneId) ?? film.scenes[0];
  const b = s.shots.find((b) => b.id === entry.shotId) ?? s.shots[0];
  const shots = film.scenes.flatMap((s) => s.shots);
  const card = document.createElement("button");
  card.className = "film";
  const title = document.createElement("strong"),
    info = document.createElement("span"),
    note = document.createElement("span"),
    cover = document.createElement("div");
  title.textContent = film.title || "Untitled film";
  info.textContent = [
    film.scenes.length + " scene" + (film.scenes.length === 1 ? "" : "s"),
    shots.length + " shot" + (shots.length === 1 ? "" : "s"),
    duration(shots),
  ].join("  ·  ");
  note.textContent =
    description ??
    (entry.modified
      ? "Edited " +
        new Date(entry.modified).toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        })
      : "Previous browser save");
  cover.className = "cover";
  cover.append(poster(film, s, b));
  note.className = "note";
  card.append(cover, title, info, note);
  card.onclick = action;
  return card;
}
