export const shareHome = "https://ryosukesakakibara718.github.io/tenkuru/";
const project = "https://rkqylpefkzdzrvhkutny.supabase.co";
const key = "sb_publishable_8i8D_yzFA8N2Rnu8dwl3wQ_o5bjAmmb";
export function sharedToken(value) {
  try {
    const u = new URL(String(value).trim());
    return u.protocol === "https:" &&
      u.hostname === "ryosukesakakibara718.github.io" &&
      ["/tenkuru/", "/tenkuru"].includes(u.pathname) &&
      !u.username &&
      !u.password &&
      !u.port &&
      /^[A-Za-z0-9_-]{16}$/.test(u.hash.slice(1))
      ? u.hash.slice(1)
      : null;
  } catch {
    return null;
  }
}
export function validateShared(value) {
  const d = value?.data;
  if (
    !["deck", "route", "part"].includes(value?.kind) ||
    !d ||
    typeof d !== "object" ||
    Array.isArray(d) ||
    typeof d.title !== "string" ||
    !d.title.trim() ||
    d.title.length > 200 ||
    (value.kind === "deck"
      ? !d.cards || typeof d.cards !== "object" || Array.isArray(d.cards)
      : !Array.isArray(d.hand) || !Array.isArray(d.steps))
  )
    throw Error("共有リンクが見つからないか、内容を読み込めませんでした。");
  if (new TextEncoder().encode(JSON.stringify(value)).length > 524288)
    throw Error("共有する内容が大きすぎます。範囲を分けて共有してください。");
  return value;
}
async function request(path, body) {
  let response;
  try {
    response = await fetch(`${project}/${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw Error("接続できません。通信状態を確認して再度お試しください。");
  }
  const text = await response.text();
  if (text.length > 600000) throw Error("共有データが大きすぎます。");
  const result = JSON.parse(text);
  if (!response.ok)
    throw Error(
      result.error ||
        "共有リンクを読み込めませんでした。時間をおいて再度お試しください。",
    );
  return result;
}
export async function readSharedLink(value) {
  const token = sharedToken(value);
  if (!token) throw Error("テンクルの共有リンクを貼り付けてください。");
  return validateShared(
    await request("rest/v1/rpc/tenkuru_shared_link", { p_token: token }),
  );
}
export async function createSharedLink(kind, data) {
  const value = validateShared({ kind, data });
  const result = await request("functions/v1/share-link", value);
  if (!sharedToken(result.url))
    throw Error("共有リンクを作成できませんでした。");
  return result.url;
}
