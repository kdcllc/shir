import { useEffect, useRef } from "react";
import { matchShortcut } from "./shortcuts";
import type { ShortcutEvent, ShortcutId } from "./shortcuts";

/** `close` is left to the dialogs themselves. */
export type AppShortcut = Exclude<ShortcutId, "close">;

const TYPING =
  'textarea, select, [contenteditable]:not([contenteditable="false"]), input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"])';

function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(TYPING) !== null;
}

/**
 * `matchShortcut`, plus the physical comma and slash keys, so both shortcuts
 * work under a Hebrew keyboard layout.
 */
function shortcutOf(
  event: ShortcutEvent,
  typing: boolean,
): ShortcutId | undefined {
  const id = matchShortcut(event, typing);
  if (id !== undefined || event.altKey) return id;
  const command = event.ctrlKey || event.metaKey;
  if (command)
    return event.code === "Comma" && !event.shiftKey
      ? "openSettings"
      : undefined;
  if (typing || event.code !== "Slash") return undefined;
  return event.shiftKey ? "openSheet" : "focusSearch";
}

/**
 * App-wide keyboard shortcuts; silent while a modal dialog is open or while
 * `enabled` is false.
 */
export function useShortcuts(
  onShortcut: (id: AppShortcut) => void,
  enabled = true,
): void {
  const handler = useRef(onShortcut);
  useEffect(() => {
    handler.current = onShortcut;
  });
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      if (document.querySelector('[aria-modal="true"]') !== null) return;
      const id = shortcutOf(e, isTypingTarget(e.target));
      if (id === undefined || id === "close") return;
      e.preventDefault();
      handler.current(id);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}
