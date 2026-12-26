import type { EN } from "./i18n/en";

export type ShortcutId =
  | "focusSearch"
  | "openSheet"
  | "openSettings"
  | "openHelp"
  | "goSongs"
  | "goSetlists"
  | "close";

export interface Shortcut {
  readonly id: ShortcutId;
  /** `KeyboardEvent.key` values, optionally prefixed `Ctrl+`, `Meta+` or `Alt+`. */
  readonly keys: readonly string[];
  readonly labelKey: Extract<keyof typeof EN, `shortcut${string}`>;
}

export const SHORTCUTS: readonly Shortcut[] = [
  {
    id: "focusSearch",
    keys: ["/", "Ctrl+K", "Meta+K"],
    labelKey: "shortcutFocusSearch",
  },
  { id: "openSheet", keys: ["?"], labelKey: "shortcutOpenSheet" },
  {
    id: "openSettings",
    keys: ["Ctrl+,", "Meta+,"],
    labelKey: "shortcutOpenSettings",
  },
  { id: "openHelp", keys: ["F1"], labelKey: "shortcutOpenHelp" },
  { id: "goSongs", keys: ["Alt+1"], labelKey: "shortcutGoSongs" },
  { id: "goSetlists", keys: ["Alt+2"], labelKey: "shortcutGoSetlists" },
  { id: "close", keys: ["Escape"], labelKey: "shortcutCloseDialog" },
];

export interface ShortcutEvent {
  key: string;
  /** Physical key; lets letter and digit combos work under a Hebrew layout. */
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}

function matches(event: ShortcutEvent, combo: string): boolean {
  const parts = /^(?:(Ctrl|Meta|Alt)\+)?(.+)$/.exec(combo)!;
  const modifier = parts[1];
  const key = parts[2]!;
  if (
    Boolean(event.ctrlKey) !== (modifier === "Ctrl") ||
    Boolean(event.metaKey) !== (modifier === "Meta") ||
    Boolean(event.altKey) !== (modifier === "Alt")
  )
    return false;
  if (/^[A-Z]$/.test(key))
    return (
      !event.shiftKey &&
      (event.key.toUpperCase() === key || event.code === `Key${key}`)
    );
  if (/^\d$/.test(key))
    return event.key === key || event.code === `Digit${key}`;
  return event.key === key;
}

/** The shortcut an event stands for. `/` and `?` are left to text fields. */
export function matchShortcut(
  event: ShortcutEvent,
  isTypingTarget: boolean,
): ShortcutId | undefined {
  return SHORTCUTS.find((s) =>
    s.keys.some(
      (combo) =>
        !(isTypingTarget && combo.length === 1) && matches(event, combo),
    ),
  )?.id;
}
