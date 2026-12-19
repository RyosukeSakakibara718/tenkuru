export function normalizeNeuronURL(value) {
  let url;
  try {
    url = new URL(String(value).trim());
  } catch {
    throw Error("ニューロンのデッキ共有URLを貼り付けてください。");
  }
  if (
    !["https:", "http:"].includes(url.protocol) ||
    !["www.db.yugioh-card.com", "db.yugioh-card.com"].includes(url.hostname) ||
    url.port ||
    url.username ||
    url.password ||
    url.pathname !== "/yugiohdb/member_deck.action"
  )
    throw Error("ニューロンの公開デッキの共有URLに対応しています。");
  const cgid = url.searchParams.get("cgid"),
    dno = url.searchParams.get("dno");
  if (
    !/^[a-f0-9]{16,128}$/i.test(cgid || "") ||
    !/^[1-9]\d{0,5}$/.test(dno || "")
  )
    throw Error(
      "デッキを特定できません。ニューロンの「共有」からURLをコピーしてください。",
    );
  const canonical = new URL(
    "https://www.db.yugioh-card.com/yugiohdb/member_deck.action",
  );
  canonical.search = new URLSearchParams({
    cgid,
    dno,
    request_locale: "ja",
  }).toString();
  const deckCode = url.searchParams.get("deck_code");
  if (deckCode !== null) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(deckCode))
      throw Error(
        "デッキコードが正しくありません。共有URLをコピーし直してください。",
      );
    canonical.searchParams.set("deck_code", deckCode);
  }
  return canonical.href;
}

export function isNeuronURL(value) {
  try {
    return ["www.db.yugioh-card.com", "db.yugioh-card.com"].includes(
      new URL(String(value).trim()).hostname,
    );
  } catch {
    return false;
  }
}

export function neuronSource(recipe) {
  if (recipe?.source?.kind !== "neuron") return null;
  try {
    const url = new URL(normalizeNeuronURL(recipe.source.url));
    const stored = recipe.source.deckCode;
    const deckCode =
      url.searchParams.get("deck_code") ||
      (typeof stored === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(stored)
        ? stored
        : null);
    if (deckCode) url.searchParams.set("deck_code", deckCode);
    return { kind: "neuron", url: url.href, ...(deckCode ? { deckCode } : {}) };
  } catch {
    return null;
  }
}
