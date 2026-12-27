import { useRef } from "react";
import type { KeyboardEvent } from "react";
import { useT } from "../i18n";
import styles from "./SearchBox.module.css";

export interface SearchBoxProps {
  value: string;
  disabled?: boolean;
  onChange(next: string): void;
}

export function SearchBox({ value, disabled, onChange }: SearchBoxProps) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onChange("");
    }
  };
  return (
    <div className={styles.box} data-ui-chrome>
      <input
        ref={input}
        type="search"
        dir="auto"
        className={styles.input}
        data-testid="search-input"
        data-ui-chrome
        aria-label={t("searchLabel")}
        placeholder={`${t("searchLabel")} ${t("separator")} ${t("searchShortcutHint")}`}
        value={value}
        disabled={disabled === true}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
      />
      {value !== "" && disabled !== true && (
        <button
          type="button"
          className={styles.clear}
          aria-label={t("emptyClearSearch")}
          title={t("emptyClearSearch")}
          onClick={() => {
            onChange("");
            input.current?.focus();
          }}
        >
          <span aria-hidden="true">{t("removeGlyph")}</span>
        </button>
      )}
    </div>
  );
}
