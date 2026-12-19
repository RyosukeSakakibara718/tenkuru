let opening;
function db() {
  return (opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("tenkuru-web", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("documents");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}
export async function read(key, fallback = null) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const r = d.transaction("documents").objectStore("documents").get(key);
    r.onsuccess = () => resolve(r.result ?? fallback);
    r.onerror = () => reject(r.error);
  });
}
export async function write(key, value) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction("documents", "readwrite");
    t.objectStore("documents").put(value, key);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
}
export async function backup(owner, library) {
  const key = "backups:" + owner,
    rows = await read(key, []);
  rows.unshift({ at: new Date().toISOString(), library });
  await write(key, rows.slice(0, 20));
}
export function download(name, obj) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
