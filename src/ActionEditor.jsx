import React, { useMemo, useRef, useState } from "react";
import {
  Plus,
  Check,
  ChevronLeft,
  Trash2,
  Layers,
  Zap,
  Search,
  Move,
  Square,
  ArrowDown,
  Edit3,
  Info,
} from "lucide-react";
import {
  Button,
  IconButton,
  Modal,
  Board,
  CardPicker,
  CardArt,
  Field,
  ErrorLine,
  useInspector,
} from "./ui";
import {
  engine,
  operations,
  zones,
  materials,
  summons,
  traits,
  numeric,
  fresh,
  actionTitle,
  attributes,
  races,
  cardInfo,
} from "./catalog";
import { clone, uid } from "./model";
export function OperationPicker({ onPick, onClose, child = false }) {
  const groups = [
    [
      "発動と召喚",
      [
        "effect",
        "normal",
        "special",
        "synchro",
        "xyz",
        "link",
        "fusion",
        "ritual",
        "tribute",
        "pendulum",
        "flip",
        "gemini",
      ],
    ],
    ["手札の操作", ["draw", "search", "discard", "showHand"]],
    ["配置と移動", ["move", "destroy", "set", "faceUp", "pendulumScale"]],
    ["カードの変更", traits],
    ["進行", ["skip", "end"]],
  ];
  return (
    <Modal title="処理を追加" onClose={onClose}>
      {groups.map(([title, types]) => (
        <section className="section" key={title}>
          <h3>{title}</h3>
          <div className="operation-grid">
            {types
              .filter((type) => !child || type !== "effect")
              .map((type) => (
                <button key={type} onClick={() => onPick(type)}>
                  <span>
                    {type === "effect" ? (
                      <Zap />
                    ) : summons.includes(type) ? (
                      <Layers />
                    ) : type === "search" ? (
                      <Search />
                    ) : (
                      <Square />
                    )}
                  </span>
                  <b>{operations[type]}</b>
                </button>
              ))}
          </div>
        </section>
      ))}
    </Modal>
  );
}
const at = (root, path) => path.reduce((o, k) => o?.[k], root);
function replace(root, path, value) {
  if (!path.length) return value;
  const next = clone(root);
  let cursor = next;
  for (const k of path.slice(0, -1)) cursor = cursor[k];
  cursor[path.at(-1)] = value;
  return next;
}
export function ActionOutline({ action, depth = 0, onEdit }) {
  const children = action.group || action.summons || action.parts || [];
  return (
    <div className={`action-outline depth-${Math.min(depth, 2)}`}>
      <div className="action-summary">
        {action.name && (
          <span className="action-thumb">
            <CardArt card={action} />
          </span>
        )}
        <div>
          <b>{actionTitle(action)}</b>
          {action.dest && (
            <small>
              {zones[action.source]} → {zones[action.dest]}
              {action.slots?.length ? ` ${action.slots.join("・")}番` : ""}
            </small>
          )}
        </div>
        {onEdit && (
          <IconButton icon={Edit3} label="処理を編集" onClick={onEdit} />
        )}
      </div>
      {children.length > 0 && (
        <div className="nested-actions">
          {children.map((child, i) => (
            <div className="numbered-action" key={child.id || i}>
              <span>{i + 1}</span>
              <ActionOutline action={child} depth={depth + 1} />
            </div>
          ))}
        </div>
      )}
      {action.onSummon && (
        <div className="summon-effect">
          <small>
            <Zap size={13} />
            召喚成功時の効果
          </small>
          {(action.onSummon.parts || []).map((p) => (
            <ActionOutline key={p.id} action={p} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}
export function ActionEditor({ initial, prefix, onDone, onClose }) {
  const [root, setRoot] = useState(() => clone(initial)),
    [path, setPath] = useState([]),
    [chooser, setChooser] = useState(null),
    [picker, setPicker] = useState(null),
    [error, setError] = useState("");
  const materialRef = useRef(),
    placementRef = useRef(),
    inspect = useInspector();
  const action = at(root, path),
    type = action.type;
  const options = useMemo(
    () => engine().placementOptions(prefix, root, action.id),
    [prefix, root, action.id],
  );
  const frame = { cards: options.cards || [], counts: options.counts || {} },
    selected = options.selectedCard;
  const change = (patch) => {
    setRoot(replace(root, path, { ...action, ...patch }));
    setError("");
  };
  const scrollNext = () =>
    requestAnimationFrame(() => {
      const el = materials.includes(type)
        ? materialRef.current
        : placementRef.current;
      if (!el) return;
      const parent = el.closest(".modal-scroll");
      if (!parent) return;
      const top = el.offsetTop - parent.offsetTop - 12,
        from = parent.scrollTop,
        begin = performance.now();
      function tick(now) {
        const t = Math.min(1, (now - begin) / 200);
        parent.scrollTop = from + (top - from) * (1 - Math.pow(1 - t, 3));
        if (t < 1) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  function sourceCards(zone) {
    if (["deck", "extra"].includes(zone) && options.supplies?.[zone])
      return options.supplies[zone].map((x) => ({
        ...x.card,
        targetID: x.targetID,
        supply: true,
      }));
    return frame.cards.filter((c) => c.zone === zone);
  }
  function selectCards(cards) {
    const build = (c) => {
      const a = {
        ...fresh(type),
        id: uid(),
        name: c.name,
        source: c.zone || action.source,
        dest: action.dest,
        image: c.image,
        kind: c.kind,
        target: undefined,
        group: undefined,
        summons: undefined,
        also: undefined,
        slot: undefined,
        slots: [],
        placement: "any",
      };
      if (type === "pendulum") {
        a.type = "special";
        a.dest = c.zone === "extra" ? "extraZone" : "monster";
        delete a.parts;
        delete a.onSummon;
      }
      if (c.supply) {
        if (c.targetID) a.target = c.targetID;
      } else a.target = c.id;
      return a;
    };
    if (picker?.purpose === "material") {
      change({ materialIds: cards.map((c) => c.id) });
      setPicker(null);
      return;
    }
    if (picker?.purpose === "cost") {
      change({
        [picker.key]: cards.map((c) => c.id),
        ...(picker.key === "discardIds"
          ? { discard: "specific", discardCount: cards.length }
          : {}),
      });
      setPicker(null);
      return;
    }
    if (type === "pendulum") {
      change({ summons: [...(action.summons || []), ...cards.map(build)] });
    } else if (traits.includes(type) || type === "showHand") {
      change({
        [type === "showHand" ? "showIds" : "targetIds"]: cards.map((c) => c.id),
      });
    } else if (
      cards.length > 1 &&
      ["special", "move", "destroy", "set", "faceUp", "pendulumScale"].includes(
        type,
      )
    ) {
      const group = cards.map(build);
      change({ ...group[0], id: action.id, group });
    } else if (
      cards.length > 1 &&
      ["search", "draw", "discard"].includes(type)
    ) {
      const [first, ...also] = cards.map(build);
      change({ ...first, id: action.id, also });
    } else {
      const next = build(cards[0]);
      change({
        ...next,
        id: action.id,
        parts: action.parts,
        onSummon: action.onSummon,
        note: action.note,
        optional: action.optional,
        materialIds: action.materialIds,
        group: undefined,
        unknownDraw: false,
      });
    }
    setPicker(null);
    scrollNext();
  }
  const sourcePick = (zone) =>
    setPicker({
      title: zones[zone],
      cards: sourceCards(zone).filter(
        (c) =>
          !["synchro", "xyz", "link", "fusion"].includes(type) ||
          cardInfo(c).kind === fresh(type).kind,
      ),
      purpose: "source",
      multiple:
        !materials.includes(type) &&
        !["normal", "effect", "flip", "gemini"].includes(type),
    });
  const tapCard = (card) => {
    if (traits.includes(type) || type === "showHand") {
      const key = type === "showHand" ? "showIds" : "targetIds",
        ids = action[key] || [];
      change({
        [key]: ids.includes(card.id)
          ? ids.filter((v) => v !== card.id)
          : [...ids, card.id],
      });
    } else selectCards([card]);
  };
  function add(type, key) {
    const next = clone(action),
      child = fresh(type);
    if (key === "onSummon") {
      child.type = "effect";
      child.parts = [];
      child.target = action.target || action.id;
      child.source = action.dest;
      child.name = action.name;
      next.onSummon = child;
      setRoot(replace(root, path, next));
      setPath([...path, "onSummon"]);
    } else {
      next[key] = [...(next[key] || []), child];
      setRoot(replace(root, path, next));
      setPath([...path, key, next[key].length - 1]);
    }
    setChooser(null);
  }
  const back = () =>
    setPath(path.slice(0, path.at(-1) === "onSummon" ? -1 : -2));
  function commit() {
    if (path.length) {
      back();
      return;
    }
    const test = engine().compileRoute(
      { ...prefix, steps: [...prefix.steps, root] },
      [],
      true,
    );
    if (test.draftError) {
      setError(test.draftError);
      return;
    }
    onDone(root);
  }
  const moving = ![
    "effect",
    "skip",
    "end",
    "showHand",
    "pendulum",
    ...traits,
  ].includes(type);
  const canGroup = [
    "special",
    "move",
    "destroy",
    "set",
    "faceUp",
    "pendulumScale",
  ].includes(type);
  const allowedSelected =
    action.placement === "fixed" && action.slots?.length
      ? { zone: action.dest, slot: action.slots[0] }
      : null;
  const previewFrame =
    allowedSelected && selected?.name
      ? {
          ...frame,
          cards: [
            ...frame.cards.filter(
              (c) =>
                c.id !== selected.id &&
                !(
                  c.zone === allowedSelected.zone &&
                  c.slot === allowedSelected.slot
                ),
            ),
            {
              ...selected,
              zone: allowedSelected.zone,
              slot: allowedSelected.slot,
            },
          ],
        }
      : frame;
  return (
    <Modal
      title={operations[type]}
      onClose={onClose}
      wide
      footer={
        <>
          <ErrorLine>{error}</ErrorLine>
          <div className="button-row">
            {path.length > 0 && (
              <Button icon={ChevronLeft} variant="outline" onClick={back}>
                戻る
              </Button>
            )}
            <Button icon={Check} variant="primary" onClick={commit}>
              {path.length
                ? "この処理を反映"
                : type === "effect"
                  ? "1つの効果として確定"
                  : "手順を確定"}
            </Button>
          </div>
        </>
      }
    >
      {path.length > 0 && (
        <button className="text-btn breadcrumb" onClick={back}>
          <ChevronLeft size={15} />
          親の{path.includes("onSummon") ? "召喚時効果" : "処理"}に戻る
        </button>
      )}
      {!["skip", "end"].includes(type) && !action.group && (
        <section className="section">
          <div className="section-head">
            <h3>
              {type === "effect"
                ? "発動するカード"
                : traits.includes(type)
                  ? "変更するカード"
                  : "使うカード"}
            </h3>
            <select
              aria-label="移動元"
              value={action.source || "monster"}
              onChange={(e) =>
                change({
                  source: e.target.value,
                  target: undefined,
                  name: undefined,
                  materialIds: [],
                })
              }
            >
              {(traits.includes(type)
                ? [["field", "フィールド全体"], ...Object.entries(zones)]
                : Object.entries(zones)
              ).map(([v, label]) => (
                <option value={v} key={v}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <Board
            frame={frame}
            onCard={tapCard}
            onPile={sourcePick}
            selectedIDs={
              action.target
                ? [action.target]
                : action.targetIds || action.showIds || []
            }
            actor={type === "effect" ? selected : null}
          />
          <Button
            variant="outline"
            icon={Layers}
            onClick={() =>
              sourcePick(action.source === "field" ? "monster" : action.source)
            }
          >
            {" "}
            {zones[action.source] || "盤面"}のカードを選ぶ
          </Button>
          {selected?.name && selected.name !== "カード名未指定" && (
            <button
              className="selected-card-line"
              onClick={() => inspect(selected)}
            >
              <span className="action-thumb">
                <CardArt card={selected} />
              </span>
              <span>
                <small>{type === "effect" ? "発動元" : "選択中"}</small>
                <b>{selected.name}</b>
              </span>
              <Info size={18} />
            </button>
          )}
          {type === "draw" && (
            <label className="check">
              <input
                type="checkbox"
                checked={!!action.unknownDraw}
                onChange={(e) =>
                  change({
                    unknownDraw: e.target.checked,
                    name: e.target.checked ? undefined : action.name,
                    target: undefined,
                  })
                }
              />
              任意のカードをドロー
            </label>
          )}
        </section>
      )}
      {materials.includes(type) && (
        <section className="section divider" ref={materialRef}>
          <h3>素材にするモンスター</h3>
          <Board
            frame={frame}
            onCard={(c) => {
              const ids = action.materialIds || [];
              change({
                materialIds: ids.includes(c.id)
                  ? ids.filter((id) => id !== c.id)
                  : [...ids, c.id],
              });
            }}
            onPile={(zone) =>
              setPicker({
                title: `${zones[zone]}の素材`,
                cards: sourceCards(zone).filter((c) => !c.supply),
                purpose: "material",
                multiple: true,
              })
            }
            selectedIDs={action.materialIds || []}
          />
          <p className="muted small">
            {action.materialIds?.length || 0}体選択中
          </p>
        </section>
      )}
      {traits.includes(type) && (
        <section className="section divider">
          <h3>変更する内容</h3>
          {numeric.includes(type) ? (
            <div className="form-grid">
              <Field label="変動方法">
                <select
                  value={action.mode || "set"}
                  onChange={(e) => change({ mode: e.target.value })}
                >
                  <option value="set">この値にする</option>
                  <option value="add">この値を加える</option>
                  <option value="subtract">この値を下げる</option>
                  <option value="reset">元の値に戻す</option>
                </select>
              </Field>
              <Field label="値">
                <input
                  type="number"
                  value={action.value ?? 1}
                  onChange={(e) => change({ value: Number(e.target.value) })}
                />
              </Field>
            </div>
          ) : ["race", "attribute"].includes(type) ? (
            <Field label={operations[type]}>
              <select
                value={action.value || ""}
                onChange={(e) => change({ value: e.target.value })}
              >
                <option value="">選んでください</option>
                {(type === "race" ? races : attributes).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
          ) : type === "cardName" ? (
            <Field label="扱うカード名">
              <input
                value={action.value || ""}
                onChange={(e) => change({ value: e.target.value })}
              />
            </Field>
          ) : (
            <Field label={operations[type]}>
              <select
                value={String(
                  action.value ?? (type === "position" ? "attack" : "yes"),
                )}
                onChange={(e) => change({ value: e.target.value })}
              >
                {type === "position" ? (
                  <>
                    <option value="attack">攻撃表示</option>
                    <option value="defense">守備表示</option>
                  </>
                ) : (
                  <>
                    <option value="yes">有効にする</option>
                    <option value="no">解除する</option>
                  </>
                )}
              </select>
            </Field>
          )}
        </section>
      )}
      {type === "pendulum" && (
        <section className="section divider">
          <h3>同時に召喚するカード</h3>
          {(action.summons || []).map((c, i) => (
            <div className="editable-action" key={c.id}>
              <ActionOutline
                action={c}
                onEdit={() => setPath([...path, "summons", i])}
              />
              <IconButton
                icon={Trash2}
                label="召喚から外す"
                onClick={() =>
                  change({ summons: action.summons.filter((_, n) => n !== i) })
                }
              />
            </div>
          ))}
          <p className="muted small">
            手札・表側のEXデッキから選び、各カードの編集で置く場所を指定できます。
          </p>
        </section>
      )}
      {action.group ? (
        <section className="section divider">
          <h3>同時に行うカード</h3>
          {action.group.map((c, i) => (
            <div key={c.id} className="editable-action">
              <ActionOutline
                action={c}
                onEdit={() => setPath([...path, "group", i])}
              />
              <IconButton
                icon={Trash2}
                label="このカードを外す"
                onClick={() =>
                  (() => {
                    const group = action.group.filter((_, n) => n !== i);
                    setRoot(
                      replace(
                        root,
                        path,
                        group.length === 1
                          ? {
                              ...group[0],
                              parts: action.parts,
                              onSummon: action.onSummon,
                              note: action.note,
                            }
                          : { ...action, group },
                      ),
                    );
                  })()
                }
              />
            </div>
          ))}
          <Button
            icon={Plus}
            variant="outline"
            onClick={() => add(type, "group")}
          >
            カードを追加
          </Button>
        </section>
      ) : (
        moving && (
          <section className="section divider">
            <Field label="移動先">
              <select
                value={action.dest || ""}
                onChange={(e) =>
                  change({ dest: e.target.value, placement: "any", slots: [] })
                }
              >
                {Object.entries(zones).map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            {["monster", "extraZone", "spell", "fieldSpell"].includes(
              action.dest,
            ) && (
              <div ref={placementRef}>
                <div className="section-head">
                  <h3>置く場所</h3>
                  <button
                    className="text-btn"
                    onClick={() =>
                      change({ placement: "any", slots: [], slot: undefined })
                    }
                  >
                    空いている場所
                  </button>
                </div>
                <Board
                  frame={previewFrame}
                  allowed={options}
                  selectedSlot={allowedSelected}
                  onSlot={(zone, slot) =>
                    change({
                      dest: zone,
                      placement: "fixed",
                      slots: [slot],
                      slot,
                    })
                  }
                />
                <ErrorLine>
                  {action.target || action.name ? options.error : null}
                </ErrorLine>
              </div>
            )}
            {canGroup && (
              <Button
                icon={Plus}
                variant="outline"
                onClick={() => {
                  const first = clone(action);
                  delete first.onSummon;
                  delete first.parts;
                  const group = [
                    first,
                    {
                      ...fresh(type),
                      source: action.source,
                      dest: action.dest,
                    },
                  ];
                  change({ group, id: uid() });
                  setPath([...path, "group", 1]);
                }}
              >
                もう1枚を{type === "special" ? "同時召喚" : "追加"}
              </Button>
            )}
          </section>
        )
      )}
      {summons.includes(type) && (
        <section className="section divider">
          <h3>召喚成功時の効果</h3>
          {action.onSummon ? (
            <>
              <ActionOutline
                action={action.onSummon}
                onEdit={() => setPath([...path, "onSummon"])}
              />
              <button
                className="text-btn danger"
                onClick={() => change({ onSummon: undefined })}
              >
                召喚時効果を外す
              </button>
            </>
          ) : (
            <Button
              icon={Zap}
              variant="outline"
              onClick={() => add("effect", "onSummon")}
            >
              召喚成功時に効果を発動
            </Button>
          )}
        </section>
      )}
      {(type === "effect" || !path.length || action.parts?.length > 0) && (
        <section className="section divider">
          <h3>{type === "effect" ? "効果の処理" : "続けて行う処理"}</h3>
          {(action.parts || []).map((part, i) => (
            <div className="editable-action" key={part.id}>
              <span className="number-badge">{i + 1}</span>
              <ActionOutline
                action={part}
                onEdit={() => setPath([...path, "parts", i])}
              />
              <IconButton
                icon={Trash2}
                label={`処理${i + 1}を削除`}
                onClick={() =>
                  change({ parts: action.parts.filter((_, n) => n !== i) })
                }
              />
            </div>
          ))}
          <Button
            variant="outline"
            icon={Plus}
            onClick={() => setChooser("parts")}
          >
            処理を追加
          </Button>
        </section>
      )}
      {action.also?.length > 0 && (
        <section className="section">
          <h3>続けて選択したカード</h3>
          {action.also.map((a, i) => (
            <ActionOutline
              key={a.id}
              action={a}
              onEdit={() => setPath([...path, "also", i])}
            />
          ))}
        </section>
      )}
      <details className="advanced">
        <summary>メモ・スキップ・詳細設定</summary>
        <Field label="メモ">
          <textarea
            value={action.note || ""}
            onChange={(e) => change({ note: e.target.value })}
            placeholder="条件や注意点"
          />
        </Field>
        <label className="check">
          <input
            type="checkbox"
            checked={!!action.optional}
            onChange={(e) => change({ optional: e.target.checked })}
          />
          再生時にスキップできる
        </label>
        {!["skip", "end"].includes(type) && (
          <>
            <Field label="手札コスト">
              <select
                value={action.discard || "none"}
                onChange={(e) =>
                  change({
                    discard: e.target.value,
                    discardCount: action.discardCount || 1,
                  })
                }
              >
                <option value="none">なし</option>
                <option value="any">任意の手札</option>
                <option value="specific">指定したカード</option>
              </select>
            </Field>
            {action.discard === "specific" && (
              <Button
                variant="outline"
                onClick={() =>
                  setPicker({
                    title: "手札コスト",
                    cards: sourceCards("hand"),
                    purpose: "cost",
                    key: "discardIds",
                    multiple: true,
                  })
                }
              >
                手札を選ぶ（{action.discardIds?.length || 0}枚）
              </Button>
            )}
            {action.discard && action.discard !== "none" && (
              <Field label="コストの枚数">
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={action.discardCount || 1}
                  onChange={(e) =>
                    change({ discardCount: Number(e.target.value) })
                  }
                />
              </Field>
            )}
            <Button
              variant="outline"
              onClick={() =>
                setPicker({
                  title: "除外する発動コスト",
                  cards: frame.cards.filter((c) =>
                    ["grave", "monster", "extraZone", "hand"].includes(c.zone),
                  ),
                  purpose: "cost",
                  key: "banishIds",
                  multiple: true,
                })
              }
            >
              除外コストを選ぶ（{action.banishIds?.length || 0}枚）
            </Button>
          </>
        )}
      </details>
      {chooser && (
        <OperationPicker
          child
          onClose={() => setChooser(null)}
          onPick={(t) => add(t, chooser)}
        />
      )}{" "}
      {picker && (
        <CardPicker
          {...picker}
          initial={
            picker.purpose === "material"
              ? picker.cards.filter((c) => action.materialIds?.includes(c.id))
              : []
          }
          onClose={() => setPicker(null)}
          onDone={selectCards}
        />
      )}
    </Modal>
  );
}
