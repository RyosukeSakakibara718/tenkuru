import React, { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { neuronSource } from "./neuron-url";
export function NeuronSource({ recipe }) {
  const source = neuronSource(recipe),
    [copied, setCopied] = useState(false),
    [error, setError] = useState("");
  if (!source) return null;
  return (
    <div className="neuron-source">
      {source.deckCode ? (
        <button
          className="neuron-code"
          aria-label={`デッキコード ${source.deckCode} をコピー`}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(source.deckCode);
              setCopied(true);
              setError("");
            } catch {
              setError("コードを選択してコピーしてください。");
            }
          }}
        >
          <span>
            <small>{copied ? "コピーしました" : "デッキコード"}</small>
            <strong>{source.deckCode}</strong>
          </span>
          {copied ? <Check size={15} /> : <Copy size={15} />}
        </button>
      ) : (
        <small>取り込み元</small>
      )}
      <a href={source.url} target="_blank" rel="noopener noreferrer">
        <ExternalLink size={15} />
        ニューロンで見る
      </a>
      {error && <small role="status">{error}</small>}
    </div>
  );
}
