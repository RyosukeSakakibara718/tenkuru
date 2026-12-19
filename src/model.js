export const uid = () => crypto.randomUUID();
export const clone = (x) => structuredClone(x);
export const emptyLibrary = () => ({
  revision: 0,
  decks: [],
  routes: [],
  playback: null,
});
export const normalize = (s) =>
  String(s || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s・]+/gu, "")
    .replace(/[ァ-ヶ]/gu, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
export const stable = (x) =>
  JSON.stringify(x, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
export function comparable(record) {
  if (!record) return null;
  const r = clone(record);
  delete r.visibility;
  if (r.deck_id && r.definition) delete r.definition.importedDeck;
  return r;
}
const equal = (a, b) => stable(comparable(a)) === stable(comparable(b));
async function conflictID(record) {
  const bytes = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(stable(comparable(record))),
    ),
  );
  bytes[6] = (bytes[6] & 15) | 80;
  bytes[8] = (bytes[8] & 63) | 128;
  const h = [...bytes.slice(0, 16)]
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
export function validateLibrary(value) {
  if (!value || !Array.isArray(value.decks) || !Array.isArray(value.routes))
    throw Error("デッキ・展開のデータを確認してください。");
  for (const [kind, field] of [
    ["decks", "recipe"],
    ["routes", "definition"],
  ]) {
    const ids = new Set();
    for (const row of value[kind]) {
      if (!row?.id || !row.title || !row[field] || ids.has(row.id))
        throw Error("保存データの形式が正しくありません。");
      ids.add(row.id);
    }
  }
  return { ...clone(value), playback: value.playback || null };
}
export async function mergeLibraries(local, remote, base = null) {
  validateLibrary(local);
  validateLibrary(remote);
  async function records(ls, rs, bs, force = () => false) {
    const l = new Map(ls.map((x) => [x.id, x])),
      r = new Map(rs.map((x) => [x.id, x])),
      b = new Map((bs || []).map((x) => [x.id, x]));
    const result = [],
      copies = {};
    for (const id of new Set([...l.keys(), ...r.keys()])) {
      const a = l.get(id),
        z = r.get(id),
        old = b.get(id);
      if (a && z && force(a, z)) {
        result.push(clone(a));
        const copy = {
          ...clone(z),
          id: await conflictID(z),
          title: z.title + "（別端末の変更）",
          visibility: "private",
        };
        result.push(copy);
        copies[id] = copy.id;
      } else if (equal(a, z)) {
        if (a) result.push(clone(a));
      } else if (base && equal(a, old)) {
        if (z) result.push(clone(z));
      } else if (base && equal(z, old)) {
        if (a) result.push(clone(a));
      } else if (a && z) {
        result.push(clone(a));
        const copy = {
          ...clone(z),
          id: await conflictID(z),
          title: z.title + "（別端末の変更）",
          visibility: "private",
        };
        result.push(copy);
        copies[id] = copy.id;
      } else if (a || z) result.push(clone(a || z));
    }
    return {
      values: [...new Map(result.map((x) => [x.id, x])).values()],
      copies,
    };
  }
  const decks = await records(local.decks, remote.decks, base?.decks);
  const remoteRoutes = remote.routes.map((x) => ({
    ...x,
    deck_id: decks.copies[x.deck_id] || x.deck_id,
  }));
  const routes = await records(
    local.routes,
    remoteRoutes,
    base?.routes,
    (_, b) => Object.values(decks.copies).includes(b.deck_id),
  );
  for (const r of routes.values) {
    if (r.deck_id && !decks.values.some((d) => d.id === r.deck_id)) {
      const d = [...local.decks, ...remote.decks, ...(base?.decks || [])].find(
        (d) => d.id === r.deck_id,
      );
      if (!d)
        throw Error(
          "展開に紐づくデッキを確認できません。元のデータは保持しています。",
        );
      decks.values.push(clone(d));
    }
  }
  for (const [rows, server] of [
    [decks.values, remote.decks],
    [routes.values, remote.routes],
  ])
    for (const row of rows)
      row.visibility =
        server.find((r) => r.id === row.id)?.visibility || "private";
  let playback =
    base && stable(local.playback) === stable(base.playback)
      ? clone(remote.playback)
      : clone(local.playback || (!base && remote.playback) || null);
  if (playback && !routes.values.some((r) => r.id === playback.route_id))
    playback = null;
  return {
    revision: remote.revision,
    decks: decks.values,
    routes: routes.values,
    playback,
  };
}
export const sameLibrary = (a, b) =>
  stable({ ...a, revision: 0 }) === stable({ ...b, revision: 0 });
export function newDeck(title = "新しいデッキ") {
  return {
    id: uid(),
    title,
    visibility: "private",
    recipe: { title, cards: { deck: [], extra: [], side: [] } },
  };
}
export function newRoute(deck = null) {
  return {
    id: uid(),
    title: "新しい展開",
    deck_id: deck?.id || null,
    visibility: "private",
    definition: {
      id: uid(),
      title: "新しい展開",
      hand: [],
      steps: [],
      notes: "",
      ...(deck ? { importedDeck: clone(deck.recipe) } : {}),
    },
  };
}
export const total = (recipe, zone = "deck") =>
  (recipe?.cards?.[zone] || []).reduce((s, c) => s + Number(c.count || 0), 0);
export function expanded(recipe, zone = "deck") {
  return (recipe?.cards?.[zone] || []).flatMap((row) =>
    Array.from(
      { length: Math.min(100, Math.max(0, Number(row.count) || 0)) },
      (_, i) => ({ ...row, id: `${zone}-${row.name}-${i}`, zone }),
    ),
  );
}
export function routeWithDeck(row, library) {
  const r = clone(row.definition);
  r.title = row.title;
  const d = library.decks.find((d) => d.id === row.deck_id);
  if (d) r.importedDeck = clone(d.recipe);
  return r;
}
export function parseImport(text, catalog = []) {
  let raw = String(text).trim();
  try {
    const u = new URL(raw);
    const p = new URLSearchParams(u.hash.slice(1));
    if (p.has("route")) raw = p.get("route");
    else if (p.has("deck")) raw = p.get("deck");
    else throw Error("URL_ONLY");
  } catch (e) {
    if (e.message === "URL_ONLY")
      throw Error(
        "この共有URLは読み込めません。ニューロンの公開デッキURL、またはテンクルの共有リンクを使ってください。",
      );
  }
  if (raw.startsWith("{") || raw.startsWith("[")) {
    const obj = JSON.parse(raw);
    if (obj.decks && obj.routes) return validateLibrary(obj);
    if (obj.hand && obj.steps) {
      return {
        ...emptyLibrary(),
        routes: [
          {
            id: uid(),
            title: obj.title || "取り込んだ展開",
            deck_id: null,
            visibility: "private",
            definition: obj,
          },
        ],
      };
    }
    if (obj.cards) {
      return {
        ...emptyLibrary(),
        decks: [
          {
            id: uid(),
            title: obj.title || "取り込んだデッキ",
            visibility: "private",
            recipe: obj,
          },
        ],
      };
    }
    throw Error("対応するデッキ・展開のJSONを選んでください。");
  }
  const d = newDeck("取り込んだデッキ");
  let zone = "deck",
    unknown = [];
  for (let line of raw.split(/\r?\n/)) {
    line = line.trim();
    if (!line || line.startsWith("#created")) continue;
    if (/^(#main|メイン|main)/i.test(line)) {
      zone = "deck";
      continue;
    }
    if (/^(#extra|EX|エクストラ)/i.test(line)) {
      zone = "extra";
      continue;
    }
    if (/^(!side|サイド|side)/i.test(line)) {
      zone = "side";
      continue;
    }
    if (line.startsWith("#")) continue;
    let name = line,
      count = 1;
    if (/^\d{1,10}$/.test(line)) {
      name = catalog.find((c) => c.number === Number(line))?.name;
      if (!name) {
        unknown.push(line);
        continue;
      }
    } else {
      const m = line.match(/^(.+?)[\s×x]+([1-9]\d*)$/);
      if (m) {
        name = m[1];
        count = Math.min(60, Number(m[2]));
      }
    }
    const row = d.recipe.cards[zone].find(
      (c) => normalize(c.name) === normalize(name),
    );
    if (row) row.count += count;
    else d.recipe.cards[zone].push({ name, count });
  }
  if (unknown.length)
    throw Error(
      `カード番号 ${unknown.slice(0, 5).join("・")} が見つかりません。JSONかカード名のリストで取り込んでください。`,
    );
  if (!total(d.recipe) && !total(d.recipe, "extra"))
    throw Error("カード名、YDK、または共有JSONを貼り付けてください。");
  return { ...emptyLibrary(), decks: [d] };
}
