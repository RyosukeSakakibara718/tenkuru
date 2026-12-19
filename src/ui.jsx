import React, {
  useState,
  useEffect,
  useRef,
  useContext,
  createContext,
} from "react";
import { createPortal } from "react-dom";
import {
  X,
  ChevronLeft,
  Search,
  Check,
  Plus,
  Minus,
  Eye,
  Layers,
  BookOpen,
  Trash2,
  AlertCircle,
  ArrowDown,
  Hand,
  Archive,
  Flame,
  ArrowUpRight,
  ZoomIn,
} from "lucide-react";
import {
  cardInfo,
  engine,
  zones,
  searchCards,
  attributes,
  races,
  conditionalCard,
} from "./catalog";
import { uid, normalize } from "./model";
export const CatalogContext = createContext(null);
export const useCatalog = () => useContext(CatalogContext);
export const Button = ({
  children,
  icon: Icon,
  variant = "",
  className = "",
  ...props
}) => (
  <button className={`btn ${variant} ${className}`} {...props}>
    {Icon && <Icon size={18} />}
    <span>{children}</span>
  </button>
);
export const IconButton = ({ icon: Icon, label, ...props }) => (
  <button className="icon-btn" aria-label={label} title={label} {...props}>
    <Icon size={21} />
  </button>
);
export const Empty = ({ icon: Icon = Layers, title, children, action }) => (
  <div className="empty">
    <div className="empty-icon">
      <Icon size={30} />
    </div>
    <h3>{title}</h3>
    <p>{children}</p>
    {action}
  </div>
);
export const Section = ({ title, meta, children, action }) => (
  <section className="section">
    <div className="section-head">
      <h2>{title}</h2>
      {meta && <span>{meta}</span>}
      {action}
    </div>
    {children}
  </section>
);
export const ErrorLine = ({ children }) =>
  children ? (
    <p className="error" role="alert">
      <AlertCircle size={16} />
      {children}
    </p>
  ) : null;
export const Segments = ({ items, value, onChange }) => (
  <div className="segments" role="tablist">
    {items.map(([v, t]) => (
      <button
        key={v}
        type="button"
        role="tab"
        aria-selected={value === v}
        className={value === v ? "active" : ""}
        onClick={() => onChange(v)}
      >
        {t}
      </button>
    ))}
  </div>
);
export const Field = ({ label, children, hint }) => (
  <label className="field">
    <span>{label}</span>
    {children}
    {hint && <small>{hint}</small>}
  </label>
);
export function Modal({
  title,
  onClose,
  children,
  footer,
  wide = false,
  className = "",
}) {
  const ref = useRef(),
    close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const dialog = ref.current,
      old = document.activeElement;
    dialog.showModal();
    const cancel = (e) => {
      e.preventDefault();
      close.current();
    };
    dialog.addEventListener("cancel", cancel);
    const prior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog.removeEventListener("cancel", cancel);
      dialog.close();
      document.body.style.overflow = prior;
      old?.focus?.();
    };
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      className={`modal ${wide ? "wide" : ""} ${className}`}
      aria-label={title}
    >
      <header>
        <h2>{title}</h2>
        <IconButton icon={X} label="閉じる" onClick={onClose} />
      </header>
      <div className="modal-scroll">{children}</div>
      {footer && <footer>{footer}</footer>}
    </dialog>,
    document.body,
  );
}
export function CardArt({ card, full = false }) {
  const c = cardInfo(card),
    [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [c.name]);
  const image = c.image && /^https:\/\//.test(c.image) ? c.image : "";
  return (
    <span className={`card-art ${c.any || !image || failed ? "back" : ""}`}>
      {image && !c.any && !failed ? (
        <img
          src={full ? image.replace("!thumb2", "") : image}
          alt={c.name}
          loading="lazy"
          draggable="false"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="card-back">
          <i>✦</i>
          {(c.any && c.generic) || (!c.any && !image) || failed ? (
            <small>{c.name}</small>
          ) : null}
        </span>
      )}
      {c.faceDown && (
        <span className="set-mark" title="セットカード">
          <Eye size={12} />
        </span>
      )}
    </span>
  );
}
const InspectorContext = createContext(null);
export const useInspector = () => useContext(InspectorContext);
export function InspectorProvider({ children }) {
  const [card, setCard] = useState(null),
    [full, setFull] = useState(false);
  const inspect = (c, f = false) => {
    setCard(c);
    setFull(f);
  };
  return (
    <InspectorContext.Provider value={inspect}>
      {children}
      {card && (
        <CardDetail
          card={card}
          startFull={full}
          onClose={() => setCard(null)}
        />
      )}
    </InspectorContext.Provider>
  );
}
export function CardButton({
  card,
  onClick,
  selected = false,
  badge,
  disabled = false,
}) {
  const inspect = useInspector(),
    timer = useRef(),
    held = useRef(false),
    start = useRef();
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  return (
    <button
      data-card-id={card.id}
      className={`card-button ${selected ? "selected" : ""}`}
      disabled={disabled}
      aria-label={card.name + (selected ? " 選択中" : "")}
      aria-pressed={selected}
      title={card.name}
      onPointerDown={(e) => {
        held.current = false;
        start.current = [e.clientX, e.clientY];
        timer.current = setTimeout(() => {
          held.current = true;
          inspect(card, true);
        }, 450);
      }}
      onPointerMove={(e) => {
        if (
          start.current &&
          Math.hypot(
            e.clientX - start.current[0],
            e.clientY - start.current[1],
          ) > 12
        )
          stop();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
      onContextMenu={(e) => {
        e.preventDefault();
        stop();
        inspect(card, true);
      }}
      onClick={() => {
        stop();
        if (held.current) {
          held.current = false;
          return;
        }
        onClick ? onClick(card) : inspect(card);
      }}
      onKeyDown={(e) => {
        if (e.key === " " && e.shiftKey) {
          e.preventDefault();
          inspect(card, true);
        }
      }}
    >
      <CardArt card={card} />
      {badge != null ? (
        <span className="card-badge">{badge}</span>
      ) : selected ? (
        <span className="card-badge">
          <Check size={13} />
        </span>
      ) : null}
    </button>
  );
}
export function CardDetail({ card, onClose, startFull = false }) {
  const c = cardInfo(card),
    [details, setDetails] = useState(null),
    [error, setError] = useState(""),
    [full, setFull] = useState(startFull);
  useEffect(() => {
    setDetails(null);
    setError("");
    if (!c.number) {
      if (!c.any) setError("カードテキストは公式データベースで確認できます。");
      return;
    }
    const ac = new AbortController();
    fetch(
      `https://cdn.jsdelivr.net/gh/DawnbrandBots/yaml-yugi/data/cards/${String(c.number).padStart(8, "0")}.json`,
      { signal: ac.signal },
    )
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(setDetails)
      .catch((e) => {
        if (e.name !== "AbortError")
          setError(
            "カードテキストを取得できませんでした。公式データベースで確認できます。",
          );
      });
    return () => ac.abort();
  }, [c.number]);
  return (
    <Modal
      title={full ? "カード全体" : "カード詳細"}
      onClose={onClose}
      className={full ? "full-card-modal" : ""}
    >
      <div className={full ? "full-art" : "detail-top"}>
        <button
          className="art-zoom"
          aria-label={full ? "カード詳細に戻る" : "カードを拡大"}
          onClick={() => setFull(!full)}
        >
          <CardArt card={c} full />
          {!full && <ZoomIn size={18} />}
        </button>
        {!full && (
          <div>
            <span className="eyebrow">{c.kind}</span>
            <h2>{c.name}</h2>
            <p>
              {[
                c.attribute,
                c.race,
                c.value &&
                  `${c.kind === "エクシーズ" ? "ランク" : c.kind === "リンク" ? "LINK" : "レベル"} ${c.value}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        )}
      </div>
      {!full && (
        <>
          <div className="stat-grid">
            {[
              ["攻撃力", details?.atk ?? c.attack],
              ["守備力", details?.def ?? c.defense],
            ]
              .filter(([, v]) => v != null)
              .map(([label, value]) => (
                <div key={label}>
                  <small>{label}</small>
                  <strong>{value}</strong>
                </div>
              ))}
          </div>
          {details?.pendulum_effect?.ja && (
            <section className="panel">
              <h3>ペンデュラム効果</h3>
              <p className="card-text">{details.pendulum_effect.ja}</p>
            </section>
          )}
          <section className="panel">
            <h3>{c.any ? "カードの条件" : "カードテキスト"}</h3>
            <p className="card-text">
              {c.any
                ? c.name
                : details?.text?.ja ||
                  error ||
                  (details
                    ? "日本語のテキストは公式データベースで確認してください。"
                    : "読み込んでいます…")}
            </p>
          </section>
          {!c.any && (
            <a
              className="btn outline"
              target="_blank"
              rel="noopener noreferrer"
              href={`https://www.db.yugioh-card.com/yugiohdb/card_search.action?ope=1&request_locale=ja&keyword=${encodeURIComponent(c.name)}`}
            >
              公式データベースで確認
            </a>
          )}
        </>
      )}
    </Modal>
  );
}
export function CardPicker({
  title = "カードを選ぶ",
  cards: provided,
  onDone,
  onClose,
  multiple = true,
  limit = 60,
  initial = [],
  searchAll = false,
  footerText = "選択完了",
}) {
  const catalog = useCatalog(),
    [query, setQuery] = useState(""),
    [theme, setTheme] = useState(""),
    [selected, setSelected] = useState(initial),
    [count, setCount] = useState(120);
  const cards = provided || catalog.cards;
  const filtered = searchAll
    ? searchCards(cards, query, theme)
    : cards.filter(
        (c) =>
          (!query ||
            normalize(c.name).includes(normalize(query)) ||
            normalize(
              catalog.cards.find((v) => v.name === c.name)?.reading,
            ).includes(normalize(query))) &&
          (!theme || cardInfo(c).themeIDs?.includes(theme)),
      );
  const toggle = (c) => {
    if (!multiple) {
      onDone([c]);
      return;
    }
    const id = c.id || c.name;
    if (selected.some((s) => (s.id || s.name) === id))
      setSelected(selected.filter((s) => (s.id || s.name) !== id));
    else if (selected.length < limit) setSelected([...selected, c]);
  };
  return (
    <Modal
      title={title}
      onClose={onClose}
      wide
      footer={
        multiple && (
          <Button
            variant="primary"
            disabled={!selected.length}
            onClick={() => onDone(selected)}
          >
            {footerText}（{selected.length}枚）
          </Button>
        )
      }
    >
      <div className="picker-tools">
        <div className="search">
          <Search size={19} />
          <input
            aria-label="カード名・読みで検索"
            placeholder="カード名・読みで検索"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCount(120);
            }}
          />
        </div>
        <select
          aria-label="テーマで絞り込む"
          value={theme}
          onChange={(e) => setTheme(e.target.value)}
        >
          <option value="">すべてのテーマ</option>
          {catalog.themes.map((t) => (
            <option value={t.id} key={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      <p className="muted small">
        タップで{multiple ? "複数選択" : "選択"}
        。長押し・右クリックでカードを拡大。
      </p>
      <div className="card-grid">
        {filtered.slice(0, count).map((c, i) => (
          <CardButton
            key={(c.id || c.name) + i}
            card={c}
            onClick={toggle}
            selected={selected.some(
              (s) => (s.id || s.name) === (c.id || c.name),
            )}
          />
        ))}
      </div>
      {!filtered.length && (
        <Empty icon={Search} title="カードが見つかりません">
          別の名前・読み、またはテーマで検索してください。
        </Empty>
      )}
      {filtered.length > count && (
        <Button variant="outline" onClick={() => setCount(count + 120)}>
          さらに表示（残り{filtered.length - count}枚）
        </Button>
      )}
    </Modal>
  );
}
export function ConditionEditor({ initial = {}, onDone, onClose }) {
  const [c, setC] = useState(initial),
    catalog = useCatalog();
  const change = (k, v) => setC({ ...c, [k]: v });
  const sets = [
    [
      "categories",
      "カードの種類",
      [
        ["monster", "モンスター"],
        ["spell", "魔法"],
        ["trap", "罠"],
      ],
      "excludeCategories",
    ],
    ["attributes", "属性", attributes.map((x) => [x, x]), "excludeAttributes"],
    ["races", "種族", races.map((x) => [x, x]), "excludeRaces"],
    [
      "levels",
      "レベル",
      Array.from({ length: 12 }, (_, i) => [i + 1, String(i + 1)]),
      "excludeValues",
    ],
    [
      "ranks",
      "ランク",
      Array.from({ length: 13 }, (_, i) => [i + 1, String(i + 1)]),
      "excludeValues",
    ],
  ];
  return (
    <Modal
      title="任意カードの条件"
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={() => onDone(conditionalCard(c))}>
          この条件で追加
        </Button>
      }
    >
      <p className="muted">
        同じ項目の条件はいずれかに一致。異なる項目はすべて満たすカードを使います。
      </p>
      {sets.map(([key, title, options, ex]) => (
        <section key={key} className="condition-group">
          <div className="section-head">
            <h3>{title}</h3>
            <label className="check">
              <input
                type="checkbox"
                checked={!!c[ex]}
                onChange={(e) => change(ex, e.target.checked)}
              />
              指定以外
            </label>
          </div>
          <div className="chips">
            {options.map(([value, label]) => (
              <button
                key={value}
                className={`chip ${c[key]?.includes(value) ? "active" : ""}`}
                aria-pressed={!!c[key]?.includes(value)}
                onClick={() =>
                  change(
                    key,
                    c[key]?.includes(value)
                      ? c[key].filter((v) => v !== value)
                      : [...(c[key] || []), value],
                  )
                }
              >
                {label}
              </button>
            ))}
          </div>
        </section>
      ))}
      <p className="notice">
        該当するカード：
        {catalog.cards
          .filter((card) => engine().matchesCondition(card, c))
          .length.toLocaleString()}
        種類
      </p>
    </Modal>
  );
}
export function Board({
  frame = { cards: [], counts: {} },
  onCard,
  onPile,
  onSlot,
  allowed,
  selectedSlot,
  selectedIDs = [],
  actor,
  mini = false,
}) {
  const inspect = useInspector(),
    [pile, setPile] = useState(null);
  const cards = frame.cards || [],
    counts = frame.counts || {};
  const clickPile = (zone) => (onPile ? onPile(zone) : setPile(zone));
  const slot = (zone, index, label) => {
    const c = cards.find((c) => c.zone === zone && c.slot === index);
    const ok = allowed?.[zone]?.includes(index),
      active = selectedSlot?.zone === zone && selectedSlot?.slot === index;
    return (
      <div
        key={zone + index}
        className={`board-slot ${ok ? "allowed" : ""} ${active ? "chosen" : ""} ${c && actor?.id === c.id ? "actor" : ""}`}
        data-zone={zone}
        data-slot={index}
      >
        {onSlot ? (
          <button
            aria-label={`${zones[zone]} ${index}番${ok ? " 配置可能" : ""}${active ? " 選択中" : ""}`}
            className="slot-select"
            disabled={!!allowed && !ok}
            onClick={() => onSlot(zone, index)}
          >
            {c ? <CardArt card={c} /> : <span>{label || index}</span>}
          </button>
        ) : c ? (
          <CardButton
            card={c}
            onClick={onCard}
            selected={selectedIDs.includes(c.id)}
          />
        ) : (
          <span className="slot-empty">{label || index}</span>
        )}
        {actor && c && actor.id === c.id && <b className="activation">ϟ</b>}
      </div>
    );
  };
  const stack = (zone) => {
    const stack = cards.filter((c) => c.zone === zone),
      count = counts[zone] ?? stack.length;
    return (
      <button
        className="board-slot pile"
        data-zone={zone}
        aria-label={`${zones[zone]} ${count}枚`}
        onClick={() => clickPile(zone)}
      >
        {stack.at(-1) && <CardArt card={stack.at(-1)} />}
        <span>
          <Layers size={mini ? 12 : 16} />
          <small>{zones[zone]}</small>
          <b>{count || 0}</b>
        </span>
      </button>
    );
  };
  return (
    <>
      <div className={`board ${mini ? "mini" : ""}`}>
        <div className="board-top">
          {slot("fieldSpell", 1, "F")}
          <i />
          {slot("extraZone", 1, "EX1")}
          <i />
          {slot("extraZone", 2, "EX2")}
          <i />
          <i />
        </div>
        <div className="board-line">
          {stack("extra")}
          {[1, 2, 3, 4, 5].map((n) => slot("monster", n))}
          {stack("grave")}
        </div>
        <div className="board-line">
          {stack("banish")}
          {[1, 2, 3, 4, 5].map((n) => slot("spell", n))}
          {stack("deck")}
        </div>
        <div className="board-hand">
          <span>
            <Hand size={15} />
            <small>手札 {cards.filter((c) => c.zone === "hand").length}</small>
          </span>
          <div>
            {cards
              .filter((c) => c.zone === "hand")
              .sort((a, b) => Number(!!a.any) - Number(!!b.any))
              .map((c) => (
                <div className={actor?.id === c.id ? "actor" : ""} key={c.id}>
                  <CardButton
                    card={c}
                    onClick={onCard}
                    selected={selectedIDs.includes(c.id)}
                  />
                </div>
              ))}
          </div>
        </div>
        {allowed && (
          <div className="board-legend">
            <span>■ 置ける場所</span>
            <span>● 選択中</span>
          </div>
        )}
      </div>
      {pile && (
        <Modal title={zones[pile]} onClose={() => setPile(null)}>
          <div className="card-grid">
            {cards
              .filter((c) => c.zone === pile)
              .map((c) => (
                <CardButton key={c.id} card={c} onClick={(c) => inspect(c)} />
              ))}
          </div>
          {!cards.some((c) => c.zone === pile) && (
            <Empty title="カードはありません" />
          )}
        </Modal>
      )}
    </>
  );
}
