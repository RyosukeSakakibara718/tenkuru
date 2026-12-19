import test from "node:test";
import assert from "node:assert/strict";
import { normalizeNeuronURL, neuronSource } from "../src/neuron-url.js";
import { parseNeuronDeck, createNeuronHandler } from "../server/neuron.js";
import { neuronLibrary } from "../src/neuron-import.js";
import { parseImport } from "../src/model.js";
const url =
  "https://www.db.yugioh-card.com/yugiohdb/member_deck.action?cgid=abcdef0123456789abcdef0123456789&dno=7";
const row = (name, count) =>
  `<tr><td class="row_num">1</td><td class="card_name"><div class="icon"><span>${name}</span><span class="limit">制限</span></div><input value="not-a-card-name"></td><td class="num"><span>${count}</span></td></tr>`;
const fixture = `<header id="broad_title"><h1>確認 &amp; テスト<br></h1></header><a id="num_total_m"><span>4</span></a><a id="num_total_e"><span>1</span></a><a id="num_total_s"><span>2</span></a><div id="deck_text"><div id="text_main"><table id="monster_list">${row("モンスターＡ", 3)}</table><table id="spell_list">${row("魔法", 1)}</table><table id="trap_list"></table></div><table id="extra_list">${row("ＥＸ", 1)}</table><table id="side_list">${row("モンスターＡ", 2)}</table></div><div id="deck_image">${row("重複表示", 99)}</div>`;
const request = (urlValue = url, options = {}) =>
  new Request("https://example.test/neuron-import", {
    method: "POST",
    headers: {
      origin: "https://ryosukesakakibara718.github.io",
      "content-type": "application/json",
      ...options.headers,
    },
    body: options.body || JSON.stringify({ url: urlValue }),
  });

test("ニューロンURLを日本語・読み取り専用の共有URLへ正規化", () => {
  const clean = new URL(
    normalizeNeuronURL(url + "&ope=7&ytkn=do-not-forward&request_locale=en"),
  );
  assert.equal(clean.searchParams.get("request_locale"), "ja");
  assert.equal(clean.searchParams.has("ytkn"), false);
  assert.equal(clean.searchParams.has("ope"), false);
});
test("外部ホスト、ポート、認証情報、別エンドポイントを取得しない", () => {
  for (const value of [
    "https://127.0.0.1/",
    url.replace(".com/", ".com.evil/"),
    url.replace("https://", "https://user:password@"),
    url.replace(".com/", ".com:444/"),
    url.replace("member_deck.action", "card_search.action"),
    url.replace("dno=7", "dno=0"),
  ])
    assert.throws(() => normalizeNeuronURL(value));
});
test("3つの場所と枚数・HTML実体参照を保持し、画像表示の重複を数えない", () => {
  const recipe = parseNeuronDeck(fixture, url);
  assert.equal(recipe.title, "確認 & テスト");
  assert.deepEqual(recipe.cards, {
    deck: [
      { name: "モンスターＡ", count: 3 },
      { name: "魔法", count: 1 },
    ],
    extra: [{ name: "ＥＸ", count: 1 }],
    side: [{ name: "モンスターＡ", count: 2 }],
  });
});
test("取得漏れ・不正な枚数・非公開画面は空のデッキとして保存しない", () => {
  assert.throws(
    () =>
      parseNeuronDeck(
        fixture.replace("<span>4</span>", "<span>40</span>"),
        url,
      ),
    /一致/,
  );
  assert.throws(
    () =>
      parseNeuronDeck(fixture.replace("<span>3</span>", "<span>0</span>"), url),
    /形式/,
  );
  assert.throws(() => parseNeuronDeck("<h1>ログイン</h1>", url), /公開/);
});
test("カタログ表記に合わせ、未登録の新カードも名前と枚数を残す", () => {
  const result = neuronLibrary(parseNeuronDeck(fixture, url), [
    { name: "モンスターA" },
  ]);
  assert.equal(result.library.decks[0].visibility, "private");
  assert.equal(
    result.library.decks[0].recipe.cards.deck[0].name,
    "モンスターA",
  );
  assert.equal(result.library.decks[0].recipe.cards.extra[0].count, 1);
  assert.deepEqual(result.unknown, ["魔法", "ＥＸ"]);
});
test("不明なURLをカード名として登録しない", () => {
  assert.throws(() => parseImport("https://example.com/unknown"), /URL/);
});
test("APIは公開ページを1回だけ取得し、短期キャッシュを使用", async () => {
  let calls = 0;
  const handler = createNeuronHandler(async (target, options) => {
    calls++;
    assert.equal(target, normalizeNeuronURL(url));
    assert.equal(options.redirect, "manual");
    return new Response(fixture, { headers: { "content-type": "text/html" } });
  });
  for (let i = 0; i < 2; i++) {
    const response = await handler(request());
    assert.equal(response.status, 200);
    assert.equal((await response.json()).recipe.cards.extra[0].count, 1);
  }
  assert.equal(calls, 1);
});
test("APIは不正URL・Origin・大きすぎる入力をネットワーク前に拒否", async () => {
  const handler = createNeuronHandler(() => {
    throw Error("must not fetch");
  });
  assert.equal((await handler(request("http://127.0.0.1/"))).status, 400);
  assert.equal(
    (await handler(request(url, { headers: { origin: "https://evil.test" } })))
      .status,
    403,
  );
  assert.equal(
    (await handler(request(url, { body: " ".repeat(4001) }))).status,
    400,
  );
});
test("APIはリダイレクト先や認証画面を追跡しない", async () => {
  const redirect = createNeuronHandler(
    async () =>
      new Response(null, {
        status: 302,
        headers: { location: "http://127.0.0.1/" },
      }),
  );
  assert.equal((await redirect(request())).status, 422);
  const login = createNeuronHandler(
    async () =>
      new Response("<h1>ログイン</h1>", {
        headers: { "content-type": "text/html" },
      }),
  );
  assert.equal((await login(request())).status, 422);
});
test("大量の連続取得を制限する", async () => {
  const handler = createNeuronHandler(
    async () =>
      new Response(fixture, { headers: { "content-type": "text/html" } }),
  );
  for (let i = 0; i < 12; i++)
    assert.equal((await handler(request())).status, 200);
  assert.equal((await handler(request())).status, 429);
});

test("iOSのOriginなしの取得にも対応し、JWTゲートウェイを維持", async () => {
  const handler = createNeuronHandler(
    async () =>
      new Response(fixture, { headers: { "content-type": "text/html" } }),
  );
  const native = request();
  native.headers.delete("origin");
  assert.equal((await handler(native)).status, 200);
});

test("デッキコードが必要な共有URLではdeck_codeを残し、セッション情報は送らない", () => {
  const url = normalizeNeuronURL(
    "https://www.db.yugioh-card.com/yugiohdb/member_deck.action?ope=1&wname=MemberDeck&ytkn=ignored-session&cgid=d5d085c68f4a02867bfbf6306eb5afa9&dno=1171&request_locale=ja&deck_code=1t1d2t2",
  );
  assert.equal(
    url,
    "https://www.db.yugioh-card.com/yugiohdb/member_deck.action?cgid=d5d085c68f4a02867bfbf6306eb5afa9&dno=1171&request_locale=ja&deck_code=1t1d2t2",
  );
  assert.throws(() => normalizeNeuronURL(url.replace("1t1d2t2", "bad%20code")));
});

test("URLとページのデッキコードを保存し、旧データでもコピーと元ページのリンクを出せる", () => {
  const direct = parseNeuronDeck(fixture, url + "&deck_code=1t1d2t2");
  assert.equal(direct.source.deckCode, "1t1d2t2");
  const fromPage = parseNeuronDeck(
    `<meta property="og:url" content="${url}&amp;deck_code=page123">` + fixture,
    url,
  );
  assert.equal(fromPage.source.deckCode, "page123");
  const imported = neuronLibrary(fromPage, []).library.decks[0];
  assert.equal(imported.recipe.source.deckCode, "page123");
  assert.equal(
    new URL(imported.recipe.source.url).searchParams.get("deck_code"),
    "page123",
  );
  assert.equal(
    neuronSource({ source: { kind: "neuron", url: url + "&deck_code=old123" } })
      .deckCode,
    "old123",
  );
  assert.equal(
    neuronSource({ source: { kind: "neuron", url: "https://evil.test/" } }),
    null,
  );
  assert.equal(neuronSource({ source: { kind: "other", url } }), null);
});
test("別のデッキのページ情報からコードを採用しない", () => {
  const recipe = parseNeuronDeck(
    `<meta property="og:url" content="${url.replace("dno=7", "dno=9")}&amp;deck_code=other">` +
      fixture,
    url,
  );
  assert.equal(recipe.source.deckCode, undefined);
});
