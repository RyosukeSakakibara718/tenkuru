import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
} from "react";
import { cloud, rpc, errorText } from "./cloud";
import { read, write, backup } from "./storage";
import { emptyLibrary, mergeLibraries, sameLibrary, clone } from "./model";
import { serializeLibrary } from "./transactions";
const Context = createContext(null);
export const useStore = () => useContext(Context);
export function StoreProvider({ children }) {
  const [state, setState] = useState({
    ready: false,
    owner: "guest",
    library: emptyLibrary(),
    base: null,
    dirty: false,
    generation: 0,
  });
  const ref = useRef(state),
    [session, setSession] = useState(null),
    [status, setStatus] = useState("local"),
    [error, setError] = useState("");
  const busy = useRef(false),
    loadVersion = useRef(0),
    syncRef = useRef(() => {}),
    channel = useRef(null);
  const apply = useCallback((next) => {
    ref.current = next;
    setState(next);
  }, []);
  const persist = useCallback(async (next) => {
    await write("library:" + next.owner, next);
    channel.current?.postMessage(next.owner);
  }, []);
  const latest = useCallback(async (owner) => {
    if (ref.current.owner !== owner)
      throw Error(
        "アカウントが切り替わりました。編集内容は下書きから開き直してください。",
      );
    const saved = await read("library:" + owner);
    return saved && saved.generation > ref.current.generation
      ? saved
      : ref.current;
  }, []);
  useEffect(() => {
    if (!globalThis.BroadcastChannel) return;
    channel.current = new BroadcastChannel("tenkuru-library");
    channel.current.onmessage = async ({ data }) => {
      if (data !== ref.current.owner || busy.current) return;
      const saved = await read("library:" + data);
      if (
        data === ref.current.owner &&
        saved?.generation > ref.current.generation
      )
        apply(saved);
    };
    return () => channel.current.close();
  }, [apply]);
  useEffect(() => {
    let mounted = true;
    async function select(s) {
      const owner = s?.user?.id || "guest";
      setSession(s);
      if (ref.current.ready && ref.current.owner === owner) return;
      const version = ++loadVersion.current;
      setStatus(s ? "syncing" : "local");
      try {
        const cached = await read("library:" + owner);
        if (!mounted || version !== loadVersion.current) return;
        apply(
          cached
            ? { ...cached, owner, ready: true }
            : {
                ready: true,
                owner,
                library: emptyLibrary(),
                base: null,
                dirty: false,
                generation: 0,
              },
        );
        if (s) setTimeout(() => syncRef.current(), 0);
      } catch {
        setError(
          "ブラウザへの保存を開始できません。空き容量やブラウザの設定を確認してください。",
        );
      }
    }
    cloud.auth.getSession().then(({ data }) => select(data.session));
    const { data } = cloud.auth.onAuthStateChange((event, s) => {
      if (event !== "TOKEN_REFRESHED") setTimeout(() => select(s), 0);
      else setSession(s);
    });
    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, [apply]);
  const update = useCallback(
    async (change) => {
      const owner = ref.current.owner;
      return serializeLibrary(owner, async () => {
        const current = await latest(owner);
        const library =
          typeof change === "function"
            ? await change(clone(current.library), owner)
            : clone(change);
        const next = {
          ...current,
          library,
          dirty: true,
          generation: current.generation + 1,
        };
        await persist(next);
        if (ref.current.owner === owner) {
          apply(next);
          setError("");
          if (owner !== "guest") setStatus("pending");
        }
      });
    },
    [apply, persist, latest],
  );
  const sync = useCallback(async () => {
    const owner = ref.current.owner;
    if (!ref.current.ready || owner === "guest" || busy.current) return;
    busy.current = true;
    setStatus("syncing");
    try {
      await serializeLibrary(owner, async () => {
        for (let attempt = 0; attempt < 3; attempt++) {
          const before = await latest(owner),
            remote = await rpc("tenkai_library_read");
          if (ref.current.owner !== owner) return;
          const merged = await mergeLibraries(
            before.library,
            remote,
            before.base,
          );
          if (!sameLibrary(merged, remote)) {
            await backup(owner, before.library);
            try {
              await rpc("tenkai_library_save", {
                expected_revision: remote.revision,
                payload: merged,
              });
            } catch (e) {
              if (e.code === "40001") continue;
              throw e;
            }
          }
          const saved = await rpc("tenkai_library_read");
          const next = {
            ...before,
            library: saved,
            base: saved,
            dirty: false,
            generation: before.generation + 1,
          };
          await persist(next);
          if (ref.current.owner === owner) {
            apply(next);
            setError("");
            setStatus("synced");
          }
          return;
        }
        setStatus("pending");
      });
    } catch (e) {
      if (ref.current.owner === owner) {
        setStatus("offline");
        setError(errorText(e));
      }
    } finally {
      busy.current = false;
    }
  }, [apply, persist, latest]);
  syncRef.current = sync;
  useEffect(() => {
    if (state.ready && state.dirty && state.owner !== "guest") {
      const t = setTimeout(sync, 1000);
      return () => clearTimeout(t);
    }
  }, [state.generation, state.dirty, state.ready, state.owner, sync]);
  useEffect(() => {
    const online = () => syncRef.current(),
      visibility = () => {
        if (document.visibilityState === "visible") online();
      };
    window.addEventListener("online", online);
    document.addEventListener("visibilitychange", visibility);
    const timer = setInterval(online, 30000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", online);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  const saveRecord = async (kind, record, baseline) =>
    update(async (l) => {
      const key = kind === "deck" ? "decks" : "routes",
        edited = clone(l);
      const index = edited[key].findIndex((r) => r.id === record.id);
      if (index < 0) edited[key].unshift(clone(record));
      else edited[key][index] = clone(record);
      if (!baseline || index < 0) return edited;
      const base = clone(l);
      base[key][index] = clone(baseline);
      return mergeLibraries(edited, l, base);
    });
  const remove = async (kind, id) =>
    update(async (l, owner) => {
      await backup(owner, l);
      if (kind === "deck") {
        l.routes = l.routes.map((r) =>
          r.deck_id === id
            ? {
                ...r,
                deck_id: null,
                definition: {
                  ...r.definition,
                  importedDeck: l.decks.find((d) => d.id === id)?.recipe,
                },
              }
            : r,
        );
        l.decks = l.decks.filter((d) => d.id !== id);
      } else {
        l.routes = l.routes.filter((r) => r.id !== id);
        if (l.playback?.route_id === id) l.playback = null;
      }
      return l;
    });
  const visibility = async (kind, id, value) => {
    const owner = ref.current.owner;
    if (owner === "guest") throw Error("公開にはログインが必要です。");
    await sync();
    await serializeLibrary(owner, async () => {
      const current = await latest(owner);
      if (current.dirty)
        throw Error("接続を確認してから、もう一度お試しください。");
      await rpc("tenkai_set_visibility", {
        kind: kind === "deck" ? "deck" : "route",
        content_id: id,
        desired: value,
        expected_revision: current.library.revision,
      });
    });
    await sync();
  };
  const importGuest = async () => {
    const guest = await read("library:guest");
    if (guest) await update((l) => mergeLibraries(guest.library, l));
    await sync();
  };
  return (
    <Context.Provider
      value={{
        ...state,
        session,
        status,
        error,
        update,
        saveRecord,
        remove,
        visibility,
        sync,
        importGuest,
        setError,
      }}
    >
      {children}
    </Context.Provider>
  );
}
