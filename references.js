const $ = (s) => document.getElementById(s);
export function setupReferences({ selected, refresh, notice }) {
  let reading = false;
  async function paste(blob, target) {
    if (!target || !blob || reading) return;
    if (
      target.picture &&
      !confirm(
        "Replace this reference and its annotations? The blank sketch and 3D stage will stay intact.",
      )
    )
      return;
    reading = true;
    let bitmap;
    try {
      bitmap = await createImageBitmap(blob);
      const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas
        .getContext("2d")
        .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      if (target !== selected()) return;
      target.picture = canvas.toDataURL("image/png");
      target.pictureInk = [];
      target.fillImage = false;
      target.showPicture = true;
      target.paper = true;
      refresh();
    } catch {
      notice("Could not read the image. Try copying a PNG screenshot.");
    } finally {
      bitmap?.close();
      reading = false;
    }
  }
  document.addEventListener("paste", (e) => {
    const target = selected();
    if (
      !target ||
      $("backupDialog").open ||
      $("player").open ||
      $("writing").classList.contains("focusWriting")
    )
      return;
    const image = Array.from(e.clipboardData?.files ?? []).find((f) =>
      /^image\/(png|jpeg|webp)$/i.test(f.type),
    );
    if (!image) return;
    if (
      e.target.matches("input, textarea") &&
      e.clipboardData.getData("text/plain")
    )
      return;
    e.preventDefault();
    paste(image, target);
  });
  $("pasteImage").onclick = async () => {
    const target = selected();
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((t) =>
          ["image/png", "image/jpeg", "image/webp"].includes(t),
        );
        if (type) return paste(await item.getType(type), target);
      }
      notice("Copy a screenshot, then paste it on the selected shot.");
    } catch {
      notice("Select the shot and press Ctrl+V or ⌘V to paste.");
    }
  };
  $("imageFit").onclick = () => {
    const b = selected();
    b.fillImage = !b.fillImage;
    refresh();
  };
  $("removeImage").onclick = () => {
    const b = selected();
    if (!confirm("Remove this screenshot and its annotations?")) return;
    for (const key of ["picture", "pictureInk", "fillImage", "showPicture"])
      delete b[key];
    b.paper = false;
    refresh();
  };
}
// Repaint on decode only while this particular board still owns the canvas.
const decoded = new Map(),
  owners = new WeakMap();
function cachedImage(b) {
  let image = decoded.get(b.picture);
  if (!image) {
    image = new Image();
    image.src = b.picture;
    decoded.set(b.picture, image);
    if (decoded.size > 16) decoded.delete(decoded.keys().next().value);
  }
  return image;
}
export async function readyReference(b) {
  if (b.paper && b.showPicture && b.picture) await cachedImage(b).decode();
}
export function reference(canvas, b, repaint) {
  owners.set(canvas, b);
  if (!b.paper || !b.showPicture || !b.picture) return;
  const image = cachedImage(b);
  if (!image.complete) {
    image.addEventListener(
      "load",
      () => {
        if (owners.get(canvas) === b) repaint(canvas, b);
      },
      { once: true },
    );
    return;
  }
  if (!image.naturalWidth) return;
  const w = canvas.width,
    h = canvas.height;
  const scale = (b.fillImage ? Math.max : Math.min)(
    w / image.naturalWidth,
    h / image.naturalHeight,
  );
  const width = image.naturalWidth * scale,
    height = image.naturalHeight * scale;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#101516";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(image, (w - width) / 2, (h - height) / 2, width, height);
}
