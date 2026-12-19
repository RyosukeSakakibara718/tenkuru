import { createClient } from "@supabase/supabase-js";
export const cloud = createClient(
  "https://rkqylpefkzdzrvhkutny.supabase.co",
  "sb_publishable_8i8D_yzFA8N2Rnu8dwl3wQ_o5bjAmmb",
  {
    auth: {
      flowType: "pkce",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
);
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
