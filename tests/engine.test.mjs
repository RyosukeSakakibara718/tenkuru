import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const context = vm.createContext({
  console,
  crypto,
  Intl,
  Map,
  Set,
  structuredClone,
});
vm.runInContext(
  fs.readFileSync(new URL("../public/data/replay.js", import.meta.url), "utf8"),
  context,
);
const { TenkaiWeb: e, TenkaiBridge: b } = context;
b.loadCatalogue(
  JSON.parse(
    fs.readFileSync(
      new URL("../public/data/card-names.ja.json", import.meta.url),
    ),
  ),
);
b.loadLinkMarkers(
  JSON.parse(
    fs.readFileSync(
      new URL("../public/data/link-markers.json", import.meta.url),
    ),
  ),
);
b.loadThemeCatalogue(
  JSON.parse(
    fs.readFileSync(new URL("../public/data/themes.json", import.meta.url)),
  ),
);
const sample = {
  title: "Web検証",
  hand: [{ id: "h1", name: "ブラック・マジシャン" }],
  steps: [],
};
test("iOS版と同じ初手・通常召喚・破壊を再生", () => {
  const r = {
    ...sample,
    steps: [
      {
        id: "s1",
        type: "normal",
        target: "h1",
        name: "ブラック・マジシャン",
        source: "hand",
        dest: "monster",
        placement: "fixed",
        slots: [1],
      },
      {
        id: "s2",
        type: "destroy",
        target: "h1",
        name: "ブラック・マジシャン",
        source: "monster",
        dest: "grave",
      },
    ],
  };
  const p = e.compileRoute(r);
  assert.equal(p.frames.at(-1).cards.find((c) => c.id === "h1").zone, "grave");
  assert.equal(p.frames.at(-1).step, 2);
});
test("配置可能なマスに選んだカードが返る", () => {
  const a = {
      id: "s",
      type: "normal",
      target: "h1",
      source: "hand",
      dest: "monster",
    },
    o = e.placementOptions(sample, a, "s");
  assert.equal(o.monster.length, 5);
  assert.equal(o.selectedCard.name, "ブラック・マジシャン");
});
test("在庫からの候補を保持", () => {
  const r = {
    title: "デッキ",
    hand: [],
    steps: [],
    importedDeck: {
      cards: {
        deck: [{ name: "ブラック・マジシャン", count: 3 }],
        extra: [],
        side: [],
      },
    },
  };
  const o = e.placementOptions(
    r,
    { id: "s", type: "search", source: "deck", dest: "hand" },
    "s",
  );
  assert.equal(o.supplies.deck.length, 3);
});
test("エラーより手前の盤面を残す", () => {
  const r = {
      ...sample,
      steps: [
        {
          id: "bad",
          type: "normal",
          target: "missing",
          source: "hand",
          dest: "monster",
        },
      ],
    },
    p = e.compileRoute(r, [], true);
  assert(p.draftError);
  assert.equal(p.frames.length, 1);
  assert.equal(p.frames[0].cards.length, 1);
});
test("複数選択した同時移動をすべて実行", () => {
  const r = {
    title: "同時",
    hand: [
      { id: "a", name: "ブラック・マジシャン" },
      { id: "b", name: "青眼の白龍" },
    ],
    steps: [
      {
        id: "g",
        type: "move",
        group: [
          {
            id: "a1",
            type: "move",
            target: "a",
            source: "hand",
            dest: "grave",
          },
          {
            id: "b1",
            type: "move",
            target: "b",
            source: "hand",
            dest: "grave",
          },
        ],
      },
    ],
  };
  const p = e.compileRoute(r);
  assert.equal(
    p.frames.at(-1).cards.filter((c) => c.zone === "grave").length,
    2,
  );
});
test("条件付き任意カードの除外判定", () => {
  assert(
    e.matchesCondition(
      { name: "青眼の白龍" },
      {
        categories: ["monster"],
        attributes: ["炎属性"],
        excludeAttributes: true,
      },
    ),
  );
  assert(
    !e.matchesCondition({ name: "青眼の白龍" }, { categories: ["spell"] }),
  );
});

test("召喚成功時効果の処理を順に実行する", () => {
  const r = {
    ...sample,
    steps: [
      {
        id: "summon",
        type: "normal",
        source: "hand",
        target: "h1",
        dest: "monster",
        onSummon: {
          id: "trigger",
          type: "effect",
          target: "h1",
          source: "monster",
          parts: [
            {
              id: "draw",
              type: "draw",
              unknownDraw: true,
              source: "deck",
              dest: "hand",
            },
          ],
        },
      },
    ],
  };
  const p = e.compileRoute(r);
  assert(p.frames.at(-1).cards.some((c) => c.zone === "hand" && c.any));
  assert.equal(p.frames.at(-1).effectSource.id, "h1");
});
test("ペンデュラムの複数カードを別々の配置に保持する", () => {
  const r = {
    ...sample,
    hand: [
      { id: "a", name: "クリボー" },
      { id: "b", name: "青眼の白龍" },
    ],
    steps: [
      {
        id: "p",
        type: "pendulum",
        summons: [
          {
            id: "pa",
            type: "special",
            target: "a",
            source: "hand",
            dest: "monster",
            slot: 2,
          },
          {
            id: "pb",
            type: "special",
            target: "b",
            source: "hand",
            dest: "monster",
            slot: 4,
          },
        ],
      },
    ],
  };
  const p = e.compileRoute(r);
  assert.deepEqual(
    Array.from(p.frames.at(-1).cards, (c) => c.slot),
    [2, 4],
  );
});
test("レベル変更とチューナー扱いを盤面へ反映", () => {
  const r = {
    ...sample,
    steps: [
      {
        id: "n",
        type: "normal",
        target: "h1",
        source: "hand",
        dest: "monster",
      },
      {
        id: "lv",
        type: "level",
        targetIds: ["h1"],
        source: "field",
        mode: "set",
        value: 3,
      },
      {
        id: "t",
        type: "tuner",
        targetIds: ["h1"],
        source: "field",
        value: "yes",
      },
    ],
  };
  const c = e.compileRoute(r).frames.at(-1).cards[0];
  assert.equal(c.value, 3);
  assert.equal(c.tuner, true);
});
test("切り出したパーツを同じ開始条件の展開へ挿入できる", () => {
  const r = {
    ...sample,
    steps: [
      {
        id: "s",
        type: "normal",
        target: "h1",
        source: "hand",
        dest: "monster",
      },
    ],
  };
  const part = e.extractPart(r, 1, 1, "通常召喚のパーツ", "");
  const choices = e.partSuggestions(sample, 0, [
    { id: "p", title: "パーツ", route: part },
  ]);
  assert.equal(choices[0].ready, true);
  const inserted = e.insertPart(
    sample,
    0,
    part,
    choices[0].bindings,
    "web",
    true,
  );
  assert.equal(e.compileRoute(inserted).frames.at(-1).cards[0].zone, "monster");
});
