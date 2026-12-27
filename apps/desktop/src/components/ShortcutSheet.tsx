import { useId } from "react";
import { useT } from "../i18n";
import { SHORTCUTS } from "../shortcuts";
import styles from "./ShortcutSheet.module.css";
import { useDialogFocus } from "./useDialogFocus";

export interface ShortcutSheetProps {
  onClose(): void;
}

/** Modal list of the keyboard shortcuts. */
export function ShortcutSheet({ onClose }: ShortcutSheetProps) {
  const t = useT();
  const titleId = useId();
  const { dialog, first, onKeyDown } = useDialogFocus(onClose);
  return (
    <div
      className={styles.backdrop}
      data-ui-chrome
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={styles.dialog}
        data-testid="shortcut-sheet"
        onKeyDown={(e) => {
          if (e.key !== "Tab") return onKeyDown(e);
          // The close button is the only control.
          e.preventDefault();
          first.current?.focus();
        }}
      >
        <h2 id={titleId}>{t("shortcutTitle")}</h2>
        <dl>
          {SHORTCUTS.map((shortcut) => (
            <div key={shortcut.id} className={styles.row}>
              <dt>{t(shortcut.labelKey)}</dt>
              <dd className={styles.keys}>
                {shortcut.keys.map((k) => (
                  <kbd key={k}>
                    <bdi dir="ltr">{k}</bdi>
                  </kbd>
                ))}
              </dd>
            </div>
          ))}
        </dl>
        <button
          ref={first}
          type="button"
          data-testid="shortcut-close"
          onClick={onClose}
        >
          {t("shortcutClose")}
        </button>
      </div>
    </div>
  );
}
