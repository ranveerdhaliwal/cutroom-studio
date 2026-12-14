// Letter at 10 characters and six lines per inch. All geometry here is in
// character cells, measured from the left edge and one inch below the top.
export const rowsPerPage = 54;
const layout = {
  Heading: [15, 60],
  Action: [15, 60],
  Character: [37, 38],
  Dialogue: [25, 35],
  Parenthetical: [31, 25],
  Transition: [55, 20],
};
function wrap(scene, line) {
  const [x, width] = layout[line.type],
    text = line.text;
  const rows = [];
  let start = 0;
  do {
    let at = start,
      space = -1,
      count = 0;
    while (at < text.length && text[at] !== "\n" && count < width) {
      if (text[at] === " ") space = at;
      at += text.codePointAt(at) > 65535 ? 2 : 1;
      count++;
    }
    if (text[at] === "\n") at++;
    else if (text[at] === " ") {
      while (text[at] === " ") at++;
    } else if (at < text.length && space >= start) at = space + 1;
    const raw = text.slice(start, at).trimEnd();
    rows.push({
      scene,
      line,
      x,
      width,
      start,
      end: at,
      text: ["Heading", "Character", "Transition"].includes(line.type)
        ? raw.toUpperCase()
        : raw,
    });
    start = at;
  } while (start < text.length);
  return rows;
}
function groups(s) {
  const result = [];
  for (const l of s.lines) {
    const prev = result.at(-1);
    if (
      prev?.speaker &&
      ["Dialogue", "Parenthetical"].includes(l.type) &&
      !l.breakBefore
    ) {
      prev.rows.push(...wrap(s, l));
    } else
      result.push({
        line: l,
        rows: wrap(s, l),
        speaker: l.type === "Character" ? l.text.trim() || "CHARACTER" : null,
      });
  }
  return result;
}
export function paginate(film) {
  const pages = [[]];
  let page = pages[0],
    y = 0;
  const next = () => {
    page = [];
    pages.push(page);
    y = 0;
  };
  const add = (r) => page.push({ ...r, y: y++ });
  const marker = (text) => add({ text, x: 37, width: 38 });
  const blocks = film.scenes.flatMap(groups);
  for (const [index, block] of blocks.entries()) {
    const { line, rows, speaker } = block;
    const firstSpeech = rows.findIndex((r) => r.line.type === "Dialogue");
    let gap = y ? 1 : 0;
    // Leave room after a heading and avoid stranding a cue or parenthetical.
    let min = Math.min(2, rows.length);
    if (speaker) min = Math.min(rows.length, Math.max(0, firstSpeech) + 3);
    if (line.type === "Heading" && blocks[index + 1]) {
      const after = blocks[index + 1];
      min =
        rows.length +
        1 +
        Math.min(
          after.rows.length,
          after.speaker
            ? Math.max(
                0,
                after.rows.findIndex((r) => r.line.type === "Dialogue"),
              ) + 3
            : 2,
        );
    }
    if (y && (line.breakBefore || y + gap + min > rowsPerPage)) {
      next();
      gap = 0;
    }
    y += gap;
    let pos = 0;
    while (pos < rows.length) {
      const room = rowsPerPage - y;
      if (rows.length - pos <= room) {
        for (; pos < rows.length; pos++) add(rows[pos]);
        break;
      }
      const speaking = speaker && firstSpeech >= 0;
      let end = pos + room - (speaking ? 1 : 0);
      if (rows.length - end === 1 && end - pos > 2) end--;
      if (speaking) {
        while (end > pos && rows[end - 1].line.type === "Parenthetical") end--;
        // Favor a nearby sentence break without leaving an orphan line.
        for (
          let i = end;
          i >= Math.max(end - 3, pos + 2, firstSpeech + 2);
          i--
        ) {
          if (
            rows[i - 1].line.type === "Dialogue" &&
            /[.!?]["')”]?$/.test(rows[i - 1].text)
          ) {
            end = i;
            break;
          }
        }
      }
      if (end <= pos && y > 1) {
        next();
        continue;
      }
      end = Math.max(pos + 1, end);
      for (; pos < end; pos++) add(rows[pos]);
      if (speaking) marker("(MORE)");
      next();
      if (speaking)
        marker(
          speaker
            .toUpperCase()
            .replace(/ *\(CONT['’]D\)$/, "")
            .slice(0, 29) + " (CONT'D)",
        );
    }
  }
  return pages;
}
export function fragments(rows) {
  const parts = [];
  for (const r of rows) {
    const p = parts.at(-1);
    if (r.line && p?.line === r.line) {
      p.end = r.end;
      p.count++;
    } else parts.push({ ...r, count: 1 });
  }
  return parts;
}
export function estimate(pages) {
  const seconds = Math.round(
    (pages.length - 1 + (pages.at(-1).at(-1).y + 1) / rowsPerPage) * 60,
  );
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
export function printedPage(rows, index) {
  const out = rows.map(({ x, y, text, line }) => ({
    left: (line?.type === "Transition" ? 75 - text.length : x) * 7.2,
    top: 72 + y * 12,
    text,
  }));
  if (index)
    out.push({
      left: 540 - 7.2 * (String(index + 1).length + 1),
      top: 36,
      text: index + 1 + ".",
    });
  return out;
}
// PDF standard Courier uses a 600-unit advance. Hex strings avoid escaping
// arbitrary dialogue as PDF operators. Unsupported scripts use browser print.
const extras = "€\u0000‚ƒ„…†‡ˆ‰Š‹Œ\u0000Ž\u0000\u0000‘’“”•–—˜™š›œ\u0000žŸ";
function hex(text) {
  let value = "";
  for (const ch of text.normalize("NFC")) {
    let n = ch.codePointAt(0);
    if (n === 9) n = 32;
    if (n > 255 || n < 32 || (n >= 127 && n < 160)) {
      const code = extras.indexOf(ch);
      if (code < 0 || !n)
        throw new RangeError("Use browser print for this alphabet");
      n = 128 + code;
    }
    value += n.toString(16).padStart(2, "0");
  }
  return value;
}
export function screenplayPDF(pages) {
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count " +
      pages.length +
      " /Kids [" +
      pages.map((_, i) => 4 + 2 * i + " 0 R").join(" ") +
      "] >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>",
  ];
  for (const [i, page] of pages.entries()) {
    let stream = "BT\n/F1 12 Tf\n";
    for (const row of printedPage(page, i)) {
      stream +=
        "1 0 0 1 " +
        row.left.toFixed(2) +
        " " +
        (792 - row.top - 10) +
        " Tm <" +
        hex(row.text) +
        "> Tj\n";
    }
    stream += "ET\n";
    objs.push(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents " +
        (5 + 2 * i) +
        " 0 R >>",
      "<< /Length " + stream.length + " >>\nstream\n" + stream + "endstream",
    );
  }
  let pdf = "%PDF-1.4\n",
    xref = "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n";
  for (const [i, obj] of objs.entries()) {
    xref += String(pdf.length).padStart(10, "0") + " 00000 n \n";
    pdf += i + 1 + " 0 obj\n" + obj + "\nendobj\n";
  }
  return (
    pdf +
    xref +
    "trailer\n<< /Size " +
    (objs.length + 1) +
    " /Root 1 0 R >>\nstartxref\n" +
    pdf.length +
    "\n%%EOF\n"
  );
}
