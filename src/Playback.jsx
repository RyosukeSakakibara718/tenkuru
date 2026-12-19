import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  SkipForward,
  RotateCcw,
  List,
  Check,
  ArrowLeft,
  GitBranch,
} from "lucide-react";
import {
  Modal,
  Board,
  Button,
  IconButton,
  ErrorLine,
  CardButton,
  Empty,
} from "./ui";
import { preview, engine, zones, pileCards } from "./catalog";
import { routeWithDeck } from "./model";
import { useStore } from "./store";
export function Playback({ record, onClose, temporary = false }) {
  const store = useStore(),
    [skipped, setSkipped] = useState([]),
    route = useMemo(
      () => routeWithDeck(record, store.library),
      [record, store.library.decks],
    );
  const plan = useMemo(() => {
    try {
      return engine().compileRoute(route, skipped, true);
    } catch (e) {
      return { ...preview(route), draftError: e.message };
    }
  }, [route, skipped]);
  const [position, setPosition] = useState(() =>
      !temporary && store.library.playback?.route_id === record.id
        ? store.library.playback.position
        : 0,
    ),
    [playing, setPlaying] = useState(false),
    [steps, setSteps] = useState(false),
    [pile, setPile] = useState(null);
  const root = useRef(),
    before = useRef(null),
    current = useRef(position),
    saveTimer = useRef();
  const index = Math.min(position, plan.frames.length - 1),
    frame = plan.frames[index],
    last = index >= plan.frames.length - 1;
  const locate = (card) =>
    root.current?.querySelector(
      card.zone === "hand"
        ? `[data-card-id="${CSS.escape(card.id)}"]`
        : `[data-zone="${card.zone}"]${card.slot ? `[data-slot="${card.slot}"]` : ""}`,
    );
  function go(next, automatic = false) {
    if (!automatic) {
      stepRunning.current = false;
      setPlaying(false);
    }
    before.current = [
      ...(root.current?.querySelectorAll("[data-zone], [data-card-id]") || []),
    ].map((el) => ({
      zone: el.dataset.zone,
      slot: el.dataset.slot,
      id: el.dataset.cardId,
      rect: el.getBoundingClientRect(),
    }));
    setPosition(Math.max(0, Math.min(next, plan.frames.length - 1)));
  }
  useLayoutEffect(() => {
    current.current = index;
    const old = before.current;
    before.current = null;
    if (!old || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const floating = [];
    for (const t of frame.transitions || []) {
      const from =
          old.find((x) => x.id === t.from.id) ||
          old.find(
            (x) =>
              x.zone === t.from.zone &&
              (!t.from.slot || Number(x.slot) === t.from.slot),
          ),
        dest = locate(t.to)?.getBoundingClientRect();
      if (!from || !dest || !t.to.image) continue;
      const img = document.createElement("img");
      img.src = t.to.image;
      img.className = "moving-card";
      Object.assign(img.style, {
        position: "fixed",
        left: from.rect.left + "px",
        top: from.rect.top + "px",
        width: from.rect.width + "px",
        height: from.rect.height + "px",
      });
      root.current.closest("dialog").append(img);
      const animation = img.animate(
        [
          { transform: "translate(0,0) scale(1)", opacity: 1 },
          {
            transform: `translate(${dest.left - from.rect.left}px,${dest.top - from.rect.top}px) scale(${dest.width / from.rect.width},${dest.height / from.rect.height})`,
            opacity: 1,
          },
        ],
        { duration: 420, easing: "cubic-bezier(.2,.7,.2,1)", fill: "forwards" },
      );
      animation.onfinish = () => img.remove();
      floating.push(img);
    }
    return () => floating.forEach((el) => el.remove());
  }, [index]);
  useEffect(() => {
    clearTimeout(saveTimer.current);
    if (!temporary && store.library.routes.some((r) => r.id === record.id))
      saveTimer.current = setTimeout(
        () =>
          store
            .update((l) => ({
              ...l,
              playback: {
                route_id: record.id,
                position: index,
                skipped,
                completed: last,
              },
            }))
            .catch(() => {}),
        300,
      );
    return () => clearTimeout(saveTimer.current);
  }, [index, skipped]);
  useEffect(() => {
    if (!playing || last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => go(index + 1, true), 950);
    return () => clearTimeout(timer);
  }, [index, playing, last]);
  const stepRunning = useRef(false);
  useEffect(
    () => () => {
      stepRunning.current = false;
    },
    [],
  );
  async function nextStep() {
    if (stepRunning.current || last) return;
    setPlaying(false);
    stepRunning.current = true;
    const target = frame.part < frame.parts ? frame.step : frame.step + 1;
    let next = index + 1;
    while (
      stepRunning.current &&
      next < plan.frames.length &&
      plan.frames[next].step <= target
    ) {
      go(next++, true);
      await new Promise((r) => setTimeout(r, 600));
    }
    stepRunning.current = false;
  }
  return (
    <Modal
      title={record.title}
      onClose={onClose}
      wide
      className="playback-modal"
      footer={
        <div className="play-controls">
          <IconButton
            icon={RotateCcw}
            label="最初から"
            onClick={() => {
              setPlaying(false);
              go(0);
            }}
          />
          <IconButton
            icon={ChevronLeft}
            label="前の処理"
            disabled={index === 0}
            onClick={() => go(index - 1)}
          />
          <Button
            variant="play-main"
            icon={last ? Check : ChevronRight}
            disabled={last}
            onClick={() => go(index + 1)}
          >
            {last ? "最後の処理です" : "次の処理へ"}
          </Button>
          <Button
            variant="gold"
            icon={SkipForward}
            disabled={last}
            onClick={nextStep}
          >
            次の手順へ
          </Button>
        </div>
      }
    >
      <div className="replay-toolbar">
        <span>
          手順 {String(frame.step || 0).padStart(2, "0")} / {plan.total}
        </span>
        <div>
          <IconButton
            icon={playing ? Pause : Play}
            label={playing ? "自動再生を停止" : "自動再生"}
            disabled={last}
            onClick={() => setPlaying(!playing)}
          />
          <IconButton
            icon={List}
            label="手順一覧"
            onClick={() => setSteps(true)}
          />
        </div>
      </div>
      <progress value={index} max={Math.max(1, plan.frames.length - 1)} />
      <div className="play-layout">
        <div ref={root}>
          <Board frame={frame} actor={frame.effectSource} onPile={setPile} />
        </div>
        <section className="replay-description" aria-live="polite">
          <div>
            <b>{String(frame.step || 0).padStart(2, "0")}</b>
            <span>
              手順 {frame.step} / {plan.total}
              <small>
                処理 {frame.part} / {frame.parts}
              </small>
            </span>
          </div>
          <h2>{frame.text}</h2>
          {frame.heading !== frame.text && <p>{frame.heading}</p>}
          {frame.note && <p>{frame.note}</p>}
          {frame.effectSource && (
            <div className="effect-actor">
              ϟ 発動中：{frame.effectSource.name}
            </div>
          )}
          {frame.movements?.map((m, i) => (
            <small key={i}>{m}</small>
          ))}
          <ErrorLine>{plan.draftError}</ErrorLine>
        </section>
      </div>
      {steps && (
        <Modal title="展開手順" onClose={() => setSteps(false)}>
          {plan.frames.map((f, i) => (
            <button
              key={i}
              className={`frame-row ${i === index ? "active" : ""}`}
              onClick={() => {
                go(i);
                setSteps(false);
              }}
            >
              <span>
                {String(f.step).padStart(2, "0")}
                <small>
                  {f.part}/{f.parts}
                </small>
              </span>
              <b>{f.text}</b>
            </button>
          ))}
          {plan.optional?.length > 0 && (
            <section className="section">
              <h3>任意の処理</h3>
              {plan.optional.map((o) => (
                <label className="check" key={o.id}>
                  <input
                    type="checkbox"
                    checked={skipped.includes(o.id)}
                    onChange={(e) => {
                      setSkipped(
                        e.target.checked
                          ? [...skipped, o.id]
                          : skipped.filter((v) => v !== o.id),
                      );
                      setPosition(0);
                    }}
                  />
                  {o.title}をスキップ
                </label>
              ))}
            </section>
          )}
        </Modal>
      )}
      {pile && (
        <Modal title={zones[pile]} onClose={() => setPile(null)}>
          <div className="card-grid">
            {pileCards(route, frame, pile).map((c) => (
              <CardButton key={c.id} card={c} />
            ))}
          </div>
          {!pileCards(route, frame, pile).length && (
            <Empty title="カードはありません">
              この時点でこの場所にあるカードはありません。
            </Empty>
          )}
        </Modal>
      )}
    </Modal>
  );
}
