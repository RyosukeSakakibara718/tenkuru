import test from "node:test";
import assert from "node:assert/strict";
import {
  mergeLibraries,
  emptyLibrary,
  newDeck,
  newRoute,
  clone,
  parseImport,
  total,
  sameLibrary,
} from "../src/model.js";
const base = () => {
  const d = newDeck("テスト");
  return { ...emptyLibrary(), revision: 4, decks: [d], routes: [newRoute(d)] };
};
test("未知の同期元から読み込んでも既存データを削除しない", async () => {
  const r = base(),
    m = await mergeLibraries(emptyLibrary(), r);
  assert.equal(m.routes.length, 1);
  assert.equal(m.decks.length, 1);
});
test("ローカルとクラウドの新規レコードを両方残す", async () => {
  const r = base(),
    l = base(),
    m = await mergeLibraries(l, r);
  assert.equal(m.decks.length, 2);
  assert.equal(m.routes.length, 2);
});
test("他端末の更新だけなら更新内容を採用", async () => {
  const b = base(),
    l = clone(b),
    r = clone(b);
  r.routes[0].title = "更新";
  const m = await mergeLibraries(l, r, b);
  assert.equal(m.routes[0].title, "更新");
  assert.equal(m.routes.length, 1);
});
test("同じレコードの同時編集は両方保持・コピーは非公開", async () => {
  const b = base(),
    l = clone(b),
    r = clone(b);
  l.routes[0].title = "Web変更";
  r.routes[0].title = "iOS変更";
  r.routes[0].visibility = "public";
  const m = await mergeLibraries(l, r, b);
  assert.equal(m.routes.length, 2);
  assert.equal(m.routes[0].visibility, "public");
  assert.equal(m.routes[1].visibility, "private");
  const again = await mergeLibraries(l, r, b);
  assert.equal(m.routes[1].id, again.routes[1].id);
});
test("削除対編集の競合では編集を保持", async () => {
  const b = base(),
    l = clone(b),
    r = clone(b);
  l.routes = [];
  r.routes[0].title = "新規の編集";
  const m = await mergeLibraries(l, r, b);
  assert.equal(m.routes.length, 1);
});
test("既知の基準と同じレコードだけなら明示的な削除を同期", async () => {
  const b = base(),
    l = clone(b);
  l.routes = [];
  const m = await mergeLibraries(l, b, b);
  assert.equal(m.routes.length, 0);
});
test("展開が保持されたら必要な親デッキも保持", async () => {
  const b = base(),
    l = clone(b),
    r = clone(b);
  r.decks = [];
  r.routes = [];
  l.routes[0].title = "編集中";
  const m = await mergeLibraries(l, r, b);
  assert.equal(m.decks.length, 1);
  assert.equal(m.routes.length, 1);
});
test("複製したデッキの展開は複製先へ紐づく", async () => {
  const b = base(),
    l = clone(b),
    r = clone(b);
  l.decks[0].title = "Web";
  r.decks[0].title = "iOS";
  const m = await mergeLibraries(l, r, b);
  assert.equal(m.decks.length, 2);
  assert.equal(m.routes.length, 2);
  assert.equal(m.routes[1].deck_id, m.decks[1].id);
});
test("同じコンテンツの順序差を正規化", () => {
  const a = emptyLibrary(),
    b = { routes: [], playback: null, decks: [], revision: 7 };
  assert(sameLibrary(a, b));
});
test("YDKをカード名に変換、ゾーンと枚数を保持", () => {
  const p = parseImport("#main\n123\n123\n#extra\n456\n!side\n123", [
    { number: 123, name: "モンスターA" },
    { number: 456, name: "シンクロB" },
  ]);
  assert.equal(total(p.decks[0].recipe), 2);
  assert.equal(total(p.decks[0].recipe, "extra"), 1);
  assert.equal(total(p.decks[0].recipe, "side"), 1);
});
test("未登録のYDKカード番号を黙って捨てない", () =>
  assert.throws(() => parseImport("#main\n999"), /999/));
test("共有URLの展開を読み込む", () => {
  const r = { title: "確認", hand: [], steps: [] };
  const p = parseImport(
    "https://example.com/#route=" + encodeURIComponent(JSON.stringify(r)),
  );
  assert.equal(p.routes[0].title, "確認");
});
test("読み込んだ既存形式の未知フィールドも保持", () => {
  const l = base();
  l.routes[0].definition.future = { v: 7 };
  assert.equal(parseImport(JSON.stringify(l)).routes[0].definition.future.v, 7);
});
