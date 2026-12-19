import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Play,
  Save,
  Undo2,
  Redo2,
  Scissors,
  Layers,
  Trash2,
  ChevronUp,
  ChevronDown,
  Edit3,
  Check,
  Settings2,
  GitBranch,
  Image,
  BookOpen,
} from "lucide-react";
import {
  Modal,
  Button,
  IconButton,
  Field,
  Section,
  Segments,
  Board,
  CardPicker,
  CardButton,
  ConditionEditor,
  ErrorLine,
  Empty,
  CardArt,
} from "./ui";
import { OperationPicker, ActionEditor, ActionOutline } from "./ActionEditor";
import {
  engine,
  preview,
  cardInfo,
  fresh,
  conditionalCard,
  zones,
  actionTitle,
  coverNames,
} from "./catalog";
import { clone, uid, routeWithDeck, expanded } from "./model";
import { useStore } from "./store";
import { read, write, download } from "./storage";
export function RouteEditor({ record, onClose, onPlay }) {
  const store = useStore(),
    [row, setRow] = useState(() => clone(record)),
    [operation, setOperation] = useState(false),
    [editing, setEditing] = useState(null),
    [handPicker, setHandPicker] = useState(false),
    [condition, setCondition] = useState(null),
    [start, setStart] = useState(false),
    [extract, setExtract] = useState(false),
    [inserting, setInserting] = useState(false),
    [cover, setCover] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState("下書き保存中"),
    [focus, setFocus] = useState(null),
    [history, setHistory] = useState([]),
    [future, setFuture] = useState([]),
    [branch, setBranch] = useState(false);
  const baseline = useRef(store.library.routes.find((r) => r.id === record.id)),
    timer = useRef(),
    mounted = useRef(true),
    ref = useRef(row);
  ref.current = row;
  const route = routeWithDeck(row, store.library),
    resolved = useMemo(() => {
      try {
        return engine().resolveRoute(route);
      } catch {
        return route;
      }
    }, [row, store.library]);
  const plan = useMemo(() => preview(resolved), [row, store.library]),
    frame =
      focus == null
        ? plan.frames.at(-1)
        : plan.frames.filter((f) => f.step <= focus).at(-1) || plan.frames[0];
  async function draft(value) {
    const drafts = await read("drafts:" + store.owner, {});
    drafts[value.id] = { record: value, updatedAt: new Date().toISOString() };
    await write("drafts:" + store.owner, drafts);
  }
  useEffect(() => {
    setSaved("下書き保存中");
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () =>
        draft(row)
          .then(() => setSaved("下書き保存済み"))
          .catch(() => setSaved("保存できません。空き容量を確認してください")),
      350,
    );
    return () => clearTimeout(timer.current);
  }, [row]);
  useEffect(
    () => () => {
      mounted.current = false;
      clearTimeout(timer.current);
    },
    [],
  );
  const update = (definition) => {
    setHistory((h) => [...h.slice(-29), clone(row)]);
    setFuture([]);
    setRow({ ...row, definition });
  };
  const stepsChange = (steps) =>
    update(engine().writeActiveSteps(row.definition, steps));
  async function close() {
    try {
      clearTimeout(timer.current);
      await draft(ref.current);
      onClose();
    } catch (e) {
      setError(
        "下書きを保存できませんでした。JSON書き出しで保管してください。",
      );
    }
  }
  async function save(play = false) {
    if (!row.title.trim()) {
      setError("展開名を入力してください。");
      return;
    }
    try {
      clearTimeout(timer.current);
      const value = {
        ...row,
        definition: { ...row.definition, title: row.title },
      };
      await store.saveRecord("route", value, baseline.current);
      const drafts = await read("drafts:" + store.owner, {});
      delete drafts[row.id];
      await write("drafts:" + store.owner, drafts);
      baseline.current = value;
      if (play) onPlay(value);
      else onClose();
    } catch (e) {
      setError(e.message);
    }
  }
  function actionSaved(action) {
    const next = clone(resolved.steps);
    if (editing.index >= next.length) next.push(action);
    else next[editing.index] = action;
    stepsChange(next);
    setFocus(editing.index + 1);
    setEditing(null);
  }
  function removeStep(index) {
    const steps = resolved.steps.filter((_, i) => i !== index);
    if (row.definition.branchID) {
      const original = clone(row.definition),
        branch = original.branches.find((b) => b.id === original.branchID);
      const parent = engine().resolveRoute({
        ...original,
        branchID: branch.parentID,
      });
      const fork = Math.min(
        index,
        branch.fork ??
          parent.steps.findIndex((s) => s.id === branch.afterStepID) + 1,
      );
      branch.fork = Math.max(0, fork);
      branch.afterStepID = fork > 0 ? parent.steps[fork - 1].id : undefined;
      branch.steps = steps.slice(fork);
      update(original);
    } else {
      const next = clone(row.definition);
      for (const b of next.branches || []) {
        if (b.afterStepID === resolved.steps[index].id) {
          b.fork = index;
          b.afterStepID = index > 0 ? resolved.steps[index - 1].id : undefined;
          b.steps = [resolved.steps[index], ...b.steps];
        }
      }
      next.steps = steps;
      update(next);
    }
  }
  const hand = row.definition.hand || [];
  return (
    <Modal
      title={row.definition.part ? "パーツを編集" : "展開を編集"}
      onClose={close}
      wide
      className="route-editor"
      footer={
        <>
          <ErrorLine>{error}</ErrorLine>
          {error && (
            <Button
              variant="outline"
              onClick={() => download(row.title + ".json", row.definition)}
            >
              JSONで書き出す
            </Button>
          )}
          <div className="button-row">
            <Button
              variant="outline"
              icon={Play}
              onClick={() => onPlay({ ...row, definition: route }, true)}
            >
              プレビュー
            </Button>
            <Button variant="primary" icon={Save} onClick={() => save(false)}>
              保存する
            </Button>
          </div>
        </>
      }
    >
      <div className="editor-toolbar">
        <span className="small muted">{saved}</span>
        <div>
          <IconButton
            icon={Undo2}
            label="元に戻す"
            disabled={!history.length}
            onClick={() => {
              setFuture([clone(row), ...future]);
              setRow(history.at(-1));
              setHistory(history.slice(0, -1));
            }}
          />
          <IconButton
            icon={Redo2}
            label="やり直す"
            disabled={!future.length}
            onClick={() => {
              setHistory([...history, clone(row)]);
              setRow(future[0]);
              setFuture(future.slice(1));
            }}
          />
          <IconButton
            icon={Image}
            label="サムネイルを選ぶ"
            onClick={() => setCover(true)}
          />
        </div>
      </div>
      <Field label="展開名">
        <input
          value={row.title}
          onChange={(e) =>
            setRow({
              ...row,
              title: e.target.value,
              definition: { ...row.definition, title: e.target.value },
            })
          }
          placeholder="展開名を入力"
          maxLength={160}
        />
      </Field>
      <details className="advanced">
        <summary>デッキ・テーマ・メモ</summary>
        <Field label="紐づけるデッキ">
          <select
            value={row.deck_id || ""}
            onChange={(e) =>
              setRow({ ...row, deck_id: e.target.value || null })
            }
          >
            <option value="">紐づけなし</option>
            {store.library.decks.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="テーマ">
          <input
            value={row.definition.theme || ""}
            onChange={(e) =>
              update({ ...row.definition, theme: e.target.value })
            }
          />
        </Field>
        <Field label="メモ">
          <textarea
            value={row.definition.notes || ""}
            onChange={(e) =>
              update({ ...row.definition, notes: e.target.value })
            }
          />
        </Field>
      </details>
      <div className="route-workspace">
        <div className="route-main">
          {row.definition.startingBoard ? (
            <Section
              title="開始盤面"
              action={
                <IconButton
                  icon={Edit3}
                  label="開始盤面を編集"
                  onClick={() => setStart(true)}
                />
              }
            >
              <Board
                frame={plan.frames[0]}
                onCard={() => setStart(true)}
                onPile={() => setStart(true)}
                onSlot={() => setStart(true)}
              />
            </Section>
          ) : (
            <Section title="初手" meta={`${hand.length}枚`}>
              <div className="opening-hand">
                {hand
                  .slice()
                  .sort((a, b) => Number(!!a.any) - Number(!!b.any))
                  .map((c) => (
                    <div key={c.id}>
                      <CardButton
                        card={c}
                        onClick={() =>
                          c.any
                            ? setCondition({ card: c })
                            : setHandPicker(true)
                        }
                      />
                      <button
                        className="remove-card"
                        aria-label={`${c.name}を初手から外す`}
                        onClick={() =>
                          update({
                            ...row.definition,
                            hand: hand.filter((v) => v.id !== c.id),
                          })
                        }
                      >
                        −
                      </button>
                    </div>
                  ))}
              </div>
              <div className="button-row">
                <Button
                  variant="outline"
                  icon={Layers}
                  onClick={() => setHandPicker(true)}
                >
                  デッキから選ぶ
                </Button>
                <Button
                  variant="outline"
                  icon={Plus}
                  onClick={() => setCondition({})}
                >
                  任意カード
                </Button>
              </div>
            </Section>
          )}
          <div className="section-head">
            <h2>展開手順</h2>
            <span>{resolved.steps.length}手順</span>
            <IconButton
              icon={GitBranch}
              label="分岐を管理"
              onClick={() => setBranch(true)}
            />
          </div>
          {row.definition.branches?.length > 0 && (
            <Field label="ルート">
              <select
                value={row.definition.branchID || ""}
                onChange={(e) =>
                  update({
                    ...row.definition,
                    branchID: e.target.value || undefined,
                  })
                }
              >
                <option value="">基本ルート</option>
                {row.definition.branches.map((b) => (
                  <option value={b.id} key={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <div className="steps-list">
            {resolved.steps.map((step, i) => (
              <article
                key={step.id}
                className={`step-row ${focus === i + 1 ? "active" : ""}`}
              >
                <button
                  className="step-number"
                  aria-label={`手順${i + 1}の盤面`}
                  onClick={() => setFocus(i + 1)}
                >
                  {String(i + 1).padStart(2, "0")}
                </button>
                <div className="step-content">
                  <ActionOutline
                    action={step}
                    onEdit={() => setEditing({ action: step, index: i })}
                  />
                  <div className="step-actions">
                    <button
                      onClick={() => setEditing({ action: step, index: i })}
                    >
                      <Edit3 size={14} />
                      編集
                    </button>
                    <button
                      aria-label={`手順${i + 1}を上へ`}
                      disabled={!i}
                      onClick={() => {
                        const list = clone(resolved.steps);
                        [list[i - 1], list[i]] = [list[i], list[i - 1]];
                        stepsChange(list);
                      }}
                    >
                      <ChevronUp size={17} />
                    </button>
                    <button
                      aria-label={`手順${i + 1}を下へ`}
                      disabled={i === resolved.steps.length - 1}
                      onClick={() => {
                        const list = clone(resolved.steps);
                        [list[i + 1], list[i]] = [list[i], list[i + 1]];
                        stepsChange(list);
                      }}
                    >
                      <ChevronDown size={17} />
                    </button>
                    <button
                      aria-label={`手順${i + 1}を削除`}
                      onClick={() => removeStep(i)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          {!resolved.steps.length && (
            <Empty icon={BookOpen} title="初手から、最初の一手を。">
              召喚・効果・移動を盤面で記録します。
            </Empty>
          )}
          <Button
            variant="primary"
            icon={Plus}
            onClick={() => setOperation(true)}
          >
            手順を追加
          </Button>
          <div className="button-row">
            <Button
              variant="outline"
              icon={Layers}
              onClick={() => setInserting(true)}
            >
              パーツを挿入
            </Button>
            <Button
              variant="outline"
              icon={Scissors}
              disabled={!resolved.steps.length}
              onClick={() => setExtract(true)}
            >
              パーツに保存
            </Button>
          </div>
        </div>
        <aside className="editor-board">
          <Section
            title={focus == null ? "ここまでの盤面" : `手順${focus}の盤面`}
            meta={`${frame?.step || 0}手順反映`}
            action={
              focus != null && (
                <button className="text-btn" onClick={() => setFocus(null)}>
                  最後へ
                </button>
              )
            }
          >
            <Board frame={frame} />
            <ErrorLine>{plan.draftError}</ErrorLine>
          </Section>
        </aside>
      </div>
      {operation && (
        <OperationPicker
          onClose={() => setOperation(false)}
          onPick={(type) => {
            setOperation(false);
            setEditing({ action: fresh(type), index: resolved.steps.length });
          }}
        />
      )}
      {editing && (
        <ActionEditor
          initial={editing.action}
          prefix={{
            ...resolved,
            steps: resolved.steps.slice(0, editing.index),
          }}
          onDone={actionSaved}
          onClose={() => setEditing(null)}
        />
      )}
      {handPicker && (
        <CardPicker
          title="初手に追加"
          cards={
            route.importedDeck
              ? expanded(route.importedDeck, "deck").filter((c) => {
                  const used = hand.filter((h) => h.name === c.name).length;
                  return Number(c.id.split("-").at(-1)) >= used;
                })
              : undefined
          }
          searchAll={!route.importedDeck}
          onClose={() => setHandPicker(false)}
          onDone={(cards) => {
            update({
              ...row.definition,
              hand: [
                ...hand,
                ...cards.map((c) => ({
                  id: uid(),
                  name: c.name,
                  image: c.image,
                })),
              ],
            });
            setHandPicker(false);
          }}
        />
      )}
      {condition && (
        <ConditionEditor
          initial={condition.card?.condition || {}}
          onClose={() => setCondition(null)}
          onDone={(card) => {
            update({
              ...row.definition,
              hand: condition.card
                ? hand.map((c) =>
                    c.id === condition.card.id ? { ...card, id: c.id } : c,
                  )
                : [...hand, card],
            });
            setCondition(null);
          }}
        />
      )}
      {start && (
        <StartingBoard
          route={route}
          onClose={() => setStart(false)}
          onDone={(board) => {
            update({
              ...row.definition,
              startingBoard: board,
              part: row.definition.part
                ? {
                    ...row.definition.part,
                    requirements: (row.definition.part.requirements || [])
                      .filter((r) => board.some((c) => c.id === r.id))
                      .map((r) => ({
                        ...r,
                        condition: board.find((c) => c.id === r.id)?.condition,
                        ...(board.find((c) => c.id === r.id)?.generic
                          ? {
                              strictName: false,
                              flexible: true,
                              mode: "any",
                              level: null,
                              rank: null,
                              category: "any",
                              attribute: null,
                              race: null,
                            }
                          : {}),
                      })),
                  }
                : undefined,
            });
            setStart(false);
          }}
        />
      )}
      {extract && (
        <ExtractPart
          route={resolved}
          onClose={() => setExtract(false)}
          onDone={async (part) => {
            await store.saveRecord("route", {
              id: uid(),
              title: part.title,
              deck_id: null,
              definition: part,
              visibility: "private",
            });
            setExtract(false);
            setSaved("パーツを保存しました");
          }}
        />
      )}
      {inserting && (
        <InsertPart
          route={resolved}
          parts={store.library.routes.filter((r) => r.definition.part)}
          onClose={() => setInserting(false)}
          onDone={(next) => {
            stepsChange(next.steps);
            setInserting(false);
          }}
        />
      )}
      {cover && (
        <CardPicker
          title="サムネイルを選ぶ"
          limit={3}
          cards={[
            ...new Map(
              [
                ...hand,
                ...resolved.steps.flatMap((s) => [s, ...(s.parts || [])]),
              ]
                .filter((c) => c.name && !c.any)
                .map((c) => [c.name, { ...c, id: c.name }]),
            ).values(),
          ]}
          onClose={() => setCover(false)}
          onDone={(cards) => {
            update({
              ...row.definition,
              thumbnailCards: cards.map((c) => c.name),
            });
            setCover(false);
          }}
        />
      )}
      {branch && (
        <BranchDialog
          route={row.definition}
          step={focus ?? resolved.steps.length}
          onClose={() => setBranch(false)}
          onDone={(next) => {
            update(next);
            setBranch(false);
          }}
        />
      )}
    </Modal>
  );
}
function BranchDialog({ route, step, onClose, onDone }) {
  const [name, setName] = useState("別の展開");
  return (
    <Modal
      title="ここから分岐を作る"
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          icon={GitBranch}
          disabled={!name.trim()}
          onClick={() => {
            const line = engine().resolveRoute(route).steps,
              id = uid(),
              b = {
                id,
                title: name,
                parentID: route.branchID,
                fork: step,
                afterStepID: line[step - 1]?.id,
                steps: [],
              };
            onDone({
              ...route,
              branches: [...(route.branches || []), b],
              branchID: id,
            });
          }}
        >
          分岐を作る
        </Button>
      }
    >
      <p>手順{step}までを共通にして、新しい展開を追加します。</p>
      <Field label="分岐名">
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
    </Modal>
  );
}
function ExtractPart({ route, onClose, onDone }) {
  const [from, setFrom] = useState(1),
    [to, setTo] = useState(route.steps.length),
    [title, setTitle] = useState(route.title + "のパーツ"),
    [note, setNote] = useState(""),
    [error, setError] = useState("");
  return (
    <Modal
      title="展開パーツに保存"
      onClose={onClose}
      footer={
        <>
          <ErrorLine>{error}</ErrorLine>
          <Button
            variant="primary"
            icon={Scissors}
            onClick={() => {
              try {
                onDone(engine().extractPart(route, from, to, title, note));
              } catch (e) {
                setError(e.message);
              }
            }}
          >
            パーツを保存
          </Button>
        </>
      }
    >
      <h2>使える手順を、ひとつのパーツに。</h2>
      <div className="form-grid">
        <Field label="開始する手順">
          <input
            type="number"
            min="1"
            max={to}
            value={from}
            onChange={(e) =>
              setFrom(Math.max(1, Math.min(to, Number(e.target.value))))
            }
          />
        </Field>
        <Field label="終了する手順">
          <input
            type="number"
            min={from}
            max={route.steps.length}
            value={to}
            onChange={(e) =>
              setTo(
                Math.max(
                  from,
                  Math.min(route.steps.length, Number(e.target.value)),
                ),
              )
            }
          />
        </Field>
      </div>
      <section className="panel">
        <ActionOutline action={route.steps[from - 1]} />
        {from !== to && (
          <>
            <div className="divider-label">から</div>
            <ActionOutline action={route.steps[to - 1]} />
          </>
        )}
      </section>
      <Field label="パーツ名">
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field label="開始条件・注意点">
        <textarea value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <p className="muted">
        切り出した手順が使うカードを、元の場所に保持します。保存したパーツの開始盤面で、不要なカードの削除や任意カードへの変更ができます。
      </p>
    </Modal>
  );
}
function InsertPart({ route, parts, onClose, onDone }) {
  const [error, setError] = useState("");
  const choices = useMemo(() => {
    try {
      return engine().partSuggestions(
        route,
        route.steps.length,
        parts.map((r) => ({ id: r.id, title: r.title, route: r.definition })),
      );
    } catch (e) {
      return [];
    }
  }, [route, parts]);
  return (
    <Modal title="保存したパーツを挿入" onClose={onClose}>
      <ErrorLine>{error}</ErrorLine>
      {!parts.length && (
        <Empty title="保存したパーツはありません">
          展開から手順の範囲を選び、パーツとして保存できます。
        </Empty>
      )}
      {choices.map((p) => (
        <section className="panel" key={p.id}>
          <h3>{p.title}</h3>
          <p className={p.ready ? "success" : "muted"}>
            {p.ready ? "今の盤面から使えます" : p.issue}
          </p>
          <Button
            variant="outline"
            disabled={!p.ready}
            onClick={() => {
              try {
                onDone(
                  engine().insertPart(
                    route,
                    route.steps.length,
                    parts.find((r) => r.id === p.id).definition,
                    p.bindings,
                    uid(),
                    true,
                  ),
                );
              } catch (e) {
                setError(e.message);
              }
            }}
          >
            このパーツを挿入
          </Button>
        </section>
      ))}
    </Modal>
  );
}
export function StartingBoard({ route, onClose, onDone }) {
  const [cards, setCards] = useState(() => clone(route.startingBoard || [])),
    [pile, setPile] = useState(null),
    [target, setTarget] = useState(null),
    [choose, setChoose] = useState(false),
    [condition, setCondition] = useState(false),
    [warning, setWarning] = useState(null);
  const frame = { cards, counts: {} };
  const add = (c) => {
    const zone = target?.zone || pile || "hand",
      slot = target?.slot;
    const next = {
      ...c,
      id: c.id || uid(),
      zone,
      slot,
      origin: zone === "extra" ? "extra" : "deck",
    };
    setCards((prev) =>
      slot
        ? [...prev.filter((c) => !(c.zone === zone && c.slot === slot)), next]
        : [...prev, next],
    );
  };
  function remove(c) {
    const references = JSON.stringify(route.steps);
    if (references.includes(c.id)) {
      setWarning(c);
      return;
    }
    setCards(cards.filter((x) => x.id !== c.id));
    setTarget(null);
  }
  return (
    <Modal
      title="開始盤面を編集"
      onClose={onClose}
      wide
      footer={
        <Button variant="primary" icon={Check} onClick={() => onDone(cards)}>
          この開始盤面を反映
        </Button>
      }
    >
      <p className="muted">
        場所をタップして追加・変更します。必要なカードだけを残せます。
      </p>
      <Board
        frame={frame}
        onCard={(c) => {
          setTarget(c);
          setPile(null);
        }}
        onSlot={(zone, slot) => {
          setTarget(
            cards.find((c) => c.zone === zone && c.slot === slot) || {
              zone,
              slot,
            },
          );
          setPile(null);
        }}
        onPile={(zone) => {
          setPile(zone);
          setTarget(null);
        }}
      />
      <Button
        icon={Plus}
        variant="outline"
        onClick={() => {
          setPile("hand");
          setTarget(null);
        }}
      >
        手札を編集
      </Button>
      {(pile || target) && (
        <section className="panel">
          <h3>
            {zones[target?.zone || pile]}
            {target?.slot ? ` ${target.slot}番` : ""}
          </h3>
          {target?.name ? (
            <>
              <div className="action-summary">
                <span className="action-thumb">
                  <CardArt card={target} />
                </span>
                <b>{target.name}</b>
              </div>
              <div className="button-row">
                <Button variant="outline" onClick={() => setCondition(true)}>
                  任意カードに変更
                </Button>
                <Button
                  variant="outline danger"
                  icon={Trash2}
                  onClick={() => remove(target)}
                >
                  削除
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="card-grid">
                {cards
                  .filter((c) => c.zone === pile)
                  .map((c) => (
                    <CardButton
                      key={c.id}
                      card={c}
                      onClick={() => setTarget(c)}
                    />
                  ))}
              </div>
              <div className="button-row">
                <Button
                  icon={Plus}
                  variant="outline"
                  onClick={() => setChoose(true)}
                >
                  カードを追加
                </Button>
                <Button
                  icon={Plus}
                  variant="outline"
                  onClick={() => setCondition(true)}
                >
                  任意カード
                </Button>
              </div>
            </>
          )}
        </section>
      )}
      {choose && (
        <CardPicker
          title="開始盤面に追加"
          cards={
            route.importedDeck
              ? expanded(
                  route.importedDeck,
                  (pile || target?.zone) === "extra" ? "extra" : "deck",
                )
              : undefined
          }
          searchAll={!route.importedDeck}
          multiple={!target?.slot}
          onClose={() => setChoose(false)}
          onDone={(selected) => {
            for (const c of selected) add({ ...c, id: uid() });
            setChoose(false);
          }}
        />
      )}
      {condition && (
        <ConditionEditor
          initial={target?.condition || {}}
          onClose={() => setCondition(false)}
          onDone={(c) => {
            if (target?.id)
              setCards(
                cards.map((old) =>
                  old.id === target.id
                    ? {
                        ...old,
                        ...c,
                        id: old.id,
                        zone: old.zone,
                        slot: old.slot,
                      }
                    : old,
                ),
              );
            else add(c);
            setCondition(false);
            setTarget(null);
          }}
        />
      )}
      {warning && (
        <Modal
          title="手順で使われているカードです"
          onClose={() => setWarning(null)}
          footer={
            <div className="button-row">
              <Button variant="outline" onClick={() => setWarning(null)}>
                残す
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setCards(cards.filter((c) => c.id !== warning.id));
                  setTarget(null);
                  setWarning(null);
                }}
              >
                削除する
              </Button>
            </div>
          }
        >
          <p>
            {warning.name}
            は召喚・効果・素材などで参照されています。削除後に該当する手順を調整してください。
          </p>
        </Modal>
      )}
    </Modal>
  );
}
