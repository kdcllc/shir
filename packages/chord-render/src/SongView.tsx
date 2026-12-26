import type { SongLine, SongModel } from "chord-core";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ChordPopover,
  ChordPopoverContext,
  type ChordPopoverConfig,
  type ChordPopoverControl,
} from "./ChordPopover";
import { ChordLine, EmptyLine } from "./ChordLine";
import { useChordOverlap } from "./overlap";
import { SectionLabel } from "./SectionLabel";
import styles from "./SongView.module.css";

export interface SongViewProps {
  song: SongModel;
  className?: string;
  /** Opt-in: chords become focusable and show a diagram popover. Absent = unchanged DOM. */
  chordPopover?: ChordPopoverConfig | undefined;
}

function renderLine(line: SongLine, i: number, song: SongModel) {
  switch (line.kind) {
    case "lyric":
    case "chords":
      return <ChordLine key={i} line={line} songDirection={song.direction} />;
    case "empty":
      return <EmptyLine key={i} />;
    case "comment":
      return (
        <p key={i} data-line="comment" data-style={line.style} dir="auto">
          {line.text}
        </p>
      );
    case "section":
      return line.edge === "start" ? (
        <SectionLabel key={i} line={line} song={song} />
      ) : null;
    case "tab":
      return (
        <p key={i} data-line="tab" dir="ltr">
          {line.text}
        </p>
      );
    case "raw":
      return (
        <p key={i} data-line="raw" dir="auto">
          {line.text}
        </p>
      );
    case "meta":
    case "remark":
    case "directive":
      return null;
    default: {
      const unreachable: never = line;
      return unreachable;
    }
  }
}

interface OpenState {
  el: HTMLElement;
  id: string;
  chord: string;
  /** Chord edges relative to the song box, and whether its line runs right-to-left. */
  left: number;
  right: number;
  rtl: boolean;
  top: number;
}

/** Renders a song; the song root isolates bidi (B5) and runs the B4 overlap pass. */
export function SongView({ song, className, chordPopover }: SongViewProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const pass = useChordOverlap(rootRef, song);
  const popoverId = useId();
  const [open, setOpen] = useState<OpenState | null>(null);
  const [placed, setPlaced] = useState<{ for: OpenState; left: number } | null>(
    null,
  );

  const openFn = useCallback((el: HTMLElement, id: string) => {
    const root = el.closest("[data-song]");
    if (!root) return;
    const a = el.getBoundingClientRect();
    const r = root.getBoundingClientRect();
    setOpen({
      el,
      id,
      chord: el.getAttribute("data-chord") ?? "",
      left: a.left - r.left,
      right: a.right - r.left,
      rtl:
        getComputedStyle(el.closest("[data-line]") ?? root).direction === "rtl",
      top: a.bottom - r.top + 4,
    });
  }, []);
  const closeFn = useCallback((el?: HTMLElement) => {
    setOpen((cur) => (el && cur && cur.el !== el ? cur : null));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // Align the popover's inline-start edge with the chord's (by line direction), then clamp it
  // inside the song box using the popover's own rendered width. Position only: no layout shift.
  // React `style` is the only writer of the popover position; this effect only computes it.
  // `left` is physical on purpose (an exception to the logical-properties rule): it is computed
  // from physical client rects, so a logical inset would mirror it on right-to-left songs.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const pop = root?.querySelector<HTMLElement>("[data-chord-popover]");
    if (!root || !pop || !open) return;
    const w = pop.offsetWidth;
    const x = open.rtl ? open.right - w : open.left;
    const left = Math.max(0, Math.min(x, root.clientWidth - w));
    setPlaced({ for: open, left });
  }, [open]);

  const control = useMemo<ChordPopoverControl | null>(
    () =>
      chordPopover
        ? {
            openEl: open?.el ?? null,
            openId: open?.id ?? null,
            popoverId,
            open: openFn,
            close: closeFn,
          }
        : null,
    [chordPopover, open, popoverId, openFn, closeFn],
  );

  const body = (
    <>
      {song.lines.map((line, i) => renderLine(line, i, song))}
      {chordPopover && open ? (
        <ChordPopover
          id={popoverId}
          chord={open.chord}
          diagram={chordPopover.lookup(open.chord)}
          labels={chordPopover.labels}
          style={{
            left: placed?.for === open ? placed.left : open.left,
            top: open.top,
          }}
        />
      ) : null}
    </>
  );
  return (
    <div
      ref={rootRef}
      data-song=""
      dir={song.direction ?? "auto"}
      data-overlap-pass={pass}
      className={className ? `${styles.song} ${className}` : styles.song}
      style={chordPopover ? { position: "relative" } : undefined}
    >
      {control ? (
        <ChordPopoverContext.Provider value={control}>
          {body}
        </ChordPopoverContext.Provider>
      ) : (
        body
      )}
    </div>
  );
}
