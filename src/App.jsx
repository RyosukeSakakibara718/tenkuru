import React, { useEffect, useMemo, useState } from "react";
import {
  Layers,
  Globe2,
  UserRound,
  Plus,
  Search,
  ChevronRight,
  Play,
  Edit3,
  Upload,
  Download,
  Cloud,
  CloudOff,
  ArrowLeft,
  Lock,
  Eye,
  Bookmark,
  MoreHorizontal,
  Trash2,
  Copy,
  Check,
  Image,
  Scissors,
  LogOut,
  Settings2,
  BookOpen,
  ArrowUpRight,
  ExternalLink,
  RefreshCw,
  Mail,
  ChevronDown,
  RotateCcw,
} from "lucide-react";
import {
  Button,
  IconButton,
  Section,
  Segments,
  Empty,
  Modal,
  Field,
  ErrorLine,
  CardButton,
  CardArt,
  Board,
  CardPicker,
  useCatalog,
} from "./ui";
import { useStore } from "./store";
import {
  uid,
  clone,
  total,
  newDeck,
  newRoute,
  expanded,
  normalize,
  routeWithDeck,
  parseImport,
  mergeLibraries,
  emptyLibrary,
} from "./model";
import { engine, preview, coverNames, searchCards } from "./catalog";
import { DeckEditor } from "./DeckEditor";
import { RouteEditor } from "./RouteEditor";
import { Playback } from "./Playback";
import { read, write, download } from "./storage";
import {
  cloud,
  rpc,
  discover,
  publicDetail,
  activity,
  errorText,
} from "./cloud";
const kinds = [
  ["deck", "デッキ"],
  ["route", "展開"],
  ["part", "パーツ"],
];
const tabNames = {
  library: "ライブラリ",
  discover: "みんなの投稿",
  me: "マイページ",
};
function Cover({ names = [], kind = "deck" }) {
  return (
    <div className={`cover cover-${kind}`}>
      {names.length ? (
        names.slice(0, 3).map((name, i) => (
          <span key={i} className={`cover-card cover-${i}`}>
            <CardArt card={{ name }} />
          </span>
        ))
      ) : (
        <Layers size={45} />
      )}
      <span className="cover-shine" />
    </div>
  );
}
function Avatar({ value, name }) {
  return (
    <span className="avatar">
      {value?.startsWith("https://") ? (
        <img src={value} alt="" loading="lazy" />
      ) : value?.startsWith("emoji:") ? (
        value.slice(6)
      ) : (
        <UserRound size={18} />
      )}
    </span>
  );
}
export default function App() {
  const store = useStore(),
    catalog = useCatalog(),
    [tab, setTab] = useState(() =>
      ["library", "discover", "me"].includes(location.hash.slice(1))
        ? location.hash.slice(1)
        : "library",
    ),
    [deckID, setDeckID] = useState(null),
    [editingDeck, setEditingDeck] = useState(null),
    [editingRoute, setEditingRoute] = useState(null),
    [playing, setPlaying] = useState(null),
    [importing, setImporting] = useState(false),
    [create, setCreate] = useState(false),
    [login, setLogin] = useState(false),
    [publishing, setPublishing] = useState(null),
    [publicPost, setPublicPost] = useState(null),
    [toast, setToast] = useState(""),
    [revision, setRevision] = useState(0),
    [menu, setMenu] = useState(null);
  const notify = (t) => {
    setToast(t);
    setTimeout(() => setToast(""), 4000);
  };
  const navigate = (t) => {
    setTab(t);
    setDeckID(null);
    location.hash = t;
  };
  useEffect(() => {
    const go = () => {
      const next = location.hash.slice(1);
      if (tabNames[next]) {
        setTab(next);
        setDeckID(null);
      }
    };
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);
  const play = (record, temporary = false) => setPlaying({ record, temporary });
  const editRoute = async (record) => {
    const drafts = await read("drafts:" + store.owner, {});
    setEditingRoute(drafts[record.id]?.record || record);
  };
  const createRoute = (deck = null) => {
    setEditingRoute(newRoute(deck));
    setCreate(false);
  };
  const selectedDeck = store.library.decks.find((d) => d.id === deckID);
  async function duplicate(kind, row) {
    const r = clone(row);
    r.id = uid();
    r.title += "（コピー）";
    r.visibility = "private";
    await store.saveRecord(kind, r);
    notify("ライブラリにコピーしました");
  }
  function actionMenu(kind, row) {
    setMenu({ kind, row });
  }
  if (!store.ready)
    return (
      <div className="boot">
        <img src="./assets/icon.png" width="64" alt="" />
        <p>ライブラリを開いています…</p>
        {store.error && <ErrorLine>{store.error}</ErrorLine>}
      </div>
    );
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a
          href="#library"
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            navigate("library");
          }}
        >
          <img src="./assets/icon.png" alt="" />
          <span>
            TENKURU<small>テンクル</small>
          </span>
        </a>
        <nav>
          {Object.entries(tabNames).map(([key, label]) => {
            const Icon = { library: Layers, discover: Globe2, me: UserRound }[
              key
            ];
            return (
              <button
                key={key}
                className={tab === key ? "active" : ""}
                onClick={() => navigate(key)}
                aria-current={tab === key ? "page" : undefined}
              >
                <Icon size={21} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
        <Button variant="primary" icon={Plus} onClick={() => setCreate(true)}>
          新しく作る
        </Button>
        <div className="sidebar-foot">
          <p>
            デッキを組む。
            <br />
            次の一手が見つかる。
          </p>
          <a href="./contact.html">
            お問い合わせ
            <ExternalLink size={13} />
          </a>
          <a href="./about.html">テンクルについて</a>
          <a href="./privacy.html">プライバシー</a>
          <span className="web-edition">WEB EDITION</span>
        </div>
      </aside>
      <main className="main">
        <header className="app-header">
          <a className="mobile-brand" href="#library">
            <img src="./assets/icon.png" alt="" />
            <b>TENKURU</b>
          </a>
          <div className="breadcrumb-label">
            {selectedDeck ? "ライブラリ / デッキ" : tabNames[tab]}
          </div>
          <div className="header-actions">
            <span
              className={`sync-state ${store.status === "offline" ? "warn" : ""}`}
              title={store.error || ""}
            >
              {store.status === "offline" ? (
                <CloudOff size={17} />
              ) : (
                <Cloud size={17} />
              )}
              <span>
                {
                  {
                    local: "このブラウザに保存",
                    syncing: "同期中",
                    pending: "同期中",
                    synced: "同期済み",
                    offline: "接続待ち",
                  }[store.status]
                }
              </span>
            </span>
            <IconButton
              icon={UserRound}
              label="マイページ"
              onClick={() => navigate("me")}
            />
          </div>
        </header>
        {selectedDeck ? (
          <DeckDetail
            deck={selectedDeck}
            onBack={() => setDeckID(null)}
            onEdit={() => setEditingDeck(selectedDeck)}
            onNewRoute={() => createRoute(selectedDeck)}
            onPlay={play}
            onRouteEdit={editRoute}
            onMenu={actionMenu}
          />
        ) : tab === "library" ? (
          <Library
            revision={revision}
            onDeck={setDeckID}
            onNew={() => setCreate(true)}
            onImport={() => setImporting(true)}
            onPlay={play}
            onEdit={editRoute}
            onMenu={actionMenu}
          />
        ) : tab === "discover" ? (
          <Discover onOpen={setPublicPost} />
        ) : (
          <MyPage
            onLogin={() => setLogin(true)}
            onOpen={setPublicPost}
            onLocalPost={(kind, id) =>
              kind === "deck"
                ? setDeckID(id)
                : editRoute(store.library.routes.find((r) => r.id === id))
            }
            notify={notify}
          />
        )}
      </main>
      <nav className="floating-nav" aria-label="メインナビゲーション">
        {Object.entries(tabNames).map(([key, label]) => {
          const Icon = { library: Layers, discover: Globe2, me: UserRound }[
            key
          ];
          return (
            <button
              className={tab === key ? "active" : ""}
              key={key}
              onClick={() => navigate(key)}
              aria-current={tab === key ? "page" : undefined}
            >
              <Icon size={23} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {toast}
        </div>
      )}
      {create && (
        <Modal title="新しく作る" onClose={() => setCreate(false)}>
          <div className="create-choices">
            <button
              onClick={() => {
                setEditingDeck(newDeck());
                setCreate(false);
              }}
            >
              <Layers />
              <span>
                <b>デッキを作る</b>
                <small>カードを並べて、構築をまとめる。</small>
              </span>
              <ChevronRight />
            </button>
            <button onClick={() => createRoute()}>
              <BookOpen />
              <span>
                <b>展開を作る</b>
                <small>初手から最後の一手まで、盤面で記録。</small>
              </span>
              <ChevronRight />
            </button>
            <button
              onClick={() => {
                setImporting(true);
                setCreate(false);
              }}
            >
              <Upload />
              <span>
                <b>データを取り込む</b>
                <small>共有リンク・JSON・YDK・カードリスト。</small>
              </span>
              <ChevronRight />
            </button>
          </div>
        </Modal>
      )}
      {editingDeck && (
        <DeckEditor
          record={editingDeck}
          onClose={() => setEditingDeck(null)}
          onSaved={(r) => {
            setDeckID(r.id);
            navigate("library");
            setDeckID(r.id);
            notify("デッキを保存しました");
          }}
        />
      )}
      {editingRoute && (
        <RouteEditor
          record={editingRoute}
          onClose={() => {
            setEditingRoute(null);
            setRevision((v) => v + 1);
          }}
          onPlay={(r, temp) => {
            if (!temp) setEditingRoute(null);
            play(r, temp);
          }}
        />
      )}
      {playing && <Playback {...playing} onClose={() => setPlaying(null)} />}
      {importing && (
        <ImportDialog
          onClose={() => setImporting(false)}
          onDone={async (library) => {
            await store.update((current) => mergeLibraries(library, current));
            setImporting(false);
            navigate("library");
            notify("ライブラリに取り込みました");
          }}
        />
      )}
      {login && <LoginDialog onClose={() => setLogin(false)} />}
      {publishing && (
        <VisibilityDialog
          {...publishing}
          onClose={() => setPublishing(null)}
          onLogin={() => {
            setPublishing(null);
            setLogin(true);
          }}
        />
      )}
      {publicPost && (
        <PublicDetail
          post={publicPost}
          onClose={() => setPublicPost(null)}
          onPlay={play}
          onSaved={() => {
            notify("ライブラリに追加しました");
            setPublicPost(null);
            navigate("library");
          }}
        />
      )}
      {menu && (
        <Modal title={menu.row.title} onClose={() => setMenu(null)}>
          <div className="menu-list">
            <button
              onClick={() => {
                menu.kind === "deck"
                  ? setEditingDeck(menu.row)
                  : editRoute(menu.row);
                setMenu(null);
              }}
            >
              <Edit3 />
              編集
            </button>
            <button
              onClick={() => {
                setPublishing(menu);
                setMenu(null);
              }}
            >
              <Globe2 />
              公開設定
            </button>
            <button
              onClick={() => {
                duplicate(menu.kind, menu.row);
                setMenu(null);
              }}
            >
              <Copy />
              複製
            </button>
            <button
              onClick={() => {
                download(
                  menu.row.title + ".json",
                  menu.row.recipe || menu.row.definition,
                );
                setMenu(null);
              }}
            >
              <Download />
              JSONで書き出す
            </button>
            <button
              className="danger"
              onClick={async () => {
                await store.remove(menu.kind, menu.row.id);
                setMenu(null);
                notify("削除しました。マイページのバックアップから戻せます。");
              }}
            >
              <Trash2 />
              ライブラリから削除
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
function Library({
  revision,
  onDeck,
  onNew,
  onImport,
  onPlay,
  onEdit,
  onMenu,
}) {
  const { library, owner } = useStore(),
    [kind, setKind] = useState("deck"),
    [query, setQuery] = useState(""),
    [drafts, setDrafts] = useState([]);
  useEffect(() => {
    read("drafts:" + owner, {}).then((d) =>
      setDrafts(
        Object.values(d).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      ),
    );
  }, [owner, revision]);
  const list =
      kind === "deck"
        ? library.decks
        : library.routes.filter((r) =>
            kind === "part" ? !!r.definition.part : !r.definition.part,
          ),
    filtered = list.filter((r) =>
      normalize(
        r.title + " " + (r.recipe?.theme || r.definition?.theme || ""),
      ).includes(normalize(query)),
    ),
    resume = library.routes.find((r) => r.id === library.playback?.route_id);
  return (
    <div className="page library-page">
      <div className="page-title">
        <div>
          <p className="eyebrow">YOUR PLAYBOOK</p>
          <h1>ライブラリ</h1>
          <p>アイデアを、次の一手に。</p>
        </div>
        <div className="desktop-actions">
          <Button icon={Upload} variant="outline" onClick={onImport}>
            取り込む
          </Button>
          <Button icon={Plus} variant="primary" onClick={onNew}>
            新しく作る
          </Button>
        </div>
      </div>
      {(resume || drafts.length > 0) && (
        <div className="continue-grid">
          {resume && (
            <button className="resume-card" onClick={() => onPlay(resume)}>
              <div>
                <small>前回の続き</small>
                <h2>{resume.title}</h2>
                <span>
                  <Play size={16} />
                  再生する
                </span>
              </div>
              <div className="resume-art">
                <Cover names={coverNames(resume)} kind="route" />
              </div>
            </button>
          )}
          {drafts.slice(0, 2).map((d) => (
            <button
              key={d.record.id}
              className="draft-card"
              onClick={() => onEdit(d.record)}
            >
              <Edit3 size={23} />
              <div>
                <small>編集中の下書き</small>
                <b>{d.record.title}</b>
                <span>
                  {d.record.definition.steps?.length || 0}手順 ·{" "}
                  {new Date(d.updatedAt).toLocaleDateString("ja-JP")}
                </span>
              </div>
              <ChevronRight size={19} />
            </button>
          ))}
        </div>
      )}
      <div className="library-tools">
        <Segments items={kinds} value={kind} onChange={setKind} />
        <div className="search">
          <Search size={19} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="名前・テーマで検索"
            aria-label="ライブラリを検索"
          />
        </div>
        <span className="result-count">{filtered.length}件</span>
      </div>
      <div className="mobile-actions button-row">
        <Button icon={Plus} variant="primary" onClick={onNew}>
          新しく作る
        </Button>
        <Button icon={Upload} variant="outline" onClick={onImport}>
          取り込む
        </Button>
      </div>
      {filtered.length ? (
        <div className={kind === "deck" ? "library-grid" : "route-card-grid"}>
          {filtered.map((row) =>
            kind === "deck" ? (
              <article className="library-card" key={row.id}>
                <button
                  className="library-card-main"
                  onClick={() => onDeck(row.id)}
                >
                  <Cover names={coverNames(row)} />
                  <div>
                    <h3>{row.title}</h3>
                    <p>
                      メイン {total(row.recipe)}{" "}
                      <span> / EX {total(row.recipe, "extra")}</span>
                    </p>
                    <small>
                      {
                        library.routes.filter((r) => r.deck_id === row.id)
                          .length
                      }
                      件の展開{" "}
                      <span>
                        · {row.visibility === "public" ? "公開" : "非公開"}
                      </span>
                    </small>
                  </div>
                </button>
                <IconButton
                  icon={MoreHorizontal}
                  label={`${row.title}のメニュー`}
                  onClick={() => onMenu("deck", row)}
                />
              </article>
            ) : (
              <RouteCard
                key={row.id}
                row={row}
                library={library}
                onPlay={() => onPlay(row)}
                onEdit={() => onEdit(row)}
                onMenu={() => onMenu("route", row)}
              />
            ),
          )}
        </div>
      ) : (
        <Empty
          icon={kind === "deck" ? Layers : BookOpen}
          title={
            query
              ? "見つかりませんでした"
              : `最初の${kind === "deck" ? "デッキ" : kind === "part" ? "パーツ" : "展開"}を、ここから。`
          }
          action={
            kind !== "part" && (
              <Button variant="primary" icon={Plus} onClick={onNew}>
                新しく作る
              </Button>
            )
          }
        >
          {query
            ? "別の言葉で検索してください。"
            : kind === "part"
              ? "展開の編集画面で範囲を選ぶと、再利用できるパーツとして保存できます。"
              : "カードを選び、あなただけのプレイノートを作りましょう。"}
        </Empty>
      )}
    </div>
  );
}
function RouteCard({ row, library, onPlay, onEdit, onMenu }) {
  const route = routeWithDeck(row, library),
    plan = useMemo(() => preview(route), [row, library.decks]);
  return (
    <article className="route-card">
      <div className="route-card-head">
        <button onClick={onPlay}>
          <Play size={18} />
          <h3>{row.title}</h3>
        </button>
        <IconButton
          icon={MoreHorizontal}
          label={`${row.title}のメニュー`}
          onClick={onMenu}
        />
      </div>
      <div className="route-start">
        {(route.startingBoard
          ? route.startingBoard.filter((c) => c.zone === "hand")
          : route.hand
        ).map((c) => (
          <span key={c.id}>
            <CardArt card={c} />
          </span>
        ))}
      </div>
      <Board frame={plan.frames.at(-1)} mini />
      <div className="route-card-foot">
        <span>
          {route.steps.length}手順 ·{" "}
          {row.visibility === "public" ? "公開" : "非公開"}
        </span>
        <button onClick={onEdit}>
          <Edit3 size={15} />
          編集
        </button>
      </div>
    </article>
  );
}
function DeckDetail({
  deck,
  onBack,
  onEdit,
  onNewRoute,
  onPlay,
  onRouteEdit,
  onMenu,
}) {
  const { library } = useStore(),
    [tab, setTab] = useState("deck"),
    routes = library.routes.filter(
      (r) => r.deck_id === deck.id && !r.definition.part,
    );
  return (
    <div className="page">
      <div className="detail-heading">
        <IconButton
          icon={ArrowLeft}
          label="ライブラリへ戻る"
          onClick={onBack}
        />
        <div>
          <h1>{deck.title}</h1>
          <p>
            メイン <b>{total(deck.recipe)}</b>　EX{" "}
            <b>{total(deck.recipe, "extra")}</b>　サイド{" "}
            <b>{total(deck.recipe, "side")}</b>
          </p>
        </div>
        <IconButton
          icon={MoreHorizontal}
          label="デッキのメニュー"
          onClick={() => onMenu("deck", deck)}
        />
      </div>
      <Segments
        items={[
          ["deck", "デッキ"],
          ["route", `展開 ${routes.length}`],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "deck" ? (
        <>
          <div className="deck-sections">
            {[
              ["deck", "メインデッキ"],
              ["extra", "EXデッキ"],
              ["side", "サイドデッキ"],
            ].map(([zone, title]) => (
              <section key={zone} className="deck-section">
                <div className="deck-section-label">
                  <Layers size={21} />
                  <h2>{title}</h2>
                  <strong>{total(deck.recipe, zone)}</strong>
                </div>
                <div className="card-grid mat-grid">
                  {expanded(deck.recipe, zone).map((c) => (
                    <CardButton key={c.id} card={c} />
                  ))}
                </div>
                {!total(deck.recipe, zone) && (
                  <p className="muted small deck-empty">
                    カードが登録されていません
                  </p>
                )}
              </section>
            ))}
          </div>
          <Button variant="primary" icon={Edit3} onClick={onEdit}>
            デッキを編集
          </Button>
        </>
      ) : (
        <>
          <Section title="このデッキの展開" meta={`${routes.length}件`}>
            <div className="route-card-grid">
              {routes.map((r) => (
                <RouteCard
                  row={r}
                  library={library}
                  key={r.id}
                  onPlay={() => onPlay(r)}
                  onEdit={() => onRouteEdit(r)}
                  onMenu={() => onMenu("route", r)}
                />
              ))}
            </div>
            {!routes.length && (
              <Empty title="このデッキから展開を作ろう">
                初手を選んで、盤面の変化を記録できます。
              </Empty>
            )}
          </Section>
          <Button variant="primary" icon={Plus} onClick={onNewRoute}>
            このデッキで展開を作る
          </Button>
        </>
      )}
    </div>
  );
}
function PostCard({ post, onClick }) {
  return (
    <button className="post-card" onClick={onClick}>
      <div className="post-cover">
        <Cover names={post.cover} kind={post.kind} />
        <span className="kind-badge">
          {post.kind === "deck"
            ? "デッキ"
            : post.kind === "part"
              ? "パーツ"
              : "展開"}
        </span>
        <span className="post-open">
          <ArrowUpRight size={20} />
        </span>
      </div>
      <div className="post-content">
        <div className="post-tags">
          {(post.theme_names || []).slice(0, 2).map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        <h3>{post.title}</h3>
        <p>
          {post.kind === "deck"
            ? `メイン ${post.main_count} / EX ${post.extra_count} · ${post.route_count}件の展開`
            : `${post.step_count}手順`}
        </p>
        <footer>
          <span>
            <Avatar value={post.avatar_url} />
            {post.author}
          </span>
          <span>
            <Eye size={13} />
            {post.view_count || 0}
            <Bookmark size={13} />
            {post.save_count || 0}
          </span>
        </footer>
      </div>
    </button>
  );
}
function Discover({ onOpen }) {
  const catalog = useCatalog(),
    [kind, setKind] = useState("deck"),
    [query, setQuery] = useState(""),
    [theme, setTheme] = useState(""),
    [sort, setSort] = useState("new"),
    [posts, setPosts] = useState([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [more, setMore] = useState(true),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      setLoading(true);
      setError("");
      discover(kind, query, 0, theme ? [theme] : [], sort)
        .then((rows) => {
          if (alive) {
            setPosts(rows);
            setMore(rows.length === 20);
          }
        })
        .catch((e) => alive && setError(errorText(e)))
        .finally(() => alive && setLoading(false));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [kind, query, theme, sort, retry]);
  return (
    <div className="page discover-page">
      <div className="page-title">
        <div>
          <p className="eyebrow">EXPLORE THE POSSIBILITIES</p>
          <h1>みんなの投稿</h1>
          <p>次のひらめきは、誰かの一手に。</p>
        </div>
        <span className="discover-emblem">
          <Globe2 size={53} />
        </span>
      </div>
      <div className="discover-tools">
        <div className="search">
          <Search size={20} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="デッキ・展開・テーマを検索"
            aria-label="公開投稿を検索"
          />
        </div>
        <Segments items={kinds} value={kind} onChange={setKind} />
        <div className="filter-row">
          <select
            value={theme}
            aria-label="テーマ"
            onChange={(e) => setTheme(e.target.value)}
          >
            <option value="">すべてのテーマ</option>
            {catalog.themes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select
            value={sort}
            aria-label="並び順"
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="new">新着順</option>
            <option value="views">閲覧の多い順</option>
            <option value="saves">追加の多い順</option>
          </select>
        </div>
      </div>
      <ErrorLine>{error}</ErrorLine>
      {error && (
        <Button
          variant="outline"
          icon={RefreshCw}
          onClick={() => setRetry(retry + 1)}
        >
          再読み込み
        </Button>
      )}
      {loading ? (
        <div className="post-grid" aria-label="読み込み中">
          {[0, 1, 2].map((i) => (
            <div className="skeleton post-skeleton" key={i} />
          ))}
        </div>
      ) : posts.length ? (
        <div className="post-grid">
          {posts.map((p) => (
            <PostCard post={p} key={p.id} onClick={() => onOpen(p)} />
          ))}
        </div>
      ) : (
        !error && (
          <Empty icon={Globe2} title="投稿が見つかりません">
            テーマや検索語を変えてみてください。
          </Empty>
        )
      )}
      {more && !loading && posts.length > 0 && (
        <Button
          variant="outline"
          onClick={async () => {
            try {
              const rows = await discover(
                kind,
                query,
                posts.length,
                theme ? [theme] : [],
                sort,
              );
              setPosts([...posts, ...rows]);
              setMore(rows.length === 20);
            } catch (e) {
              setError(errorText(e));
            }
          }}
        >
          もっと見る
        </Button>
      )}
    </div>
  );
}
function PublicDetail({ post, onClose, onPlay, onSaved }) {
  const store = useStore(),
    [detail, setDetail] = useState(null),
    [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  useEffect(() => {
    let alive = true;
    publicDetail(post)
      .then((d) => {
        if (!d) throw Error("この投稿は非公開になったか、削除されています。");
        if (alive) setDetail(d);
        activity(post, "view");
      })
      .catch((e) => alive && setError(errorText(e)));
    return () => {
      alive = false;
    };
  }, [post.id]);
  async function save() {
    if (!detail) return;
    setSaving(true);
    try {
      if (detail.recipe) {
        const id = uid(),
          deck = {
            id,
            title: detail.title,
            recipe: detail.recipe,
            visibility: "private",
          },
          routes = (detail.routes || []).map((r) => ({
            id: uid(),
            title: r.title,
            deck_id: id,
            definition: r.definition,
            visibility: "private",
          }));
        await store.update((l) => ({
          ...l,
          decks: [deck, ...l.decks],
          routes: [...routes, ...l.routes],
        }));
      } else
        await store.saveRecord("route", {
          id: uid(),
          title: detail.title,
          deck_id: null,
          definition: detail.definition,
          visibility: "private",
        });
      await activity(post, "save");
      onSaved();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal
      title={post.title}
      onClose={onClose}
      wide
      footer={
        <Button
          variant="primary"
          icon={Bookmark}
          disabled={!detail || saving}
          onClick={save}
        >
          {saving ? "追加しています…" : "ライブラリに追加"}
        </Button>
      }
    >
      <ErrorLine>{error}</ErrorLine>
      {detail ? (
        <>
          <div className="public-heading">
            <Cover names={post.cover} kind={post.kind} />
            <div>
              <span className="eyebrow">
                {post.kind === "deck"
                  ? "DECK"
                  : post.kind === "part"
                    ? "PART"
                    : "COMBO"}
              </span>
              <h2>{detail.title}</h2>
              <p>{detail.author}</p>
              <div className="metric-line">
                <Eye size={15} />
                {post.view_count || 0} <Bookmark size={15} />
                {post.save_count || 0}
              </div>
            </div>
          </div>
          {detail.recipe ? (
            <>
              {[
                ["deck", "メインデッキ"],
                ["extra", "EXデッキ"],
                ["side", "サイド"],
              ].map(
                ([z, label]) =>
                  total(detail.recipe, z) > 0 && (
                    <Section
                      title={label}
                      meta={`${total(detail.recipe, z)}枚`}
                      key={z}
                    >
                      <div className="card-grid mat-grid">
                        {expanded(detail.recipe, z).map((c) => (
                          <CardButton key={c.id} card={c} />
                        ))}
                      </div>
                    </Section>
                  ),
              )}
              {detail.routes?.length > 0 && (
                <Section title="公開されている展開">
                  {detail.routes.map((r) => (
                    <Button
                      icon={Play}
                      variant="outline"
                      key={r.id}
                      onClick={() =>
                        onPlay(
                          {
                            id: r.id,
                            title: r.title,
                            deck_id: null,
                            definition: r.definition,
                          },
                          true,
                        )
                      }
                    >
                      {r.title}
                    </Button>
                  ))}
                </Section>
              )}
            </>
          ) : (
            <>
              <div className="opening-hand">
                {detail.definition.hand?.map((c) => (
                  <span key={c.id}>
                    <CardButton card={c} />
                  </span>
                ))}
              </div>
              <Board frame={preview(detail.definition).frames.at(-1)} />
              <Button
                variant="gold"
                icon={Play}
                onClick={() =>
                  onPlay(
                    {
                      id: detail.id,
                      title: detail.title,
                      deck_id: null,
                      definition: detail.definition,
                    },
                    true,
                  )
                }
              >
                展開を再生
              </Button>
              {detail.definition.notes && <p>{detail.definition.notes}</p>}
            </>
          )}
        </>
      ) : (
        !error && <p className="muted">読み込んでいます…</p>
      )}
    </Modal>
  );
}
function VisibilityDialog({ kind, row, onClose, onLogin }) {
  const store = useStore(),
    [value, setValue] = useState(row.visibility || "private"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <Modal
      title="公開設定"
      onClose={onClose}
      footer={
        <>
          <ErrorLine>{error}</ErrorLine>
          <Button
            variant="primary"
            disabled={busy}
            onClick={async () => {
              if (!store.session) {
                onLogin();
                return;
              }
              setBusy(true);
              try {
                await store.visibility(kind, row.id, value);
                onClose();
              } catch (e) {
                setError(errorText(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "保存しています…" : "公開設定を保存"}
          </Button>
        </>
      }
    >
      <h2>{row.title}</h2>
      <p className="muted">
        公開した内容は「みんなの投稿」で閲覧・保存できます。紐づくデッキや展開の公開設定はそれぞれ個別です。
      </p>
      {[
        ["private", "非公開", "自分のライブラリで使います", Lock],
        ["public", "公開", "みんなが閲覧・保存できます", Globe2],
      ].map(([v, title, text, Icon]) => (
        <button
          className={`visibility-option ${value === v ? "selected" : ""}`}
          key={v}
          onClick={() => setValue(v)}
        >
          <Icon />
          <span>
            <b>{title}</b>
            <small>{text}</small>
          </span>
          {value === v && <Check />}
        </button>
      ))}
    </Modal>
  );
}
function ImportDialog({ onClose, onDone }) {
  const [text, setText] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    catalog = useCatalog();
  return (
    <Modal
      title="データを取り込む"
      onClose={onClose}
      footer={
        <>
          <ErrorLine>{error}</ErrorLine>
          <Button
            variant="primary"
            icon={Upload}
            disabled={!text.trim() || busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onDone(parseImport(text, catalog.cards));
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            ライブラリに取り込む
          </Button>
        </>
      }
    >
      <p className="muted">
        iOS版の共有リンク・JSON、YDKファイル、またはカード名のリストを取り込めます。現在のライブラリに追加します。
      </p>
      <Field label="ファイルを選ぶ">
        <input
          type="file"
          accept=".json,.ydk,.txt"
          onChange={async (e) => {
            const f = e.target.files[0];
            if (f) {
              if (f.size > 20 * 1024 * 1024) {
                setError("20MB以下のファイルを選んでください。");
                return;
              }
              setText(await f.text());
            }
          }}
        />
      </Field>
      <Field label="共有リンク・JSON・カードリスト">
        <textarea
          rows={10}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"#main\nカード名 ×3\n#extra\nカード名 ×1"}
        />
      </Field>
    </Modal>
  );
}
function LoginDialog({ onClose }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    store = useStore();
  useEffect(() => {
    if (store.session) onClose();
  }, [store.session]);
  return (
    <Modal title="テンクルにログイン" onClose={onClose}>
      <div className="login-intro">
        <img src="./assets/icon.png" width="68" alt="" />
        <h2>あなたのノートを、どこでも。</h2>
        <p>
          デッキ・展開はこのブラウザに保存できます。AppleログインのWeb用設定は準備中です。
        </p>
      </div>
      <Button
        variant="apple"
        disabled={busy || import.meta.env.VITE_APPLE_WEB_ENABLED !== "true"}
        onClick={async () => {
          setBusy(true);
          const { error } = await cloud.auth.signInWithOAuth({
            provider: "apple",
            options: {
              redirectTo: location.origin + location.pathname,
              skipBrowserRedirect: false,
            },
          });
          if (error) {
            setError(errorText(error));
            setBusy(false);
          }
        }}
      >
        {import.meta.env.VITE_APPLE_WEB_ENABLED === "true"
          ? "Appleで続ける"
          : "Appleログイン 準備中"}
      </Button>
      <ErrorLine>{error}</ErrorLine>
      <p className="muted small">
        ログイン前のデータもこのブラウザに残ります。ログイン後、マイページから取り込めます。
      </p>
    </Modal>
  );
}
function MyPage({ onLogin, onOpen, onLocalPost, notify }) {
  const store = useStore(),
    [profile, setProfile] = useState(null),
    [posts, setPosts] = useState([]),
    [error, setError] = useState(""),
    [editing, setEditing] = useState(false),
    [name, setName] = useState(""),
    [backups, setBackups] = useState(null),
    [guestCount, setGuestCount] = useState(0);
  useEffect(() => {
    read("library:guest").then((g) =>
      setGuestCount(
        (g?.library.decks.length || 0) + (g?.library.routes.length || 0),
      ),
    );
    if (!store.session) return;
    rpc("tenkai_profile_details")
      .then((p) => {
        setProfile(p);
        setName(p.display_name || "");
      })
      .catch((e) => setError(errorText(e)));
    rpc("tenkai_my_posts")
      .then(setPosts)
      .catch((e) => setError(errorText(e)));
  }, [store.owner, store.library.revision]);
  const totals = posts.reduce(
    (a, p) => ({
      views: a.views + (p.view_count || 0),
      saves: a.saves + (p.save_count || 0),
    }),
    { views: 0, saves: 0 },
  );
  return (
    <div className="page me-page">
      <div className="page-title">
        <div>
          <p className="eyebrow">YOUR SPACE</p>
          <h1>マイページ</h1>
        </div>
      </div>
      <section className="profile-panel">
        <Avatar value={profile?.avatar_url} />
        <div>
          <h2>
            {store.session
              ? profile?.display_name || "デュエリスト"
              : "あなたのプレイノート"}
          </h2>
          <p>
            {store.session
              ? "デッキと展開を、自動で同期しています。"
              : "デッキと展開は、このブラウザに保存されます。"}
          </p>
        </div>
        {store.session ? (
          <IconButton
            icon={Edit3}
            label="プロフィールを編集"
            onClick={() => setEditing(true)}
          />
        ) : (
          <Button variant="primary" onClick={onLogin}>
            ログイン
          </Button>
        )}
      </section>
      <div className="profile-stats">
        <div>
          <span>公開した投稿</span>
          <strong>
            {posts.filter((p) => p.visibility === "public").length}
          </strong>
        </div>
        <div>
          <span>
            <Eye size={14} />
            閲覧
          </span>
          <strong>{totals.views}</strong>
        </div>
        <div>
          <span>
            <Bookmark size={14} />
            ライブラリ追加
          </span>
          <strong>{totals.saves}</strong>
        </div>
      </div>
      <ErrorLine>{error}</ErrorLine>
      {store.session && guestCount > 0 && (
        <section className="panel">
          <h3>このブラウザで作ったノート</h3>
          <p>ログイン前のデッキ・展開が{guestCount}件あります。</p>
          <Button
            variant="outline"
            onClick={async () => {
              try {
                await store.importGuest();
                notify("このアカウントに取り込みました");
                setGuestCount(0);
              } catch (e) {
                setError(errorText(e));
              }
            }}
          >
            このアカウントに取り込む
          </Button>
        </section>
      )}
      <Section title="自分の投稿" meta={`${posts.length}件`}>
        {posts.length ? (
          <div className="post-grid">
            {posts.map((p) => (
              <div key={p.id}>
                <PostCard
                  post={p}
                  onClick={() =>
                    p.visibility === "public"
                      ? onOpen(p)
                      : onLocalPost(p.kind, p.content_id)
                  }
                />
                <small className="visibility-label">
                  {p.visibility === "public" ? "公開中" : "非公開"}
                </small>
              </div>
            ))}
          </div>
        ) : (
          <Empty icon={Globe2} title="あなたの一手を、みんなへ。">
            保存したデッキ・展開・パーツのメニューから公開できます。
          </Empty>
        )}
      </Section>
      <section className="settings-list">
        <button
          onClick={() =>
            download(
              "tenkuru-library-" +
                new Date().toISOString().slice(0, 10) +
                ".json",
              store.library,
            )
          }
        >
          <Download size={19} />
          <span>ライブラリを書き出す</span>
          <ChevronRight size={17} />
        </button>
        <button
          onClick={async () =>
            setBackups(await read("backups:" + store.owner, []))
          }
        >
          <RotateCcw size={19} />
          <span>バックアップから戻す</span>
          <ChevronRight size={17} />
        </button>
        <a href="./contact.html">
          <Mail size={19} />
          <span>お問い合わせ</span>
          <ExternalLink size={17} />
        </a>
        <a href="./privacy.html">
          <Lock size={19} />
          <span>プライバシーポリシー</span>
          <ExternalLink size={17} />
        </a>
        {store.session && (
          <button
            onClick={async () => {
              await store.sync();
              await cloud.auth.signOut({ scope: "local" });
              notify("ログアウトしました");
            }}
          >
            <LogOut size={19} />
            <span>ログアウト</span>
          </button>
        )}
      </section>
      <p className="version">TENKURU WEB · 0.1.0</p>
      {editing && (
        <Modal
          title="プロフィールを編集"
          onClose={() => setEditing(false)}
          footer={
            <Button
              variant="primary"
              onClick={async () => {
                try {
                  await rpc("tenkai_profile_save", { display_name: name });
                  setProfile({ ...profile, display_name: name });
                  setEditing(false);
                } catch (e) {
                  setError(errorText(e));
                }
              }}
            >
              保存する
            </Button>
          }
        >
          <Field label="表示名">
            <input
              value={name}
              maxLength={30}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
        </Modal>
      )}
      {backups && (
        <Modal title="バックアップ" onClose={() => setBackups(null)}>
          <p className="muted">
            現在のデータに追加して復元します。同じIDの変更がある場合は両方を残します。
          </p>
          {backups.length ? (
            backups.map((b, i) => (
              <button
                className="backup-row"
                key={i}
                onClick={async () => {
                  await store.update((current) =>
                    mergeLibraries(b.library, current),
                  );
                  setBackups(null);
                  notify("バックアップを復元しました");
                }}
              >
                <span>
                  {new Date(b.at).toLocaleString("ja-JP")}
                  <small>
                    {b.library.decks.length}デッキ · {b.library.routes.length}
                    展開
                  </small>
                </span>
                <RotateCcw size={18} />
              </button>
            ))
          ) : (
            <Empty title="バックアップはまだありません">
              同期や削除の前に、自動で保存します。
            </Empty>
          )}
        </Modal>
      )}
    </div>
  );
}
