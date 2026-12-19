import React, { useEffect, useState } from "react";
import { Check, Copy, Link2, Share2 } from "lucide-react";
import { Button, ErrorLine, Modal } from "./ui";
import { createSharedLink } from "./shared-link";

export function ShareDialog({ kind, data, onClose }) {
  const [url, setURL] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [copied, setCopied] = useState(false);
  async function create() {
    setBusy(true);
    setError("");
    try {
      setURL(await createSharedLink(kind, data));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    create();
  }, []);
  return (
    <Modal title="共有リンク" onClose={onClose}>
      <h2>{data.title}</h2>
      <p className="muted">
        リンクを知っている人が閲覧・取り込みできます。作成時点の内容を共有します。
      </p>
      {busy && <p role="status">リンクを作成しています…</p>}
      <ErrorLine>{error}</ErrorLine>
      {error && (
        <Button icon={Link2} onClick={create} disabled={busy}>
          再試行
        </Button>
      )}
      {url && (
        <>
          <input
            className="share-url"
            aria-label="共有リンク"
            value={url}
            readOnly
            onFocus={(e) => e.target.select()}
          />
          <Button
            variant="primary"
            icon={copied ? Check : Copy}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                setCopied(true);
              } catch {
                setError("リンク欄を選択してコピーしてください。");
              }
            }}
          >
            {copied ? "コピーしました" : "リンクをコピー"}
          </Button>
          {navigator.share && (
            <Button
              icon={Share2}
              onClick={async () => {
                try {
                  await navigator.share({ url });
                } catch (e) {
                  if (e.name !== "AbortError")
                    setError("リンクをコピーして共有してください。");
                }
              }}
            >
              共有する
            </Button>
          )}
        </>
      )}
    </Modal>
  );
}
