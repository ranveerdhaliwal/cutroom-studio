import {
  paginate,
  fragments,
  estimate,
  printedPage,
  screenplayPDF,
} from "./screenplay.js";
import { id, types } from "./model.js";

const $ = (key) => document.getElementById(key);
export function setupWriting({
  state,
  select,
  changed,
  download,
  refreshNames,
}) {
  const host = $("script"),
    mode = $("scriptMode");
  let pages = [],
    scale = 1,
    pageIndex = 0,
    rendering = false;
  const paged = () => mode.value === "pages";
  const fields = () => [...host.querySelectorAll("[data-line]")];
  function resize() {
    if (!host.offsetWidth) return;
    if (paged()) {
      const fit = (host.clientWidth - 22) / 816;
      const zoom = $("zoom").value;
      const crop = zoom === "auto" && fit < 0.9;
      scale = crop
        ? (host.clientWidth - 22) / 620
        : zoom === "auto"
          ? Math.min(fit, 1.15)
          : zoom === "fit"
            ? Math.min(fit, (host.clientHeight - 24) / 1056)
            : Number(zoom);
      host.classList.toggle("crop", crop);
      host.style.setProperty("--scale", scale);
    } else {
      const list = [...host.querySelectorAll("textarea")];
      list.forEach((el) => (el.style.height = "auto"));
      const heights = list.map((el) => el.scrollHeight + 1);
      list.forEach((el, i) => (el.style.height = heights[i] + "px"));
    }
  }
  function number(n) {
    pageIndex = Math.max(0, Math.min(n, pages.length - 1));
    $("pageNo").value = pageIndex + 1;
    $("pagePrev").disabled = !pageIndex;
    $("pageNext").disabled = pageIndex + 1 === pages.length;
  }
  function pageOf(line) {
    return Math.max(
      0,
      pages.findIndex((rows) => rows.some((r) => r.line === line)),
    );
  }
  function breakTarget() {
    const { active, sc } = state();
    if (!active || !["Parenthetical", "Dialogue"].includes(active.type))
      return active;
    let i = sc.lines.indexOf(active);
    while (i > 0 && ["Parenthetical", "Dialogue"].includes(sc.lines[i].type))
      i--;
    return sc.lines[i]?.type === "Character" ? sc.lines[i] : active;
  }
  function stats() {
    $("pageCount").textContent = "/ " + pages.length;
    $("pageNo").max = pages.length;
    $("runtime").textContent = "≈ " + estimate(pages);
    number(paged() ? pageIndex : pageOf(state().active));
    $("breakPage").setAttribute("aria-pressed", !!breakTarget()?.breakBefore);
  }
  function highlight() {
    const { panel } = state();
    for (const el of fields())
      el.classList.toggle("linked", el.dataset.line === panel.cue);
    $("breakPage").setAttribute("aria-pressed", !!breakTarget()?.breakBefore);
  }
  function scrollPage(index) {
    const node = host.children[index];
    if (node)
      host.scrollTop +=
        node.getBoundingClientRect().top -
        host.getBoundingClientRect().top -
        10;
  }
  function go(index) {
    number(index);
    const dest = pageIndex;
    if (!paged()) {
      mode.value = "pages";
      render();
    }
    const row = pages[dest].find((r) => r.line);
    if (row) select(row.scene, row.line, true);
    number(dest);
    scrollPage(dest);
  }
  $("pagePrev").onclick = () => go(pageIndex - 1);
  $("pageNext").onclick = () => go(pageIndex + 1);
  $("pageNo").onchange = (e) => go((Number(e.target.value) || 1) - 1);
  $("pageNo").onkeydown = (e) => {
    if (e.key === "Enter") e.target.blur();
  };
  host.addEventListener("scroll", () => {
    if (paged() && pages.length && document.activeElement !== $("pageNo")) {
      const interval = 1056 * scale + 18;
      number(
        Math.floor(
          (host.scrollTop +
            Math.min(host.clientHeight * 0.42, interval * 0.48)) /
            interval,
        ),
      );
    }
  });
  function reveal(line) {
    const field = fields().find((el) => el.dataset.line === line?.id);
    if (!field || !host.clientHeight) return;
    const bounds = field.getBoundingClientRect(),
      area = host.getBoundingClientRect();
    if (bounds.top < area.top || bounds.bottom > area.bottom)
      host.scrollTop += bounds.top - area.top - area.height * 0.29;
    if (paged() && bounds.left < area.left)
      host.scrollLeft += bounds.left - area.left - 12;
  }
  mode.onchange = () => {
    try {
      localStorage.setItem("cutroom.writing.mode", mode.value);
    } catch {}
    render();
    reveal(state().active);
  };
  let savedMode;
  try {
    savedMode = localStorage.getItem("cutroom.writing.mode");
  } catch {}
  if (["pages", "continuous", "compact"].includes(savedMode))
    mode.value = savedMode;
  $("zoom").onchange = () => {
    resize();
    scrollPage(pageIndex);
  };
  function focusView(on) {
    $("writing").classList.toggle("focusWriting", on);
    $("focusWriting").textContent = on ? "Done" : "Focus";
    resize();
    reveal(state().active);
  }
  $("focusWriting").onclick = () =>
    focusView(!$("writing").classList.contains("focusWriting"));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && $("writing").classList.contains("focusWriting"))
      focusView(false);
  });
  $("breakPage").onclick = () => {
    const active = breakTarget();
    active.breakBefore = !active.breakBefore;
    mode.value = "pages";
    render();
    reveal(active);
    changed();
  };
  $("focusPdf").onclick = $("pdf").onclick = () => {
    const { film } = state(),
      layout = paginate(film);
    try {
      download(
        (film.title || "Film") + ".pdf",
        screenplayPDF(layout),
        "application/pdf",
      );
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      // Let the browser embed system fonts when Courier cannot encode the text.
      const print = document.createElement("section");
      print.id = "printPages";
      layout.forEach((rows, i) => {
        const page = document.createElement("div");
        for (const { text, left, top } of printedPage(rows, i)) {
          const span = document.createElement("span");
          span.textContent = text;
          span.style.left = left + "pt";
          span.style.top = top + "pt";
          page.append(span);
        }
        print.append(page);
      });
      document.body.append(print);
      window.addEventListener("afterprint", () => print.remove(), {
        once: true,
      });
      window.print();
    }
  };
  function focusAt(line, offset = 0) {
    const candidates = fields().filter((el) => el.dataset.line === line.id);
    const target =
      candidates.findLast((el) => el.blockData.start <= offset) ??
      candidates[0];
    if (!target) return;
    target.focus({ preventScroll: true });
    const pos = Math.max(0, offset - target.blockData.start);
    target.setSelectionRange(pos, pos);
    const rect = target.getBoundingClientRect(),
      box = host.getBoundingClientRect();
    const n = target.blockData.count;
    const row = n
      ? target.blockData.rows.filter((r) => r.start <= offset).length - 1
      : 0;
    const top = n ? rect.top + row * 16 * scale : rect.top;
    if (top < box.top + 10 || top + 20 > box.bottom)
      host.scrollTop += top - box.top - box.height * 0.55;
  }
  function edit(el) {
    const { line, start, end } = el.blockData;
    const cursor = start + el.selectionStart;
    line.text = line.text.slice(0, start) + el.value + line.text.slice(end);
    el.blockData.end = start + el.value.length;
    if (paged()) {
      // Leave the live field mounted during ordinary typing to retain native
      // selection, composition and undo. Relocate it only across a page boundary.
      const layout = paginate(state().film);
      const parts = layout.map(fragments);
      const key = (p) => p.line?.id ?? p.text;
      const stable =
        parts.length === host.children.length &&
        parts.every((page, i) => {
          const old = host.children[i].firstChild.children;
          return (
            old.length === page.length + 1 &&
            page.every(
              (p, k) =>
                key(old[k + 1].blockData) === key(p) &&
                !(old[k + 1].tagName === "INPUT" && p.count > 1),
            )
          );
        });
      if (stable) {
        pages = layout;
        parts.forEach((page, i) =>
          page.forEach((p, k) =>
            position(host.children[i].firstChild.children[k + 1], p),
          ),
        );
        if (
          cursor < el.blockData.start ||
          cursor > el.blockData.end ||
          el.selectionStart + el.blockData.start !== cursor
        )
          focusAt(line, cursor);
        else {
          const bounds = host.getBoundingClientRect();
          const row =
            el.blockData.rows.filter((r) => r.start <= cursor).length - 1;
          const top = el.getBoundingClientRect().top + row * 16 * scale;
          if (top + 18 > bounds.bottom || top < bounds.top)
            host.scrollTop += top - bounds.top - bounds.height * 0.6;
        }
        stats();
      } else render(true, cursor);
    } else {
      if (el.tagName === "TEXTAREA") {
        el.style.height = "auto";
        el.style.height = el.scrollHeight + 1 + "px";
      }
      pages = paginate(state().film);
      stats();
    }
    changed();
  }
  function keys(el, e) {
    if (e.isComposing) return;
    const { scene, line, start, end } = el.blockData,
      i = scene.lines.indexOf(line);
    const from = start + el.selectionStart,
      to = start + el.selectionEnd;
    if (e.key === "Escape") {
      e.preventDefault();
      $("element").focus();
      return;
    }
    let target = line,
      pos = from;
    if (e.key === "Tab") {
      line.type =
        types[
          (types.indexOf(line.type) + (e.shiftKey ? types.length - 1 : 1)) %
            types.length
        ];
    } else if (e.key === "Enter") {
      const type =
        {
          Character: "Dialogue",
          Parenthetical: "Dialogue",
          Dialogue: "Character",
          Transition: "Heading",
        }[line.type] || "Action";
      target = { id: id(), type, text: line.text.slice(to) };
      line.text = line.text.slice(0, from);
      pos = 0;
      scene.lines.splice(i + 1, 0, target);
    } else if (e.key === "Backspace" && !line.text && i) {
      target = scene.lines[i - 1];
      pos = target.text.length;
      scene.lines.splice(i, 1);
      for (const b of scene.shots) if (b.cue === line.id) b.cue = target.id;
    } else if (
      from === to &&
      e.key === "Backspace" &&
      from === start &&
      start > 0
    ) {
      pos = from - 1;
      line.text = line.text.slice(0, pos) + line.text.slice(from);
    } else if (
      from === to &&
      e.key === "Delete" &&
      from === end &&
      end < line.text.length
    ) {
      line.text = line.text.slice(0, from) + line.text.slice(from + 1);
    } else if (
      from === to &&
      ((e.key === "ArrowRight" && from === end) ||
        (e.key === "ArrowLeft" && from === start)) &&
      !e.shiftKey
    ) {
      const list = fields(),
        forward = e.key === "ArrowRight",
        next = list[list.indexOf(el) + (forward ? 1 : -1)];
      if (next) {
        e.preventDefault();
        next.focus();
        const p = forward ? 0 : next.value.length;
        next.setSelectionRange(p, p);
      }
      return;
    } else return;
    e.preventDefault();
    select(scene, target, true);
    render(true, pos);
    changed();
  }
  function input(part) {
    const { scene, line } = part;
    const single =
      ["Character", "Heading"].includes(line.type) &&
      (!paged() || part.count === 1);
    const el = document.createElement(single ? "input" : "textarea");
    el.className = line.type;
    el.dataset.line = line.id;
    el.setAttribute("aria-label", line.type);
    el.placeholder = line.type;
    if (single)
      el.setAttribute("list", line.type === "Character" ? "names" : "places");
    else el.rows = 1;
    el.blockData = part;
    el.value = line.text.slice(part.start, part.end);
    el.onfocus = () => {
      if (!rendering) {
        select(scene, line, true);
        stats();
      }
    };
    el.oninput = (e) => {
      if (!e.isComposing) edit(el);
    };
    el.oncompositionend = () => {
      if (el.isConnected) edit(el);
    };
    el.onblur = () => {
      if (!rendering) refreshNames();
    };
    el.onkeydown = (e) => keys(el, e);
    return el;
  }
  function position(el, p) {
    const { line, start, end, x, width, y, count } = p;
    if (line) {
      const value = line.text.slice(start, end);
      if (value !== el.value) el.value = value;
      p.rows = pages[+el.dataset.page].filter((r) => r.line === line);
    } else el.textContent = p.text;
    el.blockData = p;
    Object.assign(el.style, {
      left: x * 9.6 + "px",
      top: 96 + y * 16 + "px",
      width: width * 9.6 + 1 + "px",
      height: count * 16 + "px",
    });
  }
  function render(focus = false, cursor = 0) {
    const { film, sc, active } = state();
    rendering = true;
    refreshNames();
    pages = paginate(film);
    host.classList.toggle("paged", paged());
    host.classList.toggle("compact", mode.value === "compact");
    $("zoom").hidden = !paged();
    if (paged()) {
      host.replaceChildren(
        ...pages.map((page, i) => {
          const slot = document.createElement("div"),
            sheet = document.createElement("section"),
            number = document.createElement("span");
          slot.className = "pageSlot";
          sheet.className = "sheet";
          slot.append(sheet);
          number.className = "folio";
          number.textContent = i ? i + 1 + "." : "";
          sheet.append(number);
          for (const p of fragments(page)) {
            const el = p.line ? input(p) : document.createElement("span");
            el.dataset.page = i;
            position(el, p);
            sheet.append(el);
          }
          return slot;
        }),
      );
    } else
      host.replaceChildren(
        ...sc.lines.map((line) =>
          input({ line, scene: sc, start: 0, end: line.text.length }),
        ),
      );
    resize();
    stats();
    highlight();
    rendering = false;
    if (focus) focusAt(active, cursor);
  }
  return { render, resize, highlight, paged, focusView, reveal };
}
