import React, { useState } from "react";
import {
  Plus,
  Minus,
  Check,
  Search,
  Trash2,
  Layers,
  Image,
  Download,
  PenLine,
} from "lucide-react";
import {
  Modal,
  Button,
  Field,
  Segments,
  Section,
  CardPicker,
  CardButton,
  CardArt,
  CardDetail,
  Empty,
  IconButton,
  ErrorLine,
  useCatalog,
} from "./ui";
import { clone, total, expanded } from "./model";
import { download } from "./storage";
import { useStore } from "./store";
export function DeckEditor({ record, onClose, onSaved }) {
  const [deck, setDeck] = useState(() => clone(record)),
    [zone, setZone] = useState("deck"),
    [adding, setAdding] = useState(false),
    [selected, setSelected] = useState(null),
    [cover, setCover] = useState(false),
    [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  const { saveRecord } = useStore(),
    catalog = useCatalog();
  const rows = deck.recipe.cards?.[zone] || [];
  const copies = (name) =>
    Object.values(deck.recipe.cards)
      .flat()
      .filter((c) => c.name === name)
      .reduce((n, c) => n + c.count, 0);
  function changeCount(name, delta) {
    if (delta > 0 && copies(name) + delta > 3) return;
    const next = clone(deck),
      list = next.recipe.cards[zone];
    const index = list.findIndex((c) => c.name === name);
    if (index < 0 && delta > 0) list.push({ name, count: delta });
    else if (index >= 0) {
      list[index].count = Math.min(60, list[index].count + delta);
      if (list[index].count <= 0) list.splice(index, 1);
    }
    setDeck(next);
  }
  async function save() {
    if (!deck.title.trim()) {
      setError("デッキ名を入力してください。");
      return;
    }
    setSaving(true);
    try {
      const r = {
        ...deck,
        title: deck.title.trim(),
        recipe: { ...deck.recipe, title: deck.title.trim() },
      };
      await saveRecord("deck", r, record);
      onSaved?.(r);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal
      title="デッキを編集"
      onClose={onClose}
      wide
      footer={
        <>
          <ErrorLine>{error}</ErrorLine>
          <Button
            variant="primary"
            icon={Check}
            disabled={saving}
            onClick={save}
          >
            {saving ? "保存しています…" : "デッキを保存"}
          </Button>
        </>
      }
    >
      <Field label="デッキ名">
        <div className="input-icon">
          <PenLine size={19} />
          <input
            value={deck.title}
            onChange={(e) => setDeck({ ...deck, title: e.target.value })}
            placeholder="デッキ名を入力"
            maxLength={120}
          />
        </div>
      </Field>
      <div className="button-row">
        <Button variant="outline" icon={Search} onClick={() => setAdding(true)}>
          カードを追加
        </Button>
        <Button variant="outline" icon={Image} onClick={() => setCover(true)}>
          サムネイルを選ぶ
        </Button>
      </div>
      <Segments
        items={[
          ["deck", "メイン"],
          ["extra", "EX"],
          ["side", "サイド"],
        ]}
        value={zone}
        onChange={setZone}
      />
      <Section
        title={
          { deck: "メインデッキ", extra: "EXデッキ", side: "サイドデッキ" }[
            zone
          ]
        }
        meta={`${total(deck.recipe, zone)}枚`}
      >
        <div className="card-grid mat-grid">
          {expanded(deck.recipe, zone).map((c, i) => (
            <CardButton key={c.id} card={c} onClick={() => setSelected(c)} />
          ))}
        </div>
        {!rows.length && (
          <Empty
            title="カードを追加しましょう"
            action={
              <Button
                icon={Plus}
                variant="primary"
                onClick={() => setAdding(true)}
              >
                カードを追加
              </Button>
            }
          >
            カード名・読み・テーマから検索できます。
          </Empty>
        )}
      </Section>
      <Field label="メモ">
        <textarea
          value={deck.recipe.notes || ""}
          onChange={(e) =>
            setDeck({
              ...deck,
              recipe: { ...deck.recipe, notes: e.target.value },
            })
          }
          placeholder="デッキの狙いや、採用したカードの理由"
        />
      </Field>
      <Button
        variant="ghost"
        icon={Download}
        onClick={() => download(deck.title + ".json", deck.recipe)}
      >
        デッキをJSONで書き出す
      </Button>
      {adding && (
        <CardPicker
          title={`${{ deck: "メイン", extra: "EX", side: "サイド" }[zone]}に追加`}
          searchAll
          cards={catalog.cards.filter((c) => copies(c.name) < 3)}
          onClose={() => setAdding(false)}
          onDone={(cards) => {
            const next = clone(deck);
            for (const c of cards) {
              const row = next.recipe.cards[zone].find(
                (x) => x.name === c.name,
              );
              if (row) row.count++;
              else next.recipe.cards[zone].push({ name: c.name, count: 1 });
            }
            setDeck(next);
            setAdding(false);
          }}
        />
      )}
      {cover && (
        <CardPicker
          title="サムネイルを選ぶ（3枚まで）"
          limit={3}
          cards={[
            ...new Map(
              Object.values(deck.recipe.cards)
                .flat()
                .map((c) => [c.name, { ...c, id: c.name }]),
            ).values(),
          ]}
          onClose={() => setCover(false)}
          onDone={(cards) => {
            setDeck({
              ...deck,
              recipe: {
                ...deck.recipe,
                thumbnailCards: cards.map((c) => c.name),
              },
            });
            setCover(false);
          }}
        />
      )}
      {selected && (
        <DeckCardControl
          card={selected}
          maximum={
            3 -
            copies(selected.name) +
            (rows.find((r) => r.name === selected.name)?.count || 0)
          }
          count={rows.find((r) => r.name === selected.name)?.count || 0}
          onChange={(delta) => changeCount(selected.name, delta)}
          onRemove={() => {
            changeCount(selected.name, -60);
            setSelected(null);
          }}
          onClose={() => setSelected(null)}
        />
      )}
    </Modal>
  );
}
function DeckCardControl({
  card,
  count,
  maximum,
  onChange,
  onRemove,
  onClose,
}) {
  const [detail, setDetail] = useState(false);
  return (
    <Modal
      title={card.name}
      onClose={onClose}
      footer={
        <div className="button-row">
          <Button variant="outline danger" icon={Trash2} onClick={onRemove}>
            このカードを削除
          </Button>
          <Button variant="primary" icon={Check} onClick={onClose}>
            完了
          </Button>
        </div>
      }
    >
      <button
        className="center-card"
        onClick={() => setDetail(true)}
        aria-label="カードの効果を確認"
      >
        <CardArt card={card} full />
      </button>
      <div className="quantity">
        <IconButton
          icon={Minus}
          label="1枚減らす"
          disabled={count <= 1}
          onClick={() => onChange(-1)}
        />
        <strong>
          {count}
          <small>枚</small>
        </strong>
        <IconButton
          icon={Plus}
          label="1枚増やす"
          disabled={count >= maximum}
          onClick={() => onChange(1)}
        />
      </div>
      <Button variant="outline" onClick={() => setDetail(true)}>
        効果・カード詳細を見る
      </Button>
      {detail && <CardDetail card={card} onClose={() => setDetail(false)} />}
    </Modal>
  );
}
