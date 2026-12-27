import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useT } from "../i18n";
import styles from "./HintButton.module.css";

export interface HintButtonProps {
  label: string;
  children: ReactNode;
  testId?: string;
}

/** A `?` button that toggles a small non-modal popover. */
export function HintButton({ label, children, testId }: HintButtonProps) {
  const t = useT();
  const popoverId = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (root.current?.contains(e.target as Node)) return;
      setOpen(false);
      // Restore focus unless the click already moved it to another control.
      const active = document.activeElement;
      if (active === document.body || root.current?.contains(active))
        button.current?.focus();
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onEscape);
    };
  }, [open]);

  return (
    <span
      ref={root}
      className={styles.hint}
      data-ui-chrome
      onKeyDown={(e) => {
        if (!open || e.key !== "Escape") return;
        // Stops an enclosing dialog from closing on the same key press.
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        button.current?.focus();
      }}
    >
      <button
        ref={button}
        type="button"
        className={styles.button}
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        data-testid={testId}
        onClick={() => setOpen(!open)}
      >
        {t("hintGlyph")}
      </button>
      {open && (
        <span
          id={popoverId}
          role="dialog"
          aria-label={label}
          className={styles.popover}
        >
          {children}
        </span>
      )}
    </span>
  );
}
