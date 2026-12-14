const $ = (id) => document.getElementById(id);
const key = "cutroom.panels.v1";
const clamp = (x, min, max) => Math.max(min, Math.min(x, max));
export function setupDividers() {
  const main = document.querySelector("main");
  let sizes = {};
  try {
    sizes = JSON.parse(localStorage.getItem(key)) || {};
  } catch {}
  function store() {
    try {
      localStorage.setItem(key, JSON.stringify(sizes));
    } catch {}
  }
  function apply() {
    const w = main.clientWidth,
      h = main.clientHeight;
    if (!w || !h) return;
    const maxLeft = Math.max(292, w - 604);
    const left = clamp(
      Math.round(w * (sizes.scriptSplit ?? (w <= 1120 ? 0.33 : 0.35))),
      292,
      maxLeft,
    );
    const plan = clamp(
      Math.round(w * (sizes.planSplit ?? 0.22)),
      w <= 1120 ? 246 : 274,
      w - left - 325,
    );
    const height = clamp(
      Math.round(h * (sizes.boardSplit ?? 0.24)),
      120,
      h - 315,
    );
    main.style.setProperty("--left", left + "px");
    main.style.setProperty(
      "--right",
      Math.min(plan, sizes.planSplit ? Infinity : 445) + "px",
    );
    if (sizes.boardSplit) main.style.setProperty("--strip", height + "px");
    else main.style.removeProperty("--strip");
    for (const [id, now, min, max] of [
      ["scriptSplit", left, 292, maxLeft],
      ["planSplit", plan, 246, w - left - 325],
      ["boardSplit", height, 120, h - 315],
    ]) {
      const el = $(id);
      el.setAttribute("aria-valuemin", min);
      el.setAttribute("aria-valuemax", max);
      el.setAttribute("aria-valuenow", now);
    }
  }
  function reset() {
    sizes = {};
    apply();
    store();
  }
  for (const id of ["scriptSplit", "planSplit", "boardSplit"]) {
    const el = $(id),
      vertical = id !== "boardSplit";
    el.title =
      el.getAttribute("aria-label") +
      " · drag or use arrows · double-click to reset";
    function move(x, y) {
      const rect = main.getBoundingClientRect();
      if (id === "planSplit")
        sizes.planSplit = clamp((rect.right - x) / rect.width, 0.09, 0.67);
      if (id === "scriptSplit") {
        sizes.scriptSplit = clamp((x - rect.left) / rect.width, 0.13, 0.82);
      }
      if (!vertical)
        sizes.boardSplit = clamp((rect.bottom - y) / rect.height, 0.09, 0.8);
      apply();
    }
    el.onpointerdown = (e) => {
      if (e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      el.classList.add("moving");
    };
    el.onpointermove = (e) => {
      if (el.hasPointerCapture(e.pointerId)) move(e.clientX, e.clientY);
    };
    el.onlostpointercapture = () => {
      el.classList.remove("moving");
      store();
    };
    el.ondblclick = () => {
      delete sizes[id];
      apply();
      store();
    };
    el.onkeydown = (e) => {
      if (e.key === "Home") {
        el.ondblclick();
        return;
      }
      const delta = (
        vertical ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"]
      ).indexOf(e.key);
      if (delta < 0) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect(),
        d = (delta ? 1 : -1) * (e.shiftKey ? 48 : 12);
      move(rect.x + rect.width / 2 + d, rect.y + rect.height / 2 + d);
      store();
    };
  }
  $("resetLayout").onclick = reset;
  new ResizeObserver(apply).observe(main);
}
