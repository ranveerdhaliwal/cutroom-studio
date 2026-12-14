import { setupReferences } from "./references.js";
import { setupWriting } from "./writing.js";
import { setupDividers } from "./dividers.js";
import { prepare, staging, optics } from "./set.js";
import { setupComposition } from "./composition.js";
import {
  put,
  readLibrary,
  examples,
  oldKeys,
  projectCard,
  duration,
  startPoint,
} from "./projects.js";
import {
  sanFranciscoFilm,
  inThePicture,
  exampleExcerpt,
} from "./sf-example.js";
import { readMesh } from "./mesh.js";
import {
  id,
  types,
  scene,
  shot,
  project,
  validate,
  timeline,
} from "./model.js";
import { draw } from "./camera.js";
const $ = (s) => document.getElementById(s),
  make = (tag, text) =>
    Object.assign(document.createElement(tag), { textContent: text ?? "" });
const main = document.querySelector("main");
const notice = (t) => ($("status").textContent = t);
let film,
  sc,
  panel,
  active,
  current,
  entries = [],
  saving = Promise.resolve(),
  saveError = false,
  pending = 0;
let layoutChoice = null;
function fitBoards() {
  if (!current) return;
  const total = sc.shots.length;
  const multi =
    layoutChoice ?? (innerWidth >= 1650 && innerHeight >= 950 && total > 10);
  main.classList.toggle("overview", multi);
  $("storyGrid").textContent = multi ? "Filmstrip" : "Overview";
  if (multi) {
    const columns = Math.min(
      Math.floor((innerWidth - 28) / 122),
      Math.max(1, Math.ceil(total / 2)),
    );
    const width = Math.min(
      230,
      Math.floor((innerWidth - 55) / columns - 8),
      Math.max(112, Math.floor((innerHeight * 0.4 - 135) * 0.88)),
    );
    main.style.setProperty("--thumb", width + "px");
    main.style.setProperty("--cols", columns);
    main.style.setProperty(
      "--sheet",
      Math.ceil(56 + (total > 1 ? 2 : 1) * ((width * 9) / 16 + 33)) + "px",
    );
  }
}
const writing = setupWriting({
  state: () => ({ film, sc, panel, active }),
  select: selectLine,
  download,
  refreshNames: dictionaries,
  changed() {
    nav();
    cues();
    persist();
  },
});
setupDividers();
new ResizeObserver(() => {
  writing.resize();
  if (current && !$("script").contains(document.activeElement))
    writing.reveal(active);
}).observe($("script"));
window.addEventListener("resize", fitBoards);
const compose = setupComposition(() => {
  persist();
  if (!$("composer").classList.contains("expanded")) boards();
});
$("expand").addEventListener("click", () => {
  if (!$("composer").classList.contains("expanded")) {
    boards();
    revealShot();
  }
});
function persist() {
  const entry = current;
  if (!entry) return;
  entry.modified = Date.now();
  pending++;
  notice("Saving…");
  saving = saving.then(async () => {
    try {
      entry.revision = await put(entry);
      saveError = false;
      delete $("status").dataset.error;
      if (
        current === entry &&
        pending === 1 &&
        $("status").textContent === "Saving…"
      )
        notice("Saved on this device");
    } catch (e) {
      saveError = true;
      $("status").dataset.error = "true";
      notice(
        e.message.includes("another tab")
          ? e.message
          : "Save failed · export project for backup",
      );
    } finally {
      pending--;
    }
  });
}
window.addEventListener("beforeunload", (e) => {
  if (saveError || pending) {
    e.preventDefault();
    e.returnValue = true;
  }
});
function workspace(open) {
  main.hidden = !open;
  $("library").hidden = $("homeTools").hidden = open;
  for (const key of ["editTools", "projects", "title"]) $(key).hidden = !open;
  document.title = open
    ? (film.title || "Untitled film") + " · Cutroom"
    : "Projects · Cutroom";
}
function listFilms() {
  const query = $("search").value.trim().toLowerCase(),
    host = $("savedFilms");
  host.replaceChildren();
  for (const e of entries) {
    if (!(e.film.title || "Untitled film").toLowerCase().includes(query))
      continue;
    const box = make("div");
    box.className = "project";
    box.append(projectCard(e, () => openEntry(e)));
    const copy = button("Duplicate", () => {
      const p = structuredClone(e.film);
      p.title = (p.title || "Untitled film") + " · copy";
      createFilm(p, {
        sceneId: e.sceneId,
        shotId: e.shotId,
        files: { ...e.files },
        legacy: e.legacy,
      });
    });
    copy.className = "duplicate";
    box.append(copy);
    host.append(box);
  }
  if (!host.children.length)
    host.append(
      make(
        "p",
        query
          ? "No saved projects match."
          : "Create a project or start with an example below.",
      ),
    );
}
$("search").oninput = listFilms;
function createFilm(p, options = {}) {
  const entry = {
    id: id(),
    revision: 0,
    modified: Date.now(),
    files: {},
    film: p,
    ...options,
  };
  openEntry(entry);
  persist();
}
function openEntry(e, remember = true) {
  current = e;
  film = e.film;
  film.scenes.forEach(prepare);
  sc = film.scenes.find((s) => s.id === e.sceneId) ?? film.scenes[0];
  panel = sc.shots.find((b) => b.id === e.shotId) ?? sc.shots[0];
  active = sc.lines.find((l) => l.id === panel.cue) ?? sc.lines[0];
  notice("");
  if (remember) history.pushState({ project: e.id }, "", location.pathname);
  workspace(true);
  layoutChoice = null;
  main.classList.remove("overview");
  $("storyGrid").textContent = "Overview";
  pane("write");
  render();
  $("script").scrollTop = 0;
  requestAnimationFrame(revealShot);
}
async function library(start = false) {
  await saving;
  if (saveError) {
    if (
      !confirm(
        "These changes have not been saved. Return to Projects and discard them?",
      )
    )
      return;
    saveError = false;
  }
  if ($("composer").classList.contains("expanded")) $("expand").click();
  if ($("player").open) $("player").close();
  for (const menu of document.querySelectorAll("details.menu"))
    menu.open = false;
  if (current) writing.focusView(false);
  releaseSource();
  current = null;
  film = null;
  workspace(false);
  notice("");
  $("search").value = "";
  let bad = [];
  try {
    ({ entries, bad } = await readLibrary());
  } catch {
    entries = [];
    notice("Browser storage unavailable · export your work before leaving.");
  }
  $("recover").replaceChildren(
    ...bad.map(({ key, raw }) =>
      button("Download unreadable save · " + key, () =>
        download(key + ".json", raw, "application/json"),
      ),
    ),
  );
  listFilms();
  $("examples").replaceChildren(
    ...examples.map(({ make, note, scene, shot }, i) => {
      const sample = make(),
        sceneId = sample.scenes[scene].id,
        shotId = sample.scenes[scene].shots[shot].id;
      const card = projectCard(
        { film: sample, sceneId, shotId },
        () => {
          const p = make();
          createFilm(p, {
            sceneId: p.scenes[scene].id,
            shotId: p.scenes[scene].shots[shot].id,
          });
        },
        note,
      );
      if (!i) card.id = "sfExample";
      return card;
    }),
  );
  const launch = new URLSearchParams(location.search);
  const legacy = launch.has("signal")
    ? oldKeys[2]
    : launch.has("blocking")
      ? oldKeys[1]
      : location.hash === "#sf"
        ? oldKeys[0]
        : null;
  if (start && (legacy || history.state?.project)) {
    const target = legacy ?? history.state.project;
    let match = entries.find((e) => e.id === target);
    if (!match && legacy && !bad.some((e) => e.key === target)) {
      const p = (legacy === oldKeys[1] ? inThePicture : sanFranciscoFilm)();
      match = {
        id: target,
        film: p,
        files: {},
        revision: 0,
        modified: Date.now(),
      };
    }
    if (match) {
      if (legacy && legacy !== oldKeys[0] && !match.sceneId)
        Object.assign(match, startPoint(match.film));
      history.replaceState({ project: target }, "", location.pathname);
      openEntry(match, false);
      if (!match.revision) persist();
      return;
    }
  }
  history.replaceState(null, "", location.pathname);
}
$("projects").onclick = () => library();
window.onpopstate = () => library(true);
document.addEventListener("click", (e) => {
  for (const menu of document.querySelectorAll("details.menu[open]"))
    if (!menu.contains(e.target) || e.target.closest("button"))
      menu.open = false;
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape")
    for (const menu of document.querySelectorAll("details.menu"))
      menu.open = false;
});
function pane(name) {
  main.dataset.pane = name;
  requestAnimationFrame(revealShot);
  for (const btn of document.querySelectorAll("[data-pane]"))
    btn.setAttribute("aria-pressed", btn.dataset.pane === name);
}
for (const btn of document.querySelectorAll("[data-pane]"))
  btn.onclick = () => pane(btn.dataset.pane);
function revealShot() {
  if (!current || main.hidden || $("composer").classList.contains("expanded"))
    return;
  const selected = $("boards").querySelector(".active");
  selected?.scrollIntoView({ block: "nearest", inline: "nearest" });
  const line = $("script").querySelector(".linked");
  if (line && !$("script").contains(document.activeElement)) {
    const rect = line.getBoundingClientRect(),
      box = $("script").getBoundingClientRect();
    if (rect.top < box.top + 12 || rect.bottom > box.bottom - 8)
      $("script").scrollTop += rect.top - box.top - box.height * 0.33;
  }
}
$("boards").addEventListener(
  "wheel",
  (e) => {
    const host = $("boards");
    if (
      host.scrollWidth > host.clientWidth &&
      Math.abs(e.deltaY) > Math.abs(e.deltaX)
    ) {
      e.preventDefault();
      host.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 15 : 1);
    }
  },
  { passive: false },
);
$("storyGrid").onclick = () => {
  layoutChoice = !main.classList.contains("overview");
  fitBoards();
  revealShot();
};

function button(label, action) {
  const b = make("button", label);
  b.onclick = action;
  return b;
}
function options(el, entries, value) {
  el.replaceChildren(...entries.map(([v, t]) => new Option(t, v)));
  el.value = value;
}
function heading(s) {
  return s.lines.find((l) => l.type === "Heading")?.text || "Untitled scene";
}
function nav() {
  const index = film.scenes.indexOf(sc);
  options(
    $("scenes"),
    film.scenes.map((s, i) => [
      s.id,
      i + 1 + " / " + film.scenes.length + "   " + heading(s),
    ]),
    sc.id,
  );
  $("scenes").title = heading(sc);
  $("earlier").disabled = $("previousScene").disabled = !index;
  $("later").disabled = $("nextScene").disabled =
    index === film.scenes.length - 1;
}
function selectScene(s) {
  sc = s;
  panel = s.shots[0];
  active = s.lines[0];
  $("script").scrollTop = 0;
  render();
}
$("scenes").onchange = (e) =>
  selectScene(film.scenes.find((s) => s.id === e.target.value));
$("previousScene").onclick = () =>
  selectScene(film.scenes[film.scenes.indexOf(sc) - 1]);
$("nextScene").onclick = () =>
  selectScene(film.scenes[film.scenes.indexOf(sc) + 1]);
function dictionaries() {
  for (const [key, typ] of [
    ["places", "Heading"],
    ["names", "Character"],
  ]) {
    const words = new Set(
      film.scenes.flatMap((s) =>
        s.lines
          .filter((l) => l.type === typ && l.text.trim())
          .map((l) => l.text),
      ),
    );
    $("" + key).replaceChildren(...Array.from(words, (w) => new Option(w)));
  }
}
function cues() {
  $("currentCue").textContent =
    sc.lines.find((l) => l.id === panel.cue)?.text || panel.caption;
  writing.highlight();
  options(
    $("cue"),
    sc.lines.map((l) => [l.id, l.text.slice(0, 55) || l.type]),
    panel.cue,
  );
}
function selectLine(scene, line, follow) {
  const switched = scene !== sc;
  sc = scene;
  active = line;
  $("element").value = line.type;
  const next = sc.lines[sc.lines.indexOf(line) + 1];
  const cue =
    line.type === "Character" && next?.type === "Dialogue" ? next : line;
  const linked = sc.shots.find((b) => b.cue === cue.id);
  if (switched || (follow && linked && panel.cue !== cue.id)) {
    panel = linked ?? sc.shots[0];
    if (switched) {
      nav();
      boards();
    } else highlight();
    inspector(false, true);
  }
}
function script(focus = false) {
  options(
    $("element"),
    types.map((t) => [t, t]),
    active.type,
  );
  writing.render(focus);
}
function move(from, to) {
  if (to < 0 || to >= sc.shots.length) return;
  sc.shots.splice(to, 0, sc.shots.splice(from, 1)[0]);
  boards();
  inspector();
  persist();
}
$("countdown").onchange = (e) => {
  sc.countdown = e.target.checked;
  persist();
};
function highlight() {
  for (const [i, card] of [...$("boards").children].entries())
    card.classList.toggle("active", sc.shots[i] === panel);
}
function boards() {
  fitBoards();
  $("totals").textContent =
    sc.shots.length +
    (sc.shots.length === 1 ? " shot" : " shots") +
    " · " +
    duration(sc.shots);
  $("countdown").checked = !!sc.countdown;
  $("boards").replaceChildren(
    ...sc.shots.map((b, i) => {
      const card = make("div");
      card.draggable = true;
      card.className = "card" + (b === panel ? " active" : "");
      card.tabIndex = 0;
      card.title = b.caption;
      const cv = make("canvas");
      cv.width = 320;
      cv.height = 180;

      const excerpt = exampleExcerpt(
        film.assets.find((a) => a.id === b.asset),
        b,
      );
      const frame =
        excerpt && !b.paper && !b.strokes.length
          ? Object.assign(make("img"), { src: excerpt.still, alt: b.caption })
          : cv;
      if (frame === cv) draw(cv, staging(sc, b));
      card.append(
        frame,
        make("strong", i + 1 + ". " + (b.caption || "Untitled shot")),
        make("small", Number(b.duration.toFixed(2)) + " s"),
      );
      const controls = make("div");
      controls.append(
        button("←", (e) => {
          e.stopPropagation();
          move(i, i - 1);
        }),
        button("→", (e) => {
          e.stopPropagation();
          move(i, i + 1);
        }),
      );
      card.append(controls);
      card.onclick = () => {
        panel = b;
        highlight();
        inspector();
      };
      card.onkeydown = (e) => {
        if (e.target !== card) return;
        if (e.key === "Enter") card.click();
        if (["ArrowRight", "ArrowLeft"].includes(e.key)) {
          e.preventDefault();
          const next =
            $("boards").children[i + (e.key === "ArrowRight" ? 1 : -1)];
          if (next) {
            next.focus();
            next.click();
          }
        }
      };
      card.ondragstart = (e) => e.dataTransfer.setData("text/plain", b.id);
      card.ondragover = (e) => e.preventDefault();
      card.ondrop = (e) => {
        e.preventDefault();
        const n = sc.shots.findIndex(
          (v) => v.id === e.dataTransfer.getData("text/plain"),
        );
        if (n >= 0) move(n, i);
      };
      return card;
    }),
  );
}
function stepShot(delta) {
  const next = sc.shots[sc.shots.indexOf(panel) + delta];
  if (!next) return;
  panel = next;
  highlight();
  inspector();
}
$("prevBoard").onclick = () => stepShot(-1);
$("nextBoard").onclick = () => stepShot(1);
$("angle").onclick = () => {
  const next = shot(panel.cue, panel.caption + " · alternate angle");
  next.camera = optics(panel.camera);
  if (panel.changes) next.changes = structuredClone(panel.changes);
  if (panel.isolated) {
    next.isolated = structuredClone(panel.isolated);
    for (const obj of [...next.isolated.cast, ...next.isolated.props])
      obj.id = id();
  }
  next.duration = panel.duration;
  sc.shots.splice(sc.shots.indexOf(panel) + 1, 0, next);
  panel = next;
  boards();
  inspector();
  persist();
};
function inspector(focusProp = false, writingNow = false) {
  $("prevBoard").disabled = panel === sc.shots[0];
  $("nextBoard").disabled = panel === sc.shots.at(-1);
  $("shotNumber").textContent =
    "Shot " + (sc.shots.indexOf(panel) + 1) + " / " + sc.shots.length;
  if (!writingNow && !$("script").contains(document.activeElement)) {
    active = sc.lines.find((l) => l.id === panel.cue) ?? sc.lines[0];
    $("element").value = active.type;
  }
  const moved = current.sceneId !== sc.id || current.shotId !== panel.id;
  current.sceneId = sc.id;
  current.shotId = panel.id;
  if (moved) persist();
  cues();

  $("caption").value = panel.caption;
  $("start").value = panel.start;
  $("duration").value = panel.duration;
  options(
    $("asset"),
    [["", "Storyboard placeholder"], ...film.assets.map((a) => [a.id, a.name])],
    panel.asset,
  );
  const a = film.assets.find((v) => v.id === panel.asset);
  $("path").disabled = !a;
  $("path").value = a?.path || "";
  $("rights").replaceChildren(document.createTextNode(a?.rights || ""));
  if (a?.url && /^https?:\/\//i.test(a.url)) {
    const anchor = make("a", " View source");
    anchor.href = a.url;
    anchor.target = "_blank";
    anchor.rel = "noopener";
    $("rights").append(anchor);
  }
  for (const [i, url] of (Array.isArray(a?.evidenceURLs)
    ? a.evidenceURLs
    : []
  ).entries()) {
    if (typeof url === "string" && /^https?:\/\//i.test(url)) {
      const link = make("a", " Evidence " + (i + 1));
      link.href = url;
      link.rel = "noopener";
      link.target = "_blank";
      $("rights").append(link);
    }
  }
  $("audio").disabled = !a;
  $("audio").checked = !!a && a.audio !== false;
  compose(panel, sc, focusProp);
  displaySource(a);
  if (writingNow)
    $("boards")
      .querySelector(".active")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  else requestAnimationFrame(revealShot);
}
$("audio").onchange = (e) => {
  const a = film.assets.find((x) => x.id === panel.asset);
  if (a) {
    a.audio = e.target.checked;
    persist();
  }
};
$("model").onclick = () =>
  choose(".obj", async (file) => {
    if (file.size > 2_000_000) throw Error("Choose an OBJ under 2 MB");
    const mesh = readMesh(await file.text(), file.name);
    (panel.isolated ?? sc.set).props.push({ ...mesh, id: id() });
    inspector(true);
    boards();
    persist();
  });
function shiftScene(delta) {
  const i = film.scenes.indexOf(sc),
    j = i + delta;
  if (j < 0 || j >= film.scenes.length) return;
  film.scenes.splice(j, 0, film.scenes.splice(i, 1)[0]);
  nav();
  script();
  cues();
  revealShot();
  persist();
}
$("earlier").onclick = () => shiftScene(-1);
$("later").onclick = () => shiftScene(1);
$("removeScene").onclick = () => {
  if (film.scenes.length === 1)
    return notice("Keep at least one scene in this project");
  if (!confirm("Remove this scene, its script and its boards?")) return;
  const i = film.scenes.indexOf(sc);
  film.scenes.splice(i, 1);
  sc = film.scenes[Math.min(i, film.scenes.length - 1)];
  active = sc.lines[0];
  panel = sc.shots[0];
  render();
  persist();
};
$("removeShot").onclick = () => {
  if (sc.shots.length === 1)
    return notice("Keep at least one shot in this scene");
  if (!confirm("Remove this shot from the board and rough cut?")) return;
  const i = sc.shots.indexOf(panel);
  sc.shots.splice(i, 1);
  panel = sc.shots[Math.min(i, sc.shots.length - 1)];
  boards();
  inspector();
  persist();
};
function render() {
  $("title").value = film.title;
  nav();
  script();
  boards();
  inspector();
}
$("title").oninput = (e) => {
  film.title = e.target.value;
  document.title = (film.title || "Untitled film") + " · Cutroom";
  persist();
};
$("element").onchange = (e) => {
  active.type = e.target.value;
  script(true);
  nav();
  cues();
  persist();
};
$("addScene").onclick = () => {
  sc = scene();
  prepare(sc);
  film.scenes.push(sc);
  panel = sc.shots[0];
  active = sc.lines[0];
  render();
  script(true);
  persist();
};
$("addShot").onclick = () => {
  panel = shot(active.id);
  panel.camera = optics(panel.camera);
  sc.shots.push(panel);
  boards();
  inspector();
  persist();
};
$("caption").oninput = (e) => {
  panel.caption = e.target.value;
  boards();
  persist();
};
$("cue").onchange = (e) => {
  panel.cue = e.target.value;
  cues();
  persist();
};
for (const [key, min] of [
  ["start", 0],
  ["duration", 1 / 24],
])
  $(key).onchange = (e) => {
    const n = e.target.valueAsNumber;
    if (Number.isFinite(n) && n >= min) panel[key] = n;
    inspector();
    boards();
    persist();
  };
$("asset").onchange = (e) => {
  panel.asset = e.target.value;
  panel.start = 0;
  inspector();
  boards();
  persist();
};
$("path").onchange = (e) => {
  film.assets.find((a) => a.id === panel.asset).path = e.target.value.trim();
  persist();
};
function download(name, data, type) {
  const a = make("a");
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function choose(accept, fn) {
  const input = $("file");
  input.value = "";
  input.accept = accept;
  input.onchange = async () => {
    try {
      if (input.files.length) await fn(input.files[0]);
    } catch (e) {
      notice(e.message);
    }
  };
  input.click();
}
$("save").onclick = () =>
  download(
    (film.title || "Film") + ".cutroom.json",
    JSON.stringify(film, null, 2),
    "application/json",
  );
$("coverage").onclick = () => {
  const covered = new Set(sc.shots.map((b) => b.cue));
  const missing = sc.lines.filter(
    (l) =>
      ["Action", "Dialogue"].includes(l.type) &&
      l.text.trim() &&
      !covered.has(l.id),
  );
  if (!missing.length)
    return notice("Every action and dialogue cue has a board");
  const added = missing.map((l) => {
    const b = shot(l.id, l.text.trim());
    b.camera = optics(b.camera);
    return b;
  });
  sc.shots.push(...added);
  panel = added[0];
  boards();
  inspector();
  persist();
};
$("matchCamera").onclick = () => {
  const seq = film.scenes.flatMap((s) => s.shots),
    i = seq.indexOf(panel);
  if (i === 0) return notice("Select a shot after the opening shot");
  panel.camera = optics(seq[i - 1].camera);
  boards();
  inspector();
  persist();
};
$("new").onclick = () => {
  createFilm(project());
  $("title").select();
};
$("load").onclick = () =>
  choose(".json", async (f) =>
    createFilm(validate(JSON.parse(await f.text()))),
  );
$("fountain").onclick = () =>
  download(
    film.title + ".fountain",
    film.scenes
      .map((s) =>
        s.lines
          .map(
            (l) =>
              (({ Heading: ".", Character: "@", Action: "!", Transition: ">" })[
                l.type
              ] || "") +
              (l.type === "Parenthetical" && !l.text.trim().startsWith("(")
                ? "(" + l.text + ")"
                : l.text) +
              (["Dialogue", "Action", "Heading", "Transition"].includes(l.type)
                ? "\n"
                : ""),
          )
          .join("\n"),
      )
      .join("\n"),
    "text/plain",
  );
$("handoff").onclick = () => {
  try {
    download(film.title + ".fcpxml", timeline(film), "application/xml");
    notice("24 fps timeline exported · unlinked shots are gaps");
  } catch (e) {
    notice(e.message);
  }
};
const db = new Promise((resolve, reject) => {
  const req = indexedDB.open("cutroom-media", 1);
  req.onupgradeneeded = () => req.result.createObjectStore("files");
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
async function media(key, file) {
  const d = await db;
  return new Promise((resolve, reject) => {
    const tx = d.transaction("files", file ? "readwrite" : "readonly"),
      store = tx.objectStore("files");
    const req = file ? store.put(file, key) : store.get(key);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}
$("attach").onclick = () =>
  choose("video/*", async (f) => {
    let a = film.assets.find((a) => a.id === panel.asset);
    if (a && !confirm("Attach this local preview file to " + a.name + "?"))
      return;
    if (!a)
      a = {
        id: id(),
        name: f.name,
        path: "",
        url: "",
        rights: "Local file · rights unreviewed",
      };
    const owner = current,
      board = panel,
      key = id();
    await media(key, f);
    if (current !== owner || panel !== board) return;
    current.files = { ...current.files, [a.id]: key };
    if (!film.assets.includes(a)) film.assets.push(a);
    panel.asset = a.id;
    inspector();
    boards();
    persist();
  });
$("source").onclick = () => {
  const url = prompt("Source watch page or authorized direct video URL");
  if (!url) return;
  try {
    const u = new URL(url);
    if (!["https:", "http:"].includes(u.protocol)) throw Error();
  } catch {
    notice("Enter an HTTP or HTTPS URL");
    return;
  }
  const a = {
    id: id(),
    name: prompt("Footage title") || url,
    url,
    path: "",
    rights: "Linked reference · rights unreviewed",
  };
  film.assets.push(a);
  panel.asset = a.id;
  inspector();
  persist();
};
$("research").onclick = () =>
  choose(".json", async (f) => {
    const input = JSON.parse(await f.text()),
      data = input.result || input;
    if (!Array.isArray(data.sources) || !Array.isArray(data.selects))
      throw Error("Choose a research project JSON export");
    const additions = data.sources.map((s) => ({
      id: id(),
      name: String(s.title || s.id),
      url: String(s.url || ""),
      path: String(s.media?.path || ""),
      rights: [s.rights_status || "unknown", s.rights_notes]
        .filter(Boolean)
        .join(" · "),
      evidenceURLs: s.evidence_urls || [],
      acquisition: s.download_review || null,
      audio: s.media?.audio,
      sourceId: s.id,
      sourceHash: s.media?.sha256 || null,
    }));
    const shots = data.selects.map((x) => {
      const a = additions.find((a) => a.sourceId === x.source_id);
      if (
        !a ||
        (x.source_sha256 && x.source_sha256 !== a.sourceHash) ||
        !Number.isFinite(x.start) ||
        x.start < 0 ||
        !Number.isFinite(x.end) ||
        x.end - x.start < 1 / 24
      )
        throw Error("Invalid source select");
      return {
        ...shot(active.id, x.text || a.name),
        asset: a.id,
        selectId: x.id,
        originalContext: x.original_context,
        speaker: x.speaker,
        review: x.review,
        start: x.start,
        duration: x.end - x.start,
      };
    });
    film.assets.push(...additions);
    sc.shots.push(...shots);
    if (shots.length) panel = shots[0];
    boards();
    inspector();
    persist();
    notice(
      "Imported " +
        additions.length +
        " sources and " +
        shots.length +
        " selects",
    );
  });
let sequence = [],
  index = 0,
  elapsed = 0,
  last = 0,
  paused = false,
  frame = 0,
  generation = 0,
  objectURL,
  clip;
function release() {
  cancelAnimationFrame(frame);
  clip?.pause();
  clip = null;
  if (objectURL) URL.revokeObjectURL(objectURL);
  objectURL = null;
}
async function show(i) {
  release();
  const g = ++generation;
  if (i >= sequence.length) {
    $("player").close();
    return;
  }
  index = i;
  elapsed = 0;
  const { b, s } = sequence[i],
    a = film.assets.find((x) => x.id === b.asset);
  const fallback = make("canvas");
  fallback.width = 768;
  fallback.height = 432;
  draw(fallback, staging(s, b));
  const line = s.lines.find((l) => l.id === b.cue);
  const speaker = s.lines[s.lines.indexOf(line) - 1];
  $("subtitle").textContent =
    line?.type === "Dialogue"
      ? (speaker?.type === "Character" ? speaker.text + "  ·  " : "") +
        line.text
      : "";
  const remaining = s.countdown
    ? sequence
        .slice(i)
        .filter((entry) => entry.s === s)
        .reduce((n, entry) => n + entry.b.duration, 0)
    : 0;
  function clock() {
    const seconds = Math.max(0, Math.ceil(remaining - elapsed));
    $("clock").textContent = s.countdown
      ? String(Math.floor(seconds / 60)).padStart(2, "0") +
        ":" +
        String(seconds % 60).padStart(2, "0")
      : "";
  }
  clock();
  $("screen").replaceChildren(fallback);
  const info = () =>
    heading(s) +
    " · " +
    (i + 1) +
    " / " +
    sequence.length +
    " · " +
    Number(b.duration.toFixed(2)) +
    " s\n" +
    b.caption +
    " — " +
    (s.lines.find((l) => l.id === b.cue)?.text || "");
  $("playInfo").textContent = info();
  let blob;
  if (a && !b.paper && mediaKey(current, a))
    try {
      blob = await media(mediaKey(current, a));
    } catch {}
  if (g !== generation) return;
  const excerpt = !b.paper && exampleExcerpt(a, b);
  if (blob || excerpt) {
    const inPoint = blob ? b.start : b.start - excerpt.offset;
    const v = make("video");
    clip = v;
    v.playsInline = true;
    v.preload = "auto";
    v.onloadedmetadata = () => {
      if (g !== generation) return;
      v.currentTime = inPoint;
      if (!paused)
        v.play().catch(() => {
          if (g === generation)
            $("playInfo").textContent = info() + " · Playback unavailable";
        });
    };
    v.onerror = () => {
      if (g === generation) {
        clip = null;
        $("screen").replaceChildren(fallback);
        $("playInfo").textContent =
          info() + " · Media unavailable, showing board";
      }
    };
    v.src = blob ? (objectURL = URL.createObjectURL(blob)) : excerpt.video;
    $("screen").replaceChildren(v);
  } else if (a && !b.paper)
    $("playInfo").textContent +=
      " · Board preview; attach the local video for playback";
  last = performance.now();
  function tick(ts) {
    if (g !== generation) return;
    if (!paused) {
      if (!clip || clip.ended || clip.error) elapsed += (ts - last) / 1000;
      else if (!clip.paused)
        elapsed = Math.max(
          0,
          clip.currentTime - (blob ? b.start : b.start - excerpt.offset),
        );
      else if (clip.readyState >= 2) elapsed += (ts - last) / 1000;
    }
    clock();
    last = ts;
    if (elapsed >= b.duration) {
      show(i + 1);
      return;
    }
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
}
$("preview").onclick = $("fromShot").onclick = (e) => {
  $("localClip").pause();
  sequence = film.scenes.flatMap((s) => s.shots.map((b) => ({ s, b })));
  paused = false;
  $("pause").textContent = "Pause";
  $("player").showModal();
  show(
    e.currentTarget.id === "fromShot"
      ? sequence.findIndex(({ b }) => b === panel)
      : 0,
  );
};
$("pause").onclick = () => {
  paused = !paused;
  $("pause").textContent = paused ? "Play" : "Pause";
  if (clip) {
    if (paused) clip.pause();
    else clip.play().catch(() => notice("Playback unavailable"));
  }
};
$("prev").onclick = () => show(Math.max(0, index - 1));
$("next").onclick = () => show(index + 1);
$("close").onclick = () => $("player").close();
$("player").onclose = () => {
  generation++;
  release();
};
let sourceURL,
  sourceRequest = 0;
function mediaKey(entry, a) {
  return Object.hasOwn(entry.files, a.id)
    ? entry.files[a.id]
    : entry.legacy
      ? a.id
      : null;
}
function releaseSource() {
  sourceRequest++;
  const v = $("localClip");
  if (v.hasAttribute("src")) {
    v.pause();
    v.removeAttribute("src");
    v.load();
  }
  if (sourceURL) URL.revokeObjectURL(sourceURL);
  sourceURL = null;
  v.hidden = true;
  $("sourceStill").hidden = true;
}
function viewFootage(on) {
  const enabled = on && !$("footage").hidden;
  $("composer").classList.toggle("watching", enabled);
  $("footage").setAttribute("aria-pressed", enabled);
  if (enabled) $("stage").setAttribute("aria-pressed", "false");
  else $("localClip").pause();
}
async function displaySource(a) {
  releaseSource();
  const token = sourceRequest;
  const sample = exampleExcerpt(a, panel),
    key = a && mediaKey(current, a);
  $("footage").hidden = !sample && !key;
  if (sample) {
    $("sourceStill").src = sample.still;
    $("sourceStill").hidden = false;
  }
  viewFootage(!panel.paper && !panel.strokes.length);
  if (!key) return;
  const blob = await media(key).catch(() => null);
  if (token !== sourceRequest) return;
  if (!blob) {
    $("footage").hidden = !sample;
    if (!sample) {
      viewFootage(false);
      $("stage").setAttribute("aria-pressed", !panel.paper);
    }
    return;
  }
  const v = $("localClip");
  v.src = sourceURL = URL.createObjectURL(blob);
  v.onloadedmetadata = () => {
    if (token === sourceRequest) v.currentTime = panel.start;
  };
  v.hidden = false;
  $("sourceStill").hidden = true;
}
$("footage").onclick = () => {
  if (panel.paper) $("stage").click();
  viewFootage(true);
};
for (const id of ["stage", "paper", "reference"])
  $(id).addEventListener("click", () => viewFootage(false));

setupReferences({
  selected: () => (current ? panel : null),
  notice,
  refresh() {
    inspector();
    boards();
    persist();
    pane("view");
  },
});
library(true);
