import { normalize } from "./model.js";
let promise;
export const engine = () => globalThis.TenkaiWeb;
export async function loadCatalog() {
  return (promise ??= Promise.all(
    ["card-names.ja", "themes", "link-markers"].map((n) =>
      fetch(`./data/${n}.json`).then((r) => {
        if (!r.ok)
          throw Error("カード情報を読み込めません。再読み込みしてください。");
        return r.json();
      }),
    ),
  )
    .then(([names, themes, markers]) => {
      globalThis.TenkaiBridge.loadCatalogue(names);
      globalThis.TenkaiBridge.loadThemeCatalogue(themes);
      globalThis.TenkaiBridge.loadLinkMarkers(markers);
      return {
        cards: names.map(([name, reading, number, , edition]) => ({
          ...engine().cardView({ id: name, name, zone: "deck" }),
          name,
          reading,
          number,
          edition,
          key: normalize(name),
          readingKey: normalize(reading),
        })),
        themes: themes.themes.filter((x) => x.reading),
        themeData: themes,
      };
    })
    .catch((e) => {
      promise = null;
      throw e;
    }));
}
export function searchCards(cards, query, theme = "") {
  const q = normalize(query);
  return cards
    .filter(
      (c) =>
        (!q || c.key.includes(q) || c.readingKey.includes(q)) &&
        (!theme || c.themeIDs?.includes(theme)),
    )
    .sort((a, b) =>
      q
        ? Number(b.key === q) - Number(a.key === q) ||
          Number(b.key.startsWith(q)) - Number(a.key.startsWith(q))
        : 0,
    );
}
export const cardInfo = (c) => ({
  ...c,
  ...engine().cardView({ zone: "deck", ...c }),
});
export const coverNames = (row) =>
  row.recipe?.thumbnailCards ||
  row.definition?.thumbnailCards ||
  row.cover ||
  (row.recipe?.cards?.deck || row.definition?.hand || [])
    .filter((c) => !c.any)
    .slice(0, 3)
    .map((c) => c.name);
export const operations = {
  normal: "通常召喚",
  special: "特殊召喚",
  effect: "効果を発動",
  search: "手札に加える",
  draw: "ドロー",
  discard: "手札を捨てる",
  move: "カードを移動",
  destroy: "カードを破壊",
  set: "セット",
  faceUp: "魔法・罠を表側で置く",
  pendulumScale: "ペンデュラムスケールをセット",
  xyz: "エクシーズ召喚",
  synchro: "シンクロ召喚",
  link: "リンク召喚",
  fusion: "融合召喚",
  ritual: "儀式召喚",
  tribute: "アドバンス召喚",
  pendulum: "ペンデュラム召喚",
  flip: "反転召喚",
  gemini: "再度召喚",
  showHand: "手札を見せる",
  attribute: "属性変更",
  race: "種族変更",
  level: "レベル変更",
  rank: "ランク変更",
  attack: "攻撃力変更",
  defense: "守備力変更",
  scale: "Pスケール変更",
  tuner: "チューナー扱い",
  cardName: "カード名変更",
  position: "表示形式変更",
  negate: "効果の無効・有効",
  skip: "スキップ",
  end: "展開終了",
};
export const zones = {
  hand: "手札",
  monster: "モンスター",
  extraZone: "EXモンスター",
  spell: "魔法・罠",
  fieldSpell: "フィールド",
  deck: "デッキ",
  extra: "EXデッキ",
  grave: "墓地",
  banish: "除外",
};
export const materials = [
  "xyz",
  "synchro",
  "link",
  "fusion",
  "ritual",
  "tribute",
];
export const summons = [
  "normal",
  "special",
  ...materials,
  "pendulum",
  "flip",
  "gemini",
];
export const numeric = ["level", "rank", "attack", "defense", "scale"];
export const traits = [
  "attribute",
  "race",
  ...numeric,
  "tuner",
  "cardName",
  "position",
  "negate",
];
export const attributes = [
  "地属性",
  "水属性",
  "炎属性",
  "風属性",
  "光属性",
  "闇属性",
  "神属性",
];
export const races = [
  "戦士",
  "魔法使い",
  "天使",
  "悪魔",
  "アンデット",
  "機械",
  "水",
  "炎",
  "岩石",
  "鳥獣",
  "植物",
  "昆虫",
  "雷",
  "ドラゴン",
  "獣",
  "獣戦士",
  "恐竜",
  "魚",
  "海竜",
  "爬虫類",
  "サイキック",
  "幻神獣",
  "創造神",
  "幻竜",
  "サイバース",
  "幻想魔",
].map((x) => x + "族");
export function fresh(type) {
  const map = {
    normal: ["hand", "monster"],
    special: ["deck", "monster"],
    effect: ["monster", ""],
    search: ["deck", "hand"],
    draw: ["deck", "hand"],
    discard: ["hand", "grave"],
    move: ["hand", "grave"],
    destroy: ["monster", "grave"],
    set: ["hand", "spell"],
    faceUp: ["deck", "spell"],
    pendulumScale: ["hand", "spell"],
    link: ["extra", "extraZone"],
    xyz: ["extra", "monster"],
    synchro: ["extra", "monster"],
    fusion: ["extra", "monster"],
    ritual: ["hand", "monster"],
    tribute: ["hand", "monster"],
    pendulum: ["hand", "monster"],
    flip: ["monster", "monster"],
    gemini: ["monster", "monster"],
    showHand: ["hand", ""],
  };
  const [source, dest] =
    map[type] || (traits.includes(type) ? ["field", ""] : ["", ""]);
  return {
    id: crypto.randomUUID(),
    type,
    source,
    dest,
    ...(type === "effect" ? { parts: [] } : {}),
    ...(type === "draw" ? { unknownDraw: true } : {}),
    ...(["tuner", "negate"].includes(type) ? { value: "yes" } : {}),
    ...(type === "position" ? { value: "attack" } : {}),
    ...(numeric.includes(type)
      ? { value: ["attack", "defense"].includes(type) ? 500 : 1, mode: "set" }
      : {}),
    ...(materials.includes(type) && type !== "tribute"
      ? { kind: operations[type].replace("召喚", "") }
      : {}),
  };
}
export function actionTitle(a) {
  try {
    return engine().stepTitle(a, { cards: [] });
  } catch {
    return (a.name || "") + " " + (operations[a.type] || "処理");
  }
}
export function preview(route) {
  try {
    return engine().compileRoute(
      { ...route, title: route.title || "新しい展開" },
      [],
      true,
    );
  } catch (e) {
    return {
      frames: [{ cards: [], counts: {} }],
      draftError: e.message,
      total: route.steps.length,
    };
  }
}
export function conditionalCard(condition, zone = "hand") {
  const labels = { monster: "モンスター", spell: "魔法", trap: "罠" };
  const specs = [
    ["categories", condition.excludeCategories, (v) => labels[v]],
    ["attributes", condition.excludeAttributes, (v) => v],
    ["races", condition.excludeRaces, (v) => v],
    ["levels", condition.excludeValues, (v) => "Lv." + v],
    ["ranks", condition.excludeValues, (v) => "ランク" + v],
  ];
  const name =
    specs
      .filter(([k]) => condition[k]?.length)
      .map(
        ([k, exclude, label]) =>
          condition[k].map(label).join("・") + (exclude ? "以外" : ""),
      )
      .join(" / ") || "任意のカード";
  return {
    id: crypto.randomUUID(),
    name,
    any: true,
    generic: true,
    condition,
    zone,
    origin: zone === "extra" ? "extra" : "deck",
    kind:
      !condition.excludeCategories && condition.categories?.length === 1
        ? { monster: "モンスター", spell: "通常魔法", trap: "通常罠" }[
            condition.categories[0]
          ]
        : undefined,
  };
}
export function pileCards(route, frame, zone) {
  if (!["deck", "extra"].includes(zone) || !route.importedDeck)
    return (frame.cards || []).filter((c) => c.zone === zone);
  const probe = { id: "inventory-probe", type: "skip" };
  return (
    engine()
      .placementOptions(
        {
          ...route,
          branches: undefined,
          branchID: undefined,
          steps: [],
          hand: [],
          startingBoard: frame.cards,
        },
        probe,
        probe.id,
      )
      .supplies?.[zone]?.map((s) => s.card) || []
  );
}
