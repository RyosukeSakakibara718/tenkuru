import { createClient } from "@supabase/supabase-js";
const projectURL = "https://rkqylpefkzdzrvhkutny.supabase.co";
const publicKey = "sb_publishable_8i8D_yzFA8N2Rnu8dwl3wQ_o5bjAmmb";
export const cloud = createClient(projectURL, publicKey, {
  auth: {
    flowType: "pkce",
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
export async function fetchNeuronDeck(url) {
  let response;
  try {
    response = await fetch(`${projectURL}/functions/v1/neuron-import`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: publicKey,
        Authorization: `Bearer ${publicKey}`,
      },
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(18000),
    });
  } catch {
    throw Error(
      "デッキに接続できませんでした。通信状態を確認して再度お試しください。",
    );
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.recipe)
    throw Error(
      data.error ||
        "デッキを読み込めませんでした。少し待って再度お試しください。",
    );
  return data.recipe;
}
export async function rpc(name, args) {
  const { data, error } = await cloud.rpc(name, args);
  if (error) throw error;
  return data;
}
export async function discover(
  kind,
  search = "",
  offset = 0,
  themes = [],
  sort = "new",
) {
  return rpc("tenkai_discover", {
    filter_kind: kind,
    search_text: search,
    page_offset: offset,
    theme_ids: themes,
    match_all: false,
    sort_order: sort,
  });
}
export const publicDetail = (post) =>
  rpc("tenkai_public_detail", { post_id: post.id, post_kind: post.kind });
export async function activity(post, activity) {
  let guest = localStorage.getItem("tenkuru-visitor");
  if (!guest) {
    guest = crypto.randomUUID();
    localStorage.setItem("tenkuru-visitor", guest);
  }
  try {
    await rpc("tenkai_post_activity", {
      post_id: post.id,
      post_kind: post.kind,
      activity,
      guest_id: guest,
    });
  } catch {}
}
export const errorText = (e) =>
  e?.message?.includes("LIBRARY_CONFLICT")
    ? "別の端末の変更を読み込んでいます。"
    : /fetch|network|Failed to/i.test(e?.message || "")
      ? "接続できません。変更はこのブラウザに保存され、接続後に同期します。"
      : e?.message || "処理を完了できませんでした。";
