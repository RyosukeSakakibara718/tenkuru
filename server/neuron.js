import { parseHTML } from "linkedom";
import { normalizeNeuronURL } from "../src/neuron-url.js";

const origins = new Set([
  "https://ryosukesakakibara718.github.io",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:4173",
]);
const text = (node) => node?.textContent?.replace(/\s+/g, " ").trim() || "";
export function parseNeuronDeck(html, sourceURL) {
  const { document } = parseHTML(html);
  const title = text(document.querySelector("#broad_title h1"));
  if (!title || !document.querySelector("#deck_text #text_main"))
    throw Error(
      "公開デッキを取得できませんでした。公開設定と共有URLを確認してください。",
    );
  const cards = { deck: [], extra: [], side: [] };
  const tables = {
    deck: ["monster_list", "spell_list", "trap_list"],
    extra: ["extra_list"],
    side: ["side_list"],
  };
  for (const [zone, ids] of Object.entries(tables)) {
    for (const id of ids) {
      for (const row of document.querySelectorAll(`#deck_text #${id} tr`)) {
        const nameNode = row.querySelector("td.card_name");
        if (!nameNode) continue;
        const name = text(nameNode.querySelector(".icon > span"));
        const countText = text(row.querySelector("td.num"));
        const count = Number(countText);
        if (
          !name ||
          name.length > 200 ||
          !/^\d+$/.test(countText) ||
          count < 1 ||
          count > 60
        )
          throw Error(
            "カード情報の形式を読み取れませんでした。元のデッキを確認してください。",
          );
        const existing = cards[zone].find((c) => c.name === name);
        if (existing) existing.count += count;
        else cards[zone].push({ name, count });
      }
    }
    const id = { deck: "m", extra: "e", side: "s" }[zone];
    const reported = text(document.querySelector(`#num_total_${id} > span`));
    const actual = cards[zone].reduce((sum, c) => sum + c.count, 0);
    if (!/^\d+$/.test(reported) || Number(reported) !== actual || actual > 100)
      throw Error(
        "元のデッキと取得した枚数が一致しません。時間をおいて再度お試しください。",
      );
  }
  if (!Object.values(cards).flat().length)
    throw Error("このデッキにはカードが登録されていません。");
  const canonical = new URL(normalizeNeuronURL(sourceURL));
  let deckCode = canonical.searchParams.get("deck_code");
  if (!deckCode) {
    try {
      const pageURL = new URL(
        normalizeNeuronURL(
          document
            .querySelector('meta[property="og:url"]')
            ?.getAttribute("content"),
        ),
      );
      if (
        ["cgid", "dno"].every(
          (key) =>
            pageURL.searchParams.get(key) === canonical.searchParams.get(key),
        )
      )
        deckCode = pageURL.searchParams.get("deck_code");
    } catch {
      /* Metadata is optional; never follow a URL supplied by the page. */
    }
  }
  return {
    title: title.slice(0, 120),
    cards,
    source: {
      kind: "neuron",
      url: canonical.href,
      ...(deckCode ? { deckCode } : {}),
    },
  };
}

async function boundedText(response, limit) {
  if (Number(response.headers.get("content-length")) > limit)
    throw Error("too_large");
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let size = 0,
    result = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw Error("too_large");
    }
    result += decoder.decode(value, { stream: true });
  }
  return result + decoder.decode();
}

export function createNeuronHandler(fetcher = fetch) {
  const cache = new Map(),
    attempts = new Map();
  let active = 0;
  return async (request) => {
    const origin = request.headers.get("origin");
    const reply = (status, body) =>
      new Response(JSON.stringify(body), {
        status,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
          Vary: "Origin",
          "Access-Control-Allow-Origin": origins.has(origin)
            ? origin
            : "https://ryosukesakakibara718.github.io",
          "Access-Control-Allow-Headers":
            "content-type, authorization, apikey, x-client-info",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
        },
      });
    if (origin !== null && !origins.has(origin))
      return reply(403, { error: "このページからは読み込めません。" });
    if (request.method === "OPTIONS") return reply(200, {});
    if (request.method !== "POST")
      return reply(405, { error: "対応していないリクエストです。" });
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      return reply(415, { error: "URLを確認してください。" });
    let url;
    try {
      const body = JSON.parse(await boundedText(request, 4000));
      url = normalizeNeuronURL(body?.url);
    } catch (e) {
      return reply(400, {
        error:
          e.message === "too_large"
            ? "URLが長すぎます。"
            : e instanceof SyntaxError
              ? "URLを確認してください。"
              : e.message,
      });
    }
    const now = Date.now();
    for (const [key, value] of attempts)
      if (value.until < now) attempts.delete(key);
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    const attempt = attempts.get(ip) || { count: 0, until: now + 60000 };
    if (attempt.count >= 12 || attempts.size > 2000)
      return reply(429, {
        error: "読み込みが集中しています。1分ほど待って再度お試しください。",
      });
    attempt.count++;
    attempts.set(ip, attempt);
    const saved = cache.get(url);
    if (saved?.until > now) return reply(200, { recipe: saved.recipe });
    if (active >= 4)
      return reply(429, {
        error: "読み込みが集中しています。少し待って再度お試しください。",
      });
    active++;
    try {
      const response = await fetcher(url, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(12000),
        headers: {
          Accept: "text/html",
          "Accept-Language": "ja",
          "User-Agent": "Tenkuru/1.0 (public deck import)",
        },
      });
      if (
        !response.ok ||
        !response.headers.get("content-type")?.includes("text/html")
      )
        return reply(422, {
          error:
            "公開デッキを取得できませんでした。公開設定と共有URLを確認してください。",
        });
      const recipe = parseNeuronDeck(await boundedText(response, 2000000), url);
      if (cache.size >= 100) cache.delete(cache.keys().next().value);
      cache.set(url, { recipe, until: now + 60000 });
      return reply(200, { recipe });
    } catch (e) {
      if (/公開デッキ|カード情報|元のデッキ|登録されていません/.test(e.message))
        return reply(422, { error: e.message });
      return reply(503, {
        error:
          "ニューロンに接続できませんでした。少し待って再度お試しください。",
      });
    } finally {
      active--;
    }
  };
}
