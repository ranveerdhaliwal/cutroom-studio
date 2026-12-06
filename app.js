import { sanFranciscoFilm, exampleExcerpt } from "./sf-example.js";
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
const storage = "cutroom.v1";
let recovery = null;
let film = project(),
  locked = false;
try {
  const json = localStorage.getItem(storage);
  if (!json && location.hash === "#sf") film = sanFranciscoFilm();
  if (json) {
    recovery = json;
    film = validate(JSON.parse(json));
    recovery = null;
  }
} catch {
  locked = true;
  $("status").textContent =
    "Saved project unavailable. Export a backup before continuing.";
}
let sc = film.scenes[0],
  panel = sc.shots[0],
  active = sc.lines[0],
  drawing = false,
  stroke = null;
const notice = (t) => ($("status").textContent = t);
function persist() {
  if (locked) return;
  try {
    localStorage.setItem(storage, JSON.stringify(film));
    notice("Saved on this device");
  } catch {
    notice("Storage full · export project to save");
  }
}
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
  $("scenes").replaceChildren(
    ...film.scenes.map((s, i) => {
      const b = button(i + 1 + "  " + heading(s), () => {
        sc = s;
        panel = s.shots[0];
        active = s.lines[0];
        render();
      });
      b.classList.toggle("active", sc === s);
      return b;
    }),
  );
}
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
  for (const el of $("script").querySelectorAll("[data-line]"))
    el.classList.toggle("linked", el.dataset.line === panel.cue);
  options(
    $("cue"),
    sc.lines.map((l) => [l.id, l.text.slice(0, 55) || l.type]),
    panel.cue,
  );
}
function script(focus = false) {
  dictionaries();
  options(
    $("element"),
    types.map((t) => [t, t]),
    active.type,
  );
  $("script").replaceChildren(
    ...sc.lines.map((l, i) => {
      const single = ["Heading", "Character"].includes(l.type),
        field = make(single ? "input" : "textarea");
      field.className = l.type;
      field.value = l.text;
      field.placeholder = l.type;
      field.dataset.line = l.id;
      field.setAttribute("aria-label", l.type);
      if (single)
        field.setAttribute("list", l.type === "Heading" ? "places" : "names");
      function resize() {
        if (!single) {
          field.style.height = "auto";
          field.style.height = field.scrollHeight + 2 + "px";
        }
      }
      requestAnimationFrame(resize);
      field.onfocus = () => {
        active = l;
        $("element").value = l.type;
      };
      field.oninput = () => {
        l.text = field.value;
        resize();
        nav();
        cues();
        persist();
      };
      field.onblur = dictionaries;
      field.onkeydown = (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          $("element").focus();
          return;
        }
        if (e.key === "Tab") {
          e.preventDefault();
          l.type =
            types[
              (types.indexOf(l.type) + (e.shiftKey ? 5 : 1)) % types.length
            ];
        } else if (e.key === "Enter" && !e.isComposing) {
          e.preventDefault();
          const tail = l.text.slice(field.selectionEnd);
          l.text = l.text.slice(0, field.selectionStart);
          const type =
            {
              Character: "Dialogue",
              Parenthetical: "Dialogue",
              Dialogue: "Character",
              Transition: "Heading",
            }[l.type] || "Action";
          active = { id: id(), type, text: tail };
          sc.lines.splice(i + 1, 0, active);
        } else if (e.key === "Backspace" && !l.text && i) {
          e.preventDefault();
          active = sc.lines[i - 1];
          sc.lines.splice(i, 1);
          for (const b of sc.shots) if (b.cue === l.id) b.cue = active.id;
        } else return;
        nav();
        script(true);
        cues();
        persist();
      };
      return field;
    }),
  );
  if (focus)
    $("script")
      .querySelector('[data-line="' + CSS.escape(active.id) + '"]')
      .focus();
}
function move(from, to) {
  if (to < 0 || to >= sc.shots.length) return;
  sc.shots.splice(to, 0, sc.shots.splice(from, 1)[0]);
  boards();
  inspector();
  persist();
}
function boards() {
  $("boards").replaceChildren(
    ...sc.shots.map((b, i) => {
      const card = make("div");
      card.draggable = true;
      card.className = "card" + (b === panel ? " active" : "");
      card.tabIndex = 0;
      const cv = make("canvas");
      cv.width = 320;
      cv.height = 180;
      draw(cv, b);
      const excerpt = exampleExcerpt(
        film.assets.find((a) => a.id === b.asset),
        b,
      );
      const frame = excerpt
        ? Object.assign(make("img"), { src: excerpt.still, alt: b.caption })
        : cv;
      card.append(
        frame,
        make("strong", i + 1 + ". " + (b.caption || "Untitled shot")),
        make("small", b.duration + " s"),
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
        boards();
        inspector();
      };
      card.onkeydown = (e) => {
        if (e.target === card && e.key === "Enter") card.click();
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
function inspector() {
  $("shotNumber").textContent = "Shot " + (sc.shots.indexOf(panel) + 1);
  cues();
  draw($("board"), panel);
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
  $("camera").replaceChildren();
  const camera = panel.camera;
  camera.depths ??= camera.actors.map((_, i) => (i % 2) * 1.5);
  const controls = [
    [camera, "lens", "Lens · mm", 18, 120, 1],
    [camera, "distance", "Camera distance · m", 2, 18, 0.1],
    [camera, "height", "Camera height · m", 0.2, 3, 0.1],
    [camera, "yaw", "Camera orbit · °", -80, 80, 1],
  ];
  for (const [i] of camera.actors.entries()) {
    controls.push(
      [camera.actors, i, "Actor " + (i + 1) + " across · m", -4, 4, 0.1],
      [camera.depths, i, "Actor " + (i + 1) + " depth · m", -4, 8, 0.1],
    );
  }
  if (panel.mesh)
    controls.push(
      [panel.mesh, "x", "Prop across · m", -6, 6, 0.1],
      [panel.mesh, "z", "Prop depth · m", -6, 6, 0.1],
      [panel.mesh, "size", "Prop size · m", 0.1, 8, 0.1],
    );
  for (const [target, key, label, min, max, step] of controls) {
    const wrap = make("label"),
      range = make("input"),
      caption = make("span");
    Object.assign(range, { type: "range", min, max, step, value: target[key] });
    caption.textContent = label + "  " + range.value;
    range.oninput = () => {
      target[key] = Number(range.value);
      caption.textContent = label + "  " + range.value;
      draw($("board"), panel);
      boards();
      persist();
    };
    wrap.append(caption, range);
    $("camera").append(wrap);
  }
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
    panel.mesh = readMesh(await file.text(), file.name);
    inspector();
    boards();
    persist();
  });
function shiftScene(delta) {
  const i = film.scenes.indexOf(sc),
    j = i + delta;
  if (j < 0 || j >= film.scenes.length) return;
  film.scenes.splice(j, 0, film.scenes.splice(i, 1)[0]);
  nav();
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
  film.scenes.push(sc);
  panel = sc.shots[0];
  active = sc.lines[0];
  render();
  script(true);
  persist();
};
$("addShot").onclick = () => {
  panel = shot(active.id);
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
  persist();
};
$("path").onchange = (e) => {
  film.assets.find((a) => a.id === panel.asset).path = e.target.value.trim();
  persist();
};
$("prop").onclick = () => {
  panel.camera.depths.push((panel.camera.actors.length % 2) * 1.5);
  panel.camera.actors.push((panel.camera.actors.length % 3) + 1);
  inspector();
  boards();
  persist();
};
$("ink").onclick = () => {
  drawing = !drawing;
  $("ink").setAttribute("aria-pressed", drawing);
};
$("undo").onclick = () => {
  panel.strokes.pop();
  draw($("board"), panel);
  boards();
  persist();
};
const cv = $("board");
function point(e) {
  const r = cv.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
}
cv.onpointerdown = (e) => {
  if (!drawing || stroke) return;
  cv.setPointerCapture(e.pointerId);
  stroke = [point(e)];
  panel.strokes.push(stroke);
};
cv.onpointermove = (e) => {
  if (stroke) {
    stroke.push(point(e));
    draw(cv, panel);
  }
};
cv.onpointerup = cv.onpointercancel = () => {
  if (stroke) {
    stroke = null;
    boards();
    persist();
  }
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
    locked && recovery ? recovery : JSON.stringify(film, null, 2),
    "application/json",
  );
function openProject(p) {
  film = p;
  sc = p.scenes[0];
  active = sc.lines[0];
  panel = sc.shots[0];
  locked = false;
  recovery = null;
  render();
  persist();
}
$("sfExample").onclick = () => {
  if (
    !confirm(
      "Open Paper Bridge? Export the current project first if you want to keep it.",
    )
  )
    return;
  openProject(sanFranciscoFilm());
};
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
  const added = missing.map((l) => shot(l.id, l.text.trim()));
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
  panel.camera = structuredClone(seq[i - 1].camera);
  boards();
  inspector();
  persist();
};
$("new").onclick = () => {
  if (confirm("Start a new film? Export the current project to keep it."))
    openProject(project());
};
$("load").onclick = () =>
  choose(".json", async (f) => {
    const p = validate(JSON.parse(await f.text()));
    if (!confirm("Replace the current local project with " + p.title + "?"))
      return;
    openProject(p);
  });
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
    await media(a.id, f);
    if (!film.assets.includes(a)) film.assets.push(a);
    panel.asset = a.id;
    inspector();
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
  draw(fallback, b);
  $("screen").replaceChildren(fallback);
  const info = () =>
    heading(s) +
    " · " +
    (i + 1) +
    " / " +
    sequence.length +
    " · " +
    b.duration +
    " s\n" +
    b.caption +
    " — " +
    (s.lines.find((l) => l.id === b.cue)?.text || "");
  $("playInfo").textContent = info();
  let blob;
  if (a)
    try {
      blob = await media(a.id);
    } catch {}
  if (g !== generation) return;
  const excerpt = exampleExcerpt(a, b);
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
  } else if (a)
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
    last = ts;
    if (elapsed >= b.duration) {
      show(i + 1);
      return;
    }
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
}
$("preview").onclick = () => {
  sequence = film.scenes.flatMap((s) => s.shots.map((b) => ({ s, b })));
  paused = false;
  $("pause").textContent = "Pause";
  $("player").showModal();
  show(0);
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
render();
