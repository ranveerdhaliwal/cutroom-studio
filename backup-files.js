import { readyReference } from "./references.js";
import { poster } from "./projects.js";
import { validate } from "./model.js";

export const latest = "Latest.cutroom.json";
export const interval = 15 * 60 * 1000;

export function fountain(film) {
  return film.scenes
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
    .join("\n");
}

// Text from imported projects is always escaped. The board can be read offline.
function escape(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
async function storyboard(film) {
  const title = escape(film.title);
  const html = [
    `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><title>${title}</title>
<style>body{max-width:1400px;margin:4vw auto;font:15px system-ui;color:#172421;padding:0 3vw}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:16px}article{break-inside:avoid}img{width:100%;aspect-ratio:16/9;object-fit:contain;background:#182122}small{display:block;color:#506460}p{margin:.4em 0;white-space:pre-wrap}h2{margin-top:2em;font: bold 18px monospace;break-after:avoid}@media print{section{grid-template-columns:1fr 1fr}body{font-size:11px}}</style><h1>${title}</h1>`,
  ];
  for (const scene of film.scenes) {
    html.push("<h2>" + escape(scene.lines[0].text) + "</h2><section>");
    for (const [index, b] of scene.shots.entries()) {
      const asset = film.assets.find((a) => a.id === b.asset);
      const text = scene.lines.find((l) => l.id === b.cue)?.text ?? "";
      // Wait for pasted images before the synchronous board renderer paints.
      await readyReference(b);
      const thumb = poster(film, scene, b);
      let cv = thumb;
      if (thumb instanceof HTMLImageElement) {
        cv = document.createElement("canvas");
        cv.width = 480;
        cv.height = 270;
        await thumb.decode().catch(() => {});
        if (thumb.naturalWidth)
          cv.getContext("2d").drawImage(thumb, 0, 0, 480, 270);
      }
      html.push(
        `<article><img alt="Shot ${index + 1}" src="${cv.toDataURL("image/jpeg", 0.84)}"><strong>${index + 1}. ${escape(b.caption)}</strong><small>${Number(b.duration).toFixed(2)} s${asset ? " · " + escape(asset.name) : ""}</small><p>${escape(text)}</p></article>`,
      );
      if (index % 4 === 3)
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
    html.push("</section>");
  }
  return html.join("\n");
}
export function safeName(value) {
  return Array.from(
    value
      .replace(/[\\/:*?"<>|\p{Cc}]/gu, " ")
      .replace(/\s+/gu, " ")
      .trim(),
  )
    .slice(0, 48)
    .join("")
    .replace(/[. ]+$/, "");
}
export async function existing(dir, name) {
  try {
    return await (await dir.getFileHandle(name)).getFile();
  } catch (e) {
    if (e.name !== "NotFoundError") throw e;
    return null;
  }
}
async function write(dir, name, data) {
  const handle = await dir.getFileHandle(name, { create: true });
  const writer = await handle.createWritable();
  try {
    await writer.write(data);
    await writer.close();
  } catch (e) {
    await writer.abort().catch(() => {});
    throw e;
  }
  return (await handle.getFile()).lastModified;
}
const directory = (dir, name) => dir.getDirectoryHandle(name, { create: true });
async function digest(text) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(bytes), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export async function saveBackup(
  root,
  film,
  meta,
  { label = null, force = false, now = Date.now() } = {},
) {
  const data = JSON.stringify(validate(film), null, 2);
  const hash = await digest(data);
  const dir = await directory(root, meta.name);
  const prior = await existing(dir, latest);
  const changed =
    !prior?.size || meta.hash !== hash || prior.lastModified !== meta.modified;
  if (!force && !changed && label === null) return meta;
  const support = await directory(dir, "support");
  const versions = await directory(support, "Versions");
  const stamp = new Date(now).toISOString().replaceAll(":", "-");
  const snapshot = (reason, contents) =>
    write(
      versions,
      stamp +
        " " +
        reason +
        " " +
        crypto.randomUUID().slice(0, 8) +
        ".cutroom.json",
      contents,
    );
  // Protect an external edit, even when reconnecting after a failed save.
  if (prior?.size && (force || prior.lastModified !== meta.modified)) {
    const old = await digest(await prior.text());
    if (old !== hash && old !== meta.hash)
      await snapshot("Previous disk copy", prior);
  }
  let checkpoint = prior?.size ? meta.checkpoint : null;
  if (
    label !== null ||
    (changed && (!checkpoint || now - checkpoint >= interval))
  ) {
    await snapshot(label === null ? "Auto" : safeName(label) || "Manual", data);
    checkpoint = now;
  }
  if (!force && !changed) return { ...meta, checkpoint };
  const modified = await write(dir, latest, data);
  await write(support, "Screenplay.fountain", fountain(film));
  await write(support, "Storyboard.html", await storyboard(film));
  return { ...meta, hash, modified, checkpoint };
}
export async function listVersions(dir) {
  const rows = [];
  const current = await existing(dir, latest);
  if (current?.size) rows.push({ name: "Latest", file: current });
  try {
    const support = await dir.getDirectoryHandle("support");
    const versions = await support.getDirectoryHandle("Versions");
    for await (const [name, handle] of versions.entries()) {
      if (handle.kind !== "file" || !name.endsWith(".cutroom.json")) continue;
      const file = await handle.getFile();
      if (file.size)
        rows.push({
          name: name
            .replace(/^\S+ /, "")
            .replace(/ [a-f0-9]{8}\.cutroom\.json$/, ""),
          file,
        });
    }
  } catch (e) {
    if (e.name !== "NotFoundError") throw e;
  }
  return rows.sort((a, b) => b.file.lastModified - a.file.lastModified);
}
