import { records } from "./projects.js";
import { validate } from "./model.js";
import { safeName, saveBackup, listVersions } from "./backup-files.js";

const $ = (key) => document.getElementById(key);
const mode = { mode: "readwrite" };
const lock = (fn) => navigator.locks.request("cutroom-folder-backups", fn);
const supported = !!(
  window.isSecureContext &&
  window.showDirectoryPicker &&
  navigator.locks
);

// Keep the computer's directory handle separate from portable project data.
let database;
async function setting(key, value) {
  database ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("cutroom-backups", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("settings");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const db = await database;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      "settings",
      value === undefined ? "readonly" : "readwrite",
    );
    const store = tx.objectStore("settings");
    const req = value === undefined ? store.get(key) : store.put(value, key);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}

export function setupBackups({ current, settle, restore }) {
  let config = null,
    paused = "",
    busy = 0,
    last = "",
    generation = 0;
  const timers = new Map(),
    dialog = $("backupDialog"),
    picker = $("backupProject");
  const channel =
    supported && typeof BroadcastChannel === "function"
      ? new BroadcastChannel("cutroom-backups")
      : null;
  const active = () => config && !paused;
  const pending = () => !!(busy || timers.size);
  function display() {
    const waiting = pending();
    const connected = !!config;
    const state =
      paused ||
      (waiting
        ? busy
          ? "Backing up…"
          : "Changes waiting for backup…"
        : last) ||
      (supported
        ? "Choose a folder to enable automatic disk backups."
        : "Open Cutroom in desktop Chrome or Edge to enable folder backups. You can still export and import project files.");
    $("backups").dataset.state = paused
      ? "paused"
      : connected
        ? waiting
          ? "busy"
          : "on"
        : "off";
    $("backups").title = state;
    $("backups").setAttribute("aria-label", "Backups · " + state);
    $("folderName").textContent = config?.root.name || "Browser autosave only";
    $("folderState").textContent = state;
    $("pickFolder").hidden = !supported;
    $("pickFolder").textContent = connected ? "Change folder" : "Choose folder";
    $("disconnect").hidden = !connected;
    $("reconnect").hidden = !connected || !paused;
    $("backupActions").hidden = $("historySection").hidden = !active();
    $("checkpoint").hidden = !current();
    $("backupNow").textContent = current() ? "Back up now" : "Back up all now";
    for (const id of [
      "backupNow",
      "checkpoint",
      "pickFolder",
      "reconnect",
      "disconnect",
    ])
      $(id).disabled = !!busy;
  }
  function cancelTimers() {
    for (const item of timers.values()) clearTimeout(item.timer);
    timers.clear();
  }
  function stop(error) {
    cancelTimers();
    paused =
      error?.name === "NotAllowedError"
        ? "Paused · Reconnect to allow folder access. Browser autosave continues."
        : error?.name === "QuotaExceededError"
          ? "Paused · Free up disk space and reconnect."
          : "Backup failed · Check the drive and permissions, then reconnect. " +
            (error?.message || "");
    display();
  }
  async function history() {
    const epoch = ++generation;
    if (!dialog.open || !active()) return;
    try {
      const preferred =
        picker.value || (current() && (await setting(current().id))?.name);
      const dirs = [];
      for await (const [name, h] of config.root.entries()) {
        if (h.kind === "directory" && / \[[a-f0-9]{8}\]$/.test(name))
          dirs.push(name);
      }
      if (epoch !== generation) return;
      picker.replaceChildren(...dirs.sort().map((n) => new Option(n, n)));
      if (dirs.includes(preferred)) picker.value = preferred;
      const host = $("versionList");
      host.replaceChildren();
      if (!dirs.length) {
        host.textContent = "Your first backup will appear here.";
        return;
      }
      const dir = await config.root.getDirectoryHandle(picker.value);
      const versions = await listVersions(dir);
      if (epoch !== generation) return;
      for (const { name, file } of versions) {
        const row = document.createElement("div"),
          text = document.createElement("span"),
          date = document.createElement("small"),
          button = document.createElement("button");
        date.textContent = new Date(file.lastModified).toLocaleString();
        text.textContent = name;
        text.append(date);
        button.textContent = "Restore as copy";
        button.onclick = async () => {
          button.disabled = true;
          try {
            const film = validate(JSON.parse(await file.text()));
            await settle();
            film.title =
              (film.title || "Untitled film").slice(0, 87) + " · restored";
            dialog.close();
            restore(film);
          } catch (e) {
            $("restoreMessage").textContent =
              "Could not restore this version. " + e.message;
          } finally {
            button.disabled = false;
          }
        };
        row.append(text, button);
        host.append(row);
      }
    } catch (e) {
      if (epoch === generation)
        $("restoreMessage").textContent =
          "Could not read versions. " + e.message;
    }
  }
  picker.onchange = history;
  $("backups").onclick = () => {
    picker.replaceChildren();
    $("restoreMessage").textContent = "Restoring creates a separate project.";
    dialog.showModal();
    display();
    history();
  };
  $("closeBackup").onclick = () => dialog.close();

  // Only read committed browser revisions, inside a cross-tab writer lock.
  // A late timer can never write its own stale in-memory draft.
  async function flush(id = null, label = null, force = false) {
    if (!active()) return;
    const target = config;
    busy++;
    display();
    try {
      await settle();
      if (id) {
        clearTimeout(timers.get(id)?.timer);
        timers.delete(id);
      } else cancelTimers();
      await lock(async () => {
        if (
          target !== config ||
          !active() ||
          (await setting("folder"))?.token !== target.token
        )
          return;
        if ((await target.root.queryPermission(mode)) !== "granted")
          throw new DOMException("Permission needed", "NotAllowedError");
        const entries = id ? [await records(id)] : await records();
        let count = 0;
        for (const entry of entries) {
          if (!entry) continue;
          let meta = await setting(entry.id);
          if (!meta) {
            const name =
              (safeName(entry.film.title) || "Untitled film") +
              " [" +
              crypto.randomUUID().slice(0, 8) +
              "]";
            meta = { name };
            await setting(entry.id, meta);
          }
          const next = await saveBackup(target.root, entry.film, meta, {
            label,
            force,
          });
          if (next !== meta) await setting(entry.id, next);
          count++;
        }
        last =
          (label !== null
            ? "Version saved"
            : id
              ? "Project backed up"
              : count + " project" + (count === 1 ? "" : "s") + " checked") +
          " · " +
          new Date().toLocaleTimeString();
      });
    } catch (e) {
      if (target === config) stop(e);
    } finally {
      busy--;
      display();
      if (!busy) history();
    }
  }
  function schedule(id) {
    if (!active()) return;
    const old = timers.get(id);
    if (old) clearTimeout(old.timer);
    const deadline = old?.deadline ?? Date.now() + 45000;
    const timer = setTimeout(
      () => {
        timers.delete(id);
        flush(id);
      },
      Math.min(5000, deadline - Date.now()),
    );
    timers.set(id, { timer, deadline });
    display();
  }
  function drain() {
    if (!timers.size) return;
    cancelTimers();
    flush();
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) drain();
  });
  $("backupNow").onclick = () => flush(current()?.id, null, true);
  $("checkpoint").onclick = () => {
    const label = prompt("Version name (optional)", "");
    if (label === null) return;
    picker.replaceChildren();
    flush(current().id, label);
  };
  async function connect(next) {
    cancelTimers();
    generation++;
    picker.replaceChildren();
    config = next;
    paused = last = "";
    display();
    if (!config) return;
    await flush();
  }
  async function change(next) {
    await lock(() => setting("folder", next));
    channel?.postMessage("changed");
    await connect(next);
  }
  $("pickFolder").onclick = async () => {
    try {
      const root = await window.showDirectoryPicker({
        id: "cutroom-backups",
        ...mode,
      });
      await change({ root, token: crypto.randomUUID() });
    } catch (e) {
      if (e.name !== "AbortError") stop(e);
    }
  };
  $("reconnect").onclick = async () => {
    try {
      await config.root.requestPermission(mode);
      await connect(config);
    } catch (e) {
      stop(e);
    }
  };
  $("disconnect").onclick = async () => {
    try {
      await change(null);
    } catch (e) {
      stop(e);
    }
  };
  async function init() {
    if (supported)
      try {
        await connect(await setting("folder"));
      } catch (e) {
        stop(e);
      }
    else display();
  }
  if (channel) channel.onmessage = init;
  init();
  return { schedule, pending, drain };
}
