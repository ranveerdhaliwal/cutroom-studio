import {
  furniture,
  prop,
  person,
  optics,
  resolveSet,
  staging,
  update,
  resetItem,
  removeItem,
  joints,
} from "./set.js";
import { posture, rig, poses, rad, cameraPosition } from "./geometry.js";
import { draw, layer, paint } from "./camera.js";

const $ = (id) => document.getElementById(id);
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
const round = (x) => Math.round(x * 100) / 100;
function point(canvas, e) {
  const rect = canvas.getBoundingClientRect();
  return [
    (e.clientX - rect.left) / rect.width,
    (e.clientY - rect.top) / rect.height,
  ];
}
function choices(input, options, value) {
  input.replaceChildren(...options.map(([key, name]) => new Option(name, key)));
  input.value = value;
}

export function setupComposition(save) {
  const canvas = $("board"),
    plan = $("plan"),
    context = canvas.getContext("2d");
  let shot,
    c,
    selected = 0,
    tool = "orbit",
    gesture,
    layout;
  const histories = new WeakMap();
  function history() {
    const strokes = layer(shot);
    if (!histories.has(strokes)) histories.set(strokes, { undo: [], redo: [] });
    return histories.get(strokes);
  }
  function remember() {
    const h = history();
    h.undo.push([...layer(shot)]);
    h.redo = [];
    if (h.undo.length > 60) h.undo.shift();
  }
  function restore(from, to) {
    const h = history(),
      strokes = layer(shot);
    if (!h[from].length) return;
    h[to].push([...strokes]);
    strokes.splice(0, strokes.length, ...h[from].pop());
    refresh();
    save();
  }
  $("undo").onclick = () => restore("undo", "redo");
  $("redo").onclick = () => restore("redo", "undo");
  $("clear").onclick = () => {
    if (layer(shot).length) {
      remember();
      layer(shot).length = 0;
      refresh();
      save();
    }
  };
  function chooseTool(next) {
    tool = next;
    for (const el of document.querySelectorAll("[data-tool]"))
      el.setAttribute("aria-pressed", el.dataset.tool === tool);
    canvas.style.cursor =
      tool === "ink" || tool === "erase" ? "crosshair" : "grab";
    $("brush").hidden = tool !== "ink";
  }
  for (const el of document.querySelectorAll("[data-tool]"))
    el.onclick = () => chooseTool(el.dataset.tool);
  function mode(paper, image = false) {
    shot.showPicture = image;
    shot.paper = paper;
    if (paper) tab = "detailsTab";
    else if (tab === "detailsTab") tab = "lensTab";
    chooseTool(paper ? "ink" : "orbit");
    refresh();
    save();
  }
  $("paper").onclick = () => mode(true);
  $("reference").onclick = () => mode(true, true);
  $("stage").onclick = () => mode(false);
  $("expand").onclick = () => {
    const expanded = $("composer").classList.toggle("expanded");
    $("expand").textContent = expanded ? "Done" : "Expand";
    document.body.classList.toggle("composing", expanded);
  };
  document.addEventListener("keydown", (e) => {
    if (
      e.key === "Escape" &&
      !$("player").open &&
      $("composer").classList.contains("expanded")
    )
      $("expand").click();
  });
  $("guides").onclick = () => {
    $("viewer").classList.toggle("thirds");
    $("guides").setAttribute(
      "aria-pressed",
      $("viewer").classList.contains("thirds"),
    );
  };
  let pendingFrame;
  function scheduleFrame() {
    pendingFrame ??= requestAnimationFrame(redraw);
  }
  function redraw() {
    cancelAnimationFrame(pendingFrame);
    pendingFrame = undefined;
    draw(canvas, staging(scene, shot));
    if (!shot.paper) drawPlan();
    $("readout").textContent = shot.paper
      ? ""
      : c.lens +
        " mm   /   " +
        Math.round((Math.atan((c.sensor ?? 36) / (2 * c.lens)) * 2) / rad) +
        "° horizontal";
    $("undo").disabled = !history().undo.length;
    $("redo").disabled = !history().redo.length;
  }
  function refresh() {
    $("reference").hidden = !shot.picture;
    $("reference").setAttribute("aria-pressed", !!shot.showPicture);
    $("imageTools").hidden = !shot.showPicture;
    $("imageFit").textContent = shot.fillImage ? "Fit image" : "Fill frame";
    $("paper").setAttribute("aria-pressed", !!shot.paper && !shot.showPicture);
    $("stage").setAttribute("aria-pressed", !shot.paper);
    $("composer").classList.toggle("paperMode", !!shot.paper);
    controls();
    redraw();
  }
  let scene,
    cast,
    props,
    itemIndex = 0,
    local = false,
    tab = "lensTab";
  const cameras = new WeakMap();
  function trackCamera() {
    let h = cameras.get(shot);
    if (!h) cameras.set(shot, (h = []));
    const snap = optics(c);
    if (JSON.stringify(h.at(-1)) !== JSON.stringify(snap)) {
      h.push(snap);
      if (h.length > 32) h.shift();
    }
    $("revertView").disabled = h.length < 2;
  }
  $("revertView").onclick = () => {
    const h = cameras.get(shot);
    if (h?.length > 1) {
      h.pop();
      shot.camera = c = optics(h.at(-1));
      changed();
    }
  };
  function loadSet() {
    ({ cast, props } = resolveSet(scene, shot));
    selected = clamp(selected, 0, Math.max(0, cast.length - 1));
    itemIndex = clamp(itemIndex, 0, Math.max(0, props.length - 1));
  }
  function selectTab(id) {
    tab = id;
    for (const t of document.querySelectorAll("[data-tab]")) {
      t.setAttribute("aria-pressed", t.dataset.tab === id);
      $(t.dataset.tab).hidden = t.dataset.tab !== id;
    }
    $("scope").hidden = id === "lensTab" || id === "detailsTab";
    $("planBox").hidden = id === "detailsTab";
    $("planHint").textContent =
      id === "object"
        ? "Drag P markers to move props · 1 m grid"
        : "Drag CAM or an actor · dashed line shows the action axis";
  }
  for (const t of document.querySelectorAll("[data-tab]"))
    t.onclick = () => {
      if (
        t.dataset.tab !== "detailsTab" &&
        (shot.paper || $("composer").classList.contains("watching"))
      )
        $("stage").click();
      selectTab(t.dataset.tab);
      drawPlan();
      document.querySelector(".controlBody").scrollTop = 0;
    };
  function bind(b, s, focusProp = false) {
    if (shot !== b) {
      if (s !== scene) selected = itemIndex = 0;
      gesture = null;
      local = !!b.changes?.length;
      chooseTool(b.paper ? "ink" : "orbit");
    }
    if (s !== scene) tab = "lensTab";
    scene = s;
    shot = b;
    if (b.paper) tab = "detailsTab";
    c = b.camera;
    shot.sketch ??= [];
    if (shot.showPicture) {
      shot.pictureInk ??= [];
      chooseTool("ink");
    }
    if (focusProp) {
      tab = "object";
      itemIndex = (b.isolated ?? s.set).props.length - 1;
    }
    trackCamera();
    refresh();
    library();
  }
  let lastShelf;
  function library() {
    const host = $("views");
    // Moving the working camera doesn't change the images from saved cameras.
    const signature = JSON.stringify([
      scene.views,
      shot.isolated ?? scene.set,
      shot.changes,
    ]);
    if (lastShelf === signature) {
      host
        .querySelectorAll(".saved button:first-child")
        .forEach((btn, i) =>
          btn.setAttribute(
            "aria-pressed",
            JSON.stringify(optics(c)) ===
              JSON.stringify(optics(scene.views[i].camera)),
          ),
        );
      return;
    }
    lastShelf = signature;
    host.replaceChildren();
    if (!scene.views?.length) {
      const hint = document.createElement("small");
      hint.textContent =
        "Save an angle here to reuse it on any shot in the scene.";
      host.append(hint);
      return;
    }
    const preview = staging(scene, shot);
    scene.views.forEach(({ name, camera }, i) => {
      const box = document.createElement("div"),
        btn = document.createElement("button"),
        remove = document.createElement("button"),
        cv = document.createElement("canvas");
      box.className = "saved";
      cv.width = 224;
      cv.height = 126;
      draw(cv, {
        ...preview,
        paper: false,
        strokes: [],
        camera: {
          ...optics(camera),
          actors: preview.camera.actors,
          people: preview.camera.people,
          depths: preview.camera.depths,
        },
      });
      btn.append(cv, name + " · " + camera.lens + " mm");
      btn.setAttribute(
        "aria-pressed",
        JSON.stringify(optics(c)) === JSON.stringify(optics(camera)),
      );
      btn.title = "Apply " + name + " to this shot";
      btn.onclick = () => {
        shot.camera = c = optics(camera);
        changed();
      };
      remove.textContent = "×";
      remove.setAttribute("aria-label", "Delete view " + name);
      remove.onclick = () => {
        if (confirm("Delete camera view " + name + "?")) {
          scene.views.splice(i, 1);
          changed();
        }
      };
      box.append(btn, remove);
      host.append(box);
    });
  }
  $("saveView").onclick = () => {
    const name = prompt(
      "Name this camera setup",
      "View " + ((scene.views?.length ?? 0) + 1),
    )?.trim();
    if (!name) return;
    (scene.views ??= []).push({ name, camera: optics(c) });
    changed();
    $("views").scrollLeft = $("views").scrollWidth;
  };
  function field(host, target, key, label, min, max, step, defaultValue = 0) {
    const wrap = document.createElement("label"),
      input = document.createElement("input");
    wrap.textContent = label;
    Object.assign(input, {
      type: "number",
      min,
      max,
      step,
      value: round(target[key] ?? defaultValue),
    });
    input.onchange = () => {
      if (Number.isFinite(input.valueAsNumber)) {
        const n = round(clamp(input.valueAsNumber, min, max));
        if (target === c) c[key] = n;
        else update(scene, shot, target, { [key]: n }, local);
      }
      // Keep number inputs mounted so Tab and stepper clicks preserve focus.
      loadSet();
      const live =
        target === c ? c : [...cast, ...props].find((a) => a.id === target.id);
      input.value = live[key] ?? defaultValue;
      trackCamera();
      redraw();
      library();
      save();
      if (target !== c) {
        $("resetPerson").hidden = !shot.changes?.some(
          (a) => a.id === cast[selected]?.id,
        );
        $("resetItem").hidden = !shot.changes?.some(
          (a) => a.id === props[itemIndex]?.id,
        );
      }
    };
    wrap.append(input);
    host.append(wrap);
  }
  function controls() {
    loadSet();
    selectTab(tab);
    const cam = $("camera"),
      body = $("bodyFields"),
      propFields = $("propFields");
    cam.replaceChildren();
    body.replaceChildren();
    propFields.replaceChildren();
    const shared = !shot.isolated;
    $("allShots").hidden = $("oneShot").hidden = !shared;
    $("allShots").setAttribute("aria-pressed", !local);
    $("oneShot").setAttribute("aria-pressed", local);
    $("useSet").hidden = shared;
    $("scopeHint").textContent = !shared
      ? "Legacy shot with its own layout."
      : local
        ? "Only edits to existing objects stay in this shot. Adding or removing affects the scene."
        : "Edits follow through every angle except fields overridden in a shot.";
    for (const args of [
      ["lens", "Lens · mm", 12, 200, 1],
      ["sensor", "Gate · mm", 8, 70, 0.5, 36],
      ["distance", "Dolly · m", 0.3, 30, 0.1],
      ["height", "Height · m", 0.05, 8, 0.05],
      ["yaw", "Orbit · °", -360, 360, 1],
      ["pan", "Pan · °", -180, 180, 1],
      ["tilt", "Tilt · °", -85, 85, 1],
      ["roll", "Roll · °", -60, 60, 1],
      ["targetX", "Across · m", -30, 30, 0.1],
      ["targetZ", "Depth · m", -30, 30, 0.1],
      ["sun", "Key light · °", -180, 180, 5, -40],
    ])
      field(cam, c, ...args);
    $("backdrop").value = (shot.isolated ?? scene.set).backdrop ?? "studio";
    $("grid").checked = c.grid !== false;
    $("castInfo").hidden = !cast.length;
    const subject = cast[selected];
    $("frameActor").disabled = !subject;
    $("look").disabled = cast.length < 2;
    $("frameActor").querySelector('[value="over"]').disabled = cast.length < 2;
    const names = cast.map((a, i) => [i, i + 1 + " · " + a.name]);
    for (const id of ["who", "cameraActor"]) choices($(id), names, selected);
    if (subject) {
      choices(
        $("poseBook"),
        [
          ["", "Saved poses…"],
          ...(scene.poses ?? []).map((p, i) => [i, p.name]),
        ],
        "",
      );
      $("poseBook").disabled = !scene.poses?.length;
      $("forgetPose").disabled = true;
      choices(
        $("pose"),
        poses.map((p) => [p, p]),
        subject.pose,
      );
      $("actorName").value = subject.name;
      $("costume").value = subject.colour;
      $("hair").value = subject.hair ?? "#3c3538";
      $("skin").value = subject.skin ?? "#d4a688";
      $("resetPerson").hidden = !shot.changes?.some((a) => a.id === subject.id);
      for (const args of [
        ["x", "Across · m", -30, 30, 0.1],
        ["z", "Depth · m", -30, 30, 0.1],
        ["angle", "Facing · °", -360, 360, 5],
        ["height", "Height · m", 0.5, 2.4, 0.01],
        ["turn", "Head turn · °", -85, 85, 5],
        ["nod", "Look up · °", -50, 50, 5],
      ])
        field(body, subject, ...args);
      $("actorVisible").textContent = subject.hidden
        ? "Show actor"
        : "Hide actor";
      const values = posture(subject);
      $("joints").replaceChildren();
      for (const [k, [title, min, max]] of Object.entries(joints)) {
        const wrap = document.createElement("label"),
          slider = document.createElement("input"),
          out = document.createElement("output");
        const unit = ["bend", "stance", "stride"].includes(k) ? "cm" : "°";
        wrap.textContent = title;
        if (subject.pose === "Seated" && k === "bend") continue;
        Object.assign(slider, {
          type: "range",
          min,
          max,
          step: 1,
          value: values[k],
        });
        slider.setAttribute("aria-label", title);
        out.textContent = values[k] + unit;
        slider.oninput = () => {
          out.textContent = slider.value + unit;
          update(scene, shot, subject, { [k]: +slider.value }, local);
          scheduleFrame();
        };
        slider.onchange = () => {
          loadSet();
          redraw();
          library();
          save();
          $("resetPerson").hidden = !shot.changes?.some(
            (a) => a.id === subject.id,
          );
        };
        wrap.append(slider, out);
        $("joints").append(wrap);
      }
    }
    $("objectInfo").hidden = !props.length;
    if (props.length) {
      const m = props[itemIndex];
      $("propVisible").textContent = m.hidden ? "Show prop" : "Hide prop";
      choices(
        $("items"),
        props.map((o, i) => [i, "P" + (i + 1) + " · " + o.name]),
        itemIndex,
      );
      $("power").hidden = m.kind !== "Monitor";
      $("power").textContent = m.off ? "Power on" : "Power off";
      $("propName").value = m.name;
      $("finish").hidden = !m.kind;
      $("finish").value = m.colour ?? "#bb925d";
      $("resetItem").hidden = !shot.changes?.some((a) => a.id === m.id);
      for (const args of [
        ["x", "Across · m", -30, 30, 0.1],
        ["z", "Depth · m", -30, 30, 0.1],
        ["y", "Lift · m", -5, 10, 0.05],
        ["angle", "Spin · °", -360, 360, 5],
        ...(m.kind
          ? [
              ["width", "Width · m", 0.01, 30, 0.05],
              ["height", "Height · m", 0.01, 15, 0.05],
              ["depth", "Thickness · m", 0.01, 30, 0.05],
            ]
          : [["size", "Prop size · m", 0.01, 20, 0.1]]),
      ])
        field(propFields, m, ...args);
    }
  }
  function changed() {
    trackCamera();
    refresh();
    library();
    save();
  }
  function edit(item, patch) {
    update(scene, shot, item, patch, local);
    changed();
  }
  $("allShots").onclick = () => {
    local = false;
    controls();
  };
  $("oneShot").onclick = () => {
    local = true;
    controls();
  };
  $("useSet").onclick = () => {
    if (confirm("Replace the isolated layout with this scene’s shared set?")) {
      delete shot.isolated;
      delete shot.changes;
      local = false;
      changed();
    }
  };
  $("resetCamera").onclick = () => {
    shot.camera = c = {
      actors: [],
      lens: 40,
      distance: 4.7,
      height: 1.34,
      yaw: 0,
      tilt: -5,
      center: 0.5,
    };
    changed();
  };
  $("backdrop").onchange = (e) => {
    (shot.isolated ?? scene.set).backdrop = e.target.value;
    changed();
  };
  $("grid").onchange = (e) => {
    c.grid = e.target.checked;
    changed();
  };
  $("prop").onclick = () => {
    selected = cast.length;
    (shot.isolated ?? scene.set).cast.push(
      person(selected, {
        x: round(
          (c.targetX ?? 0) +
            (selected % 2 ? 1 : -1) * Math.ceil(selected / 2) * 0.9,
        ),
        z: c.targetZ ?? 0,
      }),
    );
    changed();
  };
  choices(
    $("furniture"),
    [["", "+ Add set piece…"], ...Object.keys(furniture).map((k) => [k, k])],
    "",
  );
  $("furniture").onchange = (e) => {
    if (!e.target.value) return;
    itemIndex = props.length;
    (shot.isolated ?? scene.set).props.push(
      prop(
        e.target.value,
        round((c.targetX ?? 0) + 0.55 * (1 + (itemIndex % 3))),
        round((c.targetZ ?? 0) + 0.45 * Math.floor(itemIndex / 3)),
      ),
    );
    e.target.value = "";
    changed();
  };
  function remove(item) {
    if (
      !shot.isolated &&
      scene.shots.length > 1 &&
      !confirm("Remove " + item.name + " from every shared shot in this scene?")
    )
      return;
    removeItem(scene, shot, item);
    changed();
  }
  $("actorVisible").onclick = () =>
    edit(cast[selected], { hidden: !cast[selected].hidden });
  $("propVisible").onclick = () =>
    edit(props[itemIndex], { hidden: !props[itemIndex].hidden });
  $("removeActor").onclick = () => remove(cast[selected]);
  $("removeProp").onclick = () => remove(props[itemIndex]);
  $("resetPerson").onclick = () => {
    resetItem(shot, cast[selected]);
    changed();
  };
  $("resetItem").onclick = () => {
    resetItem(shot, props[itemIndex]);
    changed();
  };
  $("items").onchange = (e) => {
    itemIndex = +e.target.value;
    refresh();
  };
  $("who").onchange = $("cameraActor").onchange = (e) => {
    selected = +e.target.value;
    refresh();
  };
  $("power").onclick = () =>
    edit(props[itemIndex], { off: !props[itemIndex].off });
  $("propName").onchange = (e) =>
    edit(props[itemIndex], { name: e.target.value.trim() || "Prop" });
  $("finish").onchange = (e) =>
    edit(props[itemIndex], { colour: e.target.value });
  $("actorName").onchange = (e) =>
    edit(cast[selected], {
      name: e.target.value.trim() || "Actor " + (selected + 1),
    });
  for (const k of ["costume", "skin", "hair"])
    $(k).onchange = (e) =>
      edit(cast[selected], {
        [k === "costume" ? "colour" : k]: e.target.value,
      });
  const defaults = () =>
    Object.fromEntries(Object.keys(joints).map((k) => [k, null]));
  $("pose").onchange = (e) =>
    edit(cast[selected], { pose: e.target.value, ...defaults() });
  $("savePose").onclick = () => {
    const a = cast[selected],
      name = prompt("Name this pose", a.name + " · " + a.pose)?.trim();
    if (!name) return;
    (scene.poses ??= []).push({
      name,
      settings: {
        ...posture(a),
        pose: a.pose,
        turn: a.turn ?? 0,
        nod: a.nod ?? 0,
      },
    });
    changed();
  };
  $("poseBook").onchange = (e) => {
    if (e.target.value === "") {
      $("forgetPose").disabled = true;
      return;
    }
    const i = e.target.value;
    edit(cast[selected], scene.poses[i].settings);
    $("poseBook").value = i;
    $("forgetPose").disabled = false;
  };
  $("forgetPose").onclick = () => {
    const i = $("poseBook").value;
    if (i === "" || !confirm("Remove this saved pose from the list?")) return;
    scene.poses.splice(+i, 1);
    changed();
  };
  $("rest").onclick = () => edit(cast[selected], defaults());
  $("mirror").onclick = () => {
    const a = cast[selected],
      p = posture(a),
      patch = { stride: -p.stride, turn: -(a.turn ?? 0) };
    for (const k of ["Raise", "Open", "Bend"]) {
      patch["left" + k] = p["right" + k];
      patch["right" + k] = p["left" + k];
    }
    edit(a, patch);
  };
  $("look").onclick = () => {
    const a = cast[selected],
      other = cast[(selected + 1) % cast.length],
      dx = a.x - other.x,
      dz = a.z - other.z;
    const eye = (p) => ((1.62 - rig(p).drop - rig(p).lower) * p.height) / 1.76;
    const toward = Math.atan2(dx, dz) / rad;
    const turn = clamp(((toward - a.angle + 900) % 360) - 180, -65, 65);
    edit(a, {
      angle: round(toward - turn),
      turn: round(turn),
      nod: round(
        clamp(
          Math.atan2(eye(other) - eye(a), Math.hypot(dx, dz)) / rad,
          -50,
          50,
        ),
      ),
    });
  };
  $("frameActor").onchange = (e) => {
    const a = cast[selected],
      mode = e.target.value;
    if (!mode) return;
    const [lens, extent, aim] = {
      wide: [28, 2.55, 0.93],
      medium: [50, 1.12, 1.27],
      close: [85, 0.58, 1.51],
      over: [40, 1, 0.0],
    }[mode];
    const { drop, lower, lean } = rig(a),
      scale = a.height / 1.76;
    Object.assign(c, {
      lens,
      distance: round((lens * extent * scale * 16) / 9 / (c.sensor ?? 36)),
      height: round((aim - drop - lower) * scale),
      targetX: a.x + lean * scale * Math.sin(a.angle * rad),
      targetZ: a.z + lean * scale * Math.cos(a.angle * rad),
      center: 0.5,
      pan: 0,
      roll: 0,
      tilt: 0,
    });
    if (mode === "over") {
      const other = cast[(selected + 1) % cast.length],
        dx = a.x - other.x,
        dz = a.z - other.z;
      const d = Math.hypot(dx, dz);
      Object.assign(c, {
        height: round((1.48 - drop - lower) * scale),
        yaw: round(
          Math.atan2(dx, dz) / rad +
            ((selected % 2 ? -1 : 1) * Math.atan2(0.32, d || 1)) / rad,
        ),
        distance: round(d + 0.82),
        pan: selected % 2 ? -7 : 7,
      });
    }
    e.target.value = "";
    changed();
  };
  function drawPlan() {
    const g = plan.getContext("2d"),
      w = plan.width,
      h = plan.height;
    const [cx, cz] = cameraPosition(c),
      actors = cast;
    const nodes = [
      {
        x: cx,
        z: cz,
        name: "CAM",
        colour: "#faca6e",
        angle: c.yaw + (c.pan ?? 0),
      },
      ...actors.map((a, i) => ({
        ...a,
        name: String(i + 1),
        angle: 180 + a.angle,
      })),
    ];
    for (const [i, m] of props.entries())
      nodes.push({
        ...m,
        angle: undefined,
        name: "P" + (i + 1),
        colour: "#d9c09d",
      });
    if (gesture?.kind !== "plan") {
      const xs = nodes.map((n) => n.x),
        zs = nodes.map((n) => n.z);
      const left = Math.min(...xs, c.targetX ?? 0),
        right = Math.max(...xs, c.targetX ?? 0),
        near = Math.min(...zs, c.targetZ ?? 0),
        far = Math.max(...zs, c.targetZ ?? 0);
      const scale = Math.max(
        0.5,
        Math.min(
          (w - 100) / Math.max(4, right - left),
          (h - 92) / Math.max(2.3, far - near),
        ),
      );
      layout = {
        scale,
        ox: w / 2 - ((left + right) * scale) / 2,
        oy: h / 2 + ((near + far) * scale) / 2,
      };
    }
    const { scale, ox, oy } = layout;
    g.fillStyle = "#14252c";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#ffffff18";
    g.lineWidth = 1;
    for (let x = ox % scale; x < w; x += scale) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, h);
      g.stroke();
    }
    for (let y = oy % scale; y < h; y += scale) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
    for (const [i, m] of props.entries()) {
      g.save();
      g.translate(ox + m.x * scale, oy - m.z * scale);
      g.rotate((m.angle ?? 0) * rad);
      const width = (m.width ?? m.size) * scale,
        depth = (m.depth ?? m.size) * scale;
      g.fillStyle = (m.colour ?? "#d9c09d") + "88";
      g.strokeStyle = tab === "object" && i === itemIndex ? "#fff" : "#a2b5b9";
      g.fillRect(-width / 2, -depth / 2, width, depth);
      g.strokeRect(-width / 2, -depth / 2, width, depth);
      g.restore();
    }
    const spread = Math.atan((c.sensor ?? 36) / (2 * c.lens));
    g.fillStyle = "#ffc76626";
    g.strokeStyle = "#edb86899";
    g.beginPath();
    g.moveTo(ox + cx * scale, oy - cz * scale);
    for (const s of [-1, 1]) {
      const a = nodes[0].angle * rad + s * spread;
      g.lineTo(
        ox + cx * scale + Math.sin(a) * w * 2,
        oy - cz * scale - Math.cos(a) * w * 2,
      );
    }
    g.closePath();
    g.fill();
    g.stroke();
    if (actors.length >= 2) {
      const [a, b] = actors;
      g.save();
      g.strokeStyle = "#93e4d388";
      g.lineWidth = 2;
      g.setLineDash([10, 8]);
      g.beginPath();
      const dx = (b.x - a.x) * scale,
        dy = (a.z - b.z) * scale;
      const x = ox + a.x * scale,
        y = oy - a.z * scale;
      g.moveTo(x - 3 * dx, y - 3 * dy);
      g.lineTo(x + 4 * dx, y + 4 * dy);
      g.stroke();
      g.restore();
    }
    layout.nodes = nodes.map((n, i) => {
      const x = ox + n.x * scale,
        y = oy - n.z * scale,
        r = !i ? 24 : i > actors.length ? 13 : 18;
      if (i > actors.length && tab !== "object") return [x, y];
      g.save();
      g.translate(x, y);
      if (n.hidden) g.globalAlpha = 0.38;
      g.fillStyle = n.colour;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(0, 0, r, 0, 2 * Math.PI);
      g.fill();
      g.strokeStyle = (
        tab === "object"
          ? i === actors.length + itemIndex + 1
          : i === selected + 1 && i <= actors.length
      )
        ? "white"
        : "#14252c";
      g.stroke();
      if (n.angle !== undefined) {
        g.save();
        g.rotate(n.angle * rad);
        g.beginPath();
        g.moveTo(-8, -r);
        g.lineTo(0, -r - 13);
        g.lineTo(8, -r);
        g.fill();
        g.restore();
      }
      if (i > 0 && i <= actors.length) {
        g.save();
        g.rotate((n.angle + (n.turn ?? 0)) * rad);
        g.strokeStyle = "#ffffffaa";
        g.setLineDash([5, 5]);
        g.beginPath();
        g.moveTo(0, -r - 13);
        g.lineTo(0, -r - 52);
        g.stroke();
        g.restore();
      }
      g.fillStyle = i && i <= actors.length ? "#fff" : "#16252c";
      g.font =
        "bold " + (i > actors.length ? 14 : i ? 23 : 17) + "px system-ui";
      g.textAlign = "center";
      g.fillText(n.name, 0, 7);
      g.restore();
      return [x, y];
    });
  }
  plan.onpointerdown = (e) => {
    if (gesture) return;
    const [u, v] = point(plan, e);
    let hit = -1,
      distance = 34;
    layout.nodes.forEach(([x, y], index) => {
      if (index > cast.length && tab !== "object") return;
      if (index > 0 && index <= cast.length && tab === "object") return;
      const d = Math.hypot(u * plan.width - x, v * plan.height - y);
      if (d < distance) {
        distance = d;
        hit = index;
      }
    });
    if (hit < 0) return;
    if (hit === 0) tab = "lensTab";
    else if (hit <= cast.length) {
      selected = hit - 1;
      tab = "cast";
    } else {
      itemIndex = hit - cast.length - 1;
      tab = "object";
    }
    gesture = { kind: "plan", hit, id: e.pointerId };
    plan.setPointerCapture(e.pointerId);
    refresh();
  };
  plan.onpointermove = (e) => {
    if (gesture?.kind !== "plan" || gesture.id !== e.pointerId) return;
    const [u, v] = point(plan, e),
      { scale, ox, oy } = layout;
    const x = round(clamp((u * plan.width - ox) / scale, -30, 30)),
      z = round(clamp((oy - v * plan.height) / scale, -30, 30));
    const i = gesture.hit - 1;
    if (i < 0) {
      const dx = (c.targetX ?? 0) - x,
        dz = (c.targetZ ?? 0) - z;
      c.yaw = round(Math.atan2(dx, dz) / rad);
      c.distance = round(clamp(Math.hypot(dx, dz), 0.3, 30));
    } else {
      const item = i < cast.length ? cast[i] : props[i - cast.length];
      update(scene, shot, item, { x, z }, local);
      Object.assign(item, { x, z });
    }
    scheduleFrame();
  };
  function erase(x, y) {
    const lines = layer(shot);
    const hit = lines.findLastIndex((line) => {
      const pts = line.points ?? line;
      return pts.some(([px, py], i) => {
        const [qx, qy] = pts[i - 1] ?? pts[i],
          dx = qx - px,
          dy = ((qy - py) * 9) / 16;
        const ax = x - px,
          ay = ((y - py) * 9) / 16;
        const t = clamp((ax * dx + ay * dy) / (dx * dx + dy * dy || 1), 0, 1);
        return Math.hypot(ax - t * dx, ay - t * dy) < 0.014;
      });
    });
    if (hit >= 0) {
      lines.splice(hit, 1);
      redraw();
    }
  }
  canvas.onpointerdown = (e) => {
    if (gesture) return;
    const [x, y] = point(canvas, e);
    canvas.setPointerCapture(e.pointerId);
    gesture = { kind: tool, x, y, id: e.pointerId, origin: { ...c } };
    if (tool === "ink") {
      remember();
      const line = {
        colour: $("colour").value,
        width: Number($("weight").value),
        points: [[x, y]],
      };
      gesture.line = line;
      layer(shot).push(line);
      paint(context, canvas.width, canvas.height, line);
    } else if (tool === "erase") {
      remember();
      erase(x, y);
    }
  };
  canvas.onpointermove = (e) => {
    if (!gesture || gesture.id !== e.pointerId || gesture.kind === "plan")
      return;
    const [x, y] = point(canvas, e),
      { origin, line, kind } = gesture;
    const dx = x - gesture.x,
      dy = y - gesture.y;
    if (kind === "ink") {
      const prev = line.points.at(-1);
      line.points.push([x, y]);
      paint(context, canvas.width, canvas.height, {
        ...line,
        points: [prev, [x, y]],
      });
      return;
    }
    if (kind === "erase") {
      erase(x, y);
      return;
    }
    if (kind === "orbit") {
      c.yaw = round((origin.yaw - dx * 180) % 360);
      c.height = round(clamp(origin.height + dy * 4, 0.05, 8));
    } else {
      c.pan = round(clamp((origin.pan ?? 0) - dx * 65, -180, 180));
      c.tilt = round(clamp((origin.tilt ?? 0) + dy * 40, -85, 85));
    }
    scheduleFrame();
  };
  canvas.onwheel = (e) => {
    if (shot.paper || gesture || !$("composer").classList.contains("expanded"))
      return;
    e.preventDefault();
    c.distance = round(
      clamp(c.distance * Math.exp(e.deltaY * 0.0012), 0.3, 30),
    );
    changed();
  };
  function finish(e) {
    if (!gesture || gesture.id !== e.pointerId) return;
    gesture = null;
    changed();
  }
  for (const el of [canvas, plan])
    el.onlostpointercapture = el.onpointerup = el.onpointercancel = finish;
  return bind;
}
