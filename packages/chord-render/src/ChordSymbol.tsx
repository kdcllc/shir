import { useId, useRef } from "react";
import styles from "./ChordSymbol.module.css";
import { useChordPopover } from "./ChordPopover";

/** Chord symbols are LTR-isolated so they never reorder inside RTL lyrics (B1). */
export function ChordSymbol({ chord }: { chord: string }) {
  const popover = useChordPopover();
  const ref = useRef<HTMLElement>(null);
  const id = useId();
  const className = `chord ${styles.chord}`;
  if (!popover) {
    return (
      <bdi dir="ltr" className={className} data-chord={chord}>
        {chord}
      </bdi>
    );
  }
  const isOpen = popover.openId === id;
  const open = () => {
    if (ref.current) popover.open(ref.current, id);
  };
  const close = () => {
    if (ref.current) popover.close(ref.current);
  };
  return (
    <bdi
      ref={ref}
      dir="ltr"
      className={className}
      data-chord={chord}
      tabIndex={0}
      aria-describedby={isOpen ? popover.popoverId : undefined}
      onPointerEnter={open}
      onPointerLeave={close}
      onFocus={open}
      onBlur={close}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      {chord}
    </bdi>
  );
}
