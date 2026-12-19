import React, { useState, useEffect } from "react";
import { ArrowLeft, Link2, Upload, Play } from "lucide-react";
import {
  Button,
  Modal,
  Field,
  ErrorLine,
  Section,
  Segments,
  CardButton,
  useCatalog,
} from "./ui";
import { parseImport, expanded, total } from "./model";
import { fetchNeuronDeck } from "./cloud";
import { isNeuronURL, normalizeNeuronURL } from "./neuron-url";
import { neuronLibrary } from "./neuron-import";
import { NeuronSource } from "./NeuronSource";

import { readSharedLink, sharedToken } from "./shared-link";

export function ImportDialog({ onClose, onDone, initialURL = "", onPlay }) {
  const [text, setText] = useState(initialURL),
    [mode, setMode] = useState("url"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [preview, setPreview] = useState(null),
    [zone, setZone] = useState("deck");
  const catalog = useCatalog();
  useEffect(() => {
    if (initialURL) submit();
  }, []);
  async function submit() {
    setBusy(true);
    setError("");
    try {
      if (preview) {
        if (preview.library.decks.some((d) => !d.title.trim()))
          throw Error("デッキ名を入力してください。");
        await onDone(preview.library);
        return;
      }
      if (sharedToken(text)) {
        const content = await readSharedLink(text);
        setPreview({
          library: parseImport(JSON.stringify(content.data), catalog.cards),
          unknown: [],
        });
      } else if (isNeuronURL(text)) {
        const recipe = await fetchNeuronDeck(normalizeNeuronURL(text));
        setPreview(neuronLibrary(recipe, catalog.cards));
      } else
        setPreview({ library: parseImport(text, catalog.cards), unknown: [] });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const deck =
    preview?.library.decks.length === 1 ? preview.library.decks[0] : null;
  return (
    <Modal
      title={preview ? "取り込む内容を確認" : "データを取り込む"}
      onClose={onClose}
      footer={
        <>
          <ErrorLine>{error}</ErrorLine>
          <Button
            variant="primary"
            icon={preview ? Upload : Link2}
            disabled={busy || !text.trim()}
            onClick={submit}
          >
            {busy
              ? preview
                ? "保存しています…"
                : "読み込んでいます…"
              : preview
                ? "ライブラリに追加"
                : "内容を確認"}
          </Button>
        </>
      }
    >
      {preview ? (
        <>
          <Button
            variant="ghost"
            icon={ArrowLeft}
            disabled={busy}
            onClick={() => {
              setPreview(null);
              setError("");
            }}
          >
            入力に戻る
          </Button>
          {deck ? (
            <>
              <Field label="デッキ名">
                <input
                  value={deck.title}
                  maxLength={120}
                  disabled={busy}
                  onChange={(e) =>
                    setPreview({
                      ...preview,
                      library: {
                        ...preview.library,
                        decks: [
                          {
                            ...deck,
                            title: e.target.value,
                            recipe: { ...deck.recipe, title: e.target.value },
                          },
                        ],
                      },
                    })
                  }
                />
              </Field>
              <div className="import-counts">
                {[
                  ["deck", "メイン"],
                  ["extra", "EX"],
                  ["side", "サイド"],
                ].map(([key, label]) => (
                  <span key={key}>
                    {label} <b>{total(deck.recipe, key)}</b>
                  </span>
                ))}
              </div>
              {deck.recipe.source?.kind === "neuron" && (
                <p className="muted">
                  ニューロンから取得しました。非公開のデッキとして追加します。
                </p>
              )}
              <NeuronSource recipe={deck.recipe} />
              {!!preview.unknown.length && (
                <p className="import-notice">
                  画像未登録のカードが{preview.unknown.length}
                  種類あります。カード名と枚数はそのまま取り込みます。
                </p>
              )}
              <Segments
                items={[
                  ["deck", "メイン"],
                  ["extra", "EX"],
                  ["side", "サイド"],
                ]}
                value={zone}
                onChange={setZone}
              />
              <div className="card-grid mat-grid">
                {expanded(deck.recipe, zone).map((card) => (
                  <CardButton key={card.id} card={card} />
                ))}
              </div>
              {!total(deck.recipe, zone) && (
                <p className="muted">この場所にはカードがありません。</p>
              )}
            </>
          ) : (
            <Section title="追加するデータ">
              <p>
                デッキ {preview.library.decks.length}件・展開／パーツ{" "}
                {preview.library.routes.length}件
              </p>
              {preview.library.routes.slice(0, 10).map((r) => (
                <div key={r.id}>
                  <p>{r.title}</p>
                  {onPlay && (
                    <Button icon={Play} onClick={() => onPlay(r)}>
                      再生する
                    </Button>
                  )}
                </div>
              ))}
            </Section>
          )}
          <p className="muted">今あるデッキ・展開は残したまま取り込みます。</p>
        </>
      ) : (
        <>
          <Segments
            items={[
              ["url", "共有URL"],
              ["file", "ファイル・テキスト"],
            ]}
            value={mode}
            onChange={(value) => {
              setMode(value);
              setText("");
              setError("");
            }}
          />
          {mode === "url" ? (
            <>
              <div className="import-intro">
                <Link2 size={28} />
                <h2>いつものデッキを、そのまま。</h2>
                <p>
                  ニューロンで公開したデッキの共有URLを貼り付けると、メイン・EX・サイドをまとめて取り込めます。
                </p>
              </div>
              <Field label="デッキの共有URL">
                <input
                  type="url"
                  value={text}
                  disabled={busy}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  onChange={(e) => {
                    setText(e.target.value);
                    setError("");
                  }}
                  placeholder="https://www.db.yugioh-card.com/…"
                />
              </Field>
              <p className="muted">
                ニューロンのデッキを公開し、共有メニューからURLをコピーしてください。テンクルの共有リンクにも対応しています。
              </p>
            </>
          ) : (
            <>
              <p className="muted">
                iOS版のJSON、YDKファイル、カード名のリストを取り込めます。
              </p>
              <Field label="ファイルを選ぶ">
                <input
                  type="file"
                  accept=".json,.ydk,.txt"
                  disabled={busy}
                  onChange={async (e) => {
                    const file = e.target.files[0];
                    if (!file) return;
                    if (file.size > 20 * 1024 * 1024) {
                      setError("20MB以下のファイルを選んでください。");
                      return;
                    }
                    setText(await file.text());
                    setError("");
                  }}
                />
              </Field>
              <Field label="JSON・カードリスト">
                <textarea
                  rows={8}
                  value={text}
                  disabled={busy}
                  onChange={(e) => {
                    setText(e.target.value);
                    setError("");
                  }}
                  placeholder={"#main\nカード名 ×3\n#extra\nカード名 ×1"}
                />
              </Field>
            </>
          )}
        </>
      )}
    </Modal>
  );
}
