import type { KeyboardEvent, ReactNode } from "react";
import { useT } from "../i18n";
import styles from "./NavRail.module.css";

export type NavView = "songs" | "setlists" | "settings" | "help";

export interface NavRailProps {
  current: NavView;
  onNavigate(view: NavView): void;
  footer?: ReactNode;
  setlistsEnabled: boolean;
}

/** DOM ids of the two library items; their panels are labelled by them. */
// eslint-disable-next-line react-refresh/only-export-components -- shared DOM ids, imported by App
export const SIDEBAR_TAB_IDS: Readonly<Record<"songs" | "setlists", string>> = {
  songs: "sidebar-tab-songs",
  setlists: "sidebar-tab-setlists",
};

/** DOM ids of the two library panels (App renders the panel of the current view). */
// eslint-disable-next-line react-refresh/only-export-components -- shared DOM ids, imported by App
export const SIDEBAR_PANEL_IDS: Readonly<Record<"songs" | "setlists", string>> =
  {
    songs: "sidebar-panel-songs",
    setlists: "sidebar-panel-setlists",
  };

/** Decorative line icons (24 px grid). */
const ICONS: Readonly<Record<NavView, string>> = {
  songs:
    "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  setlists: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  settings:
    "M4 6h10M18 6h2M4 12h2M10 12h10M4 18h10M18 18h2M16 4v4M8 10v4M16 16v4",
  help: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 2-3 4M12 17h.01",
};

/** Up / Down / Home / End move focus between the enabled items; Enter and Space activate. */
function moveFocus(e: KeyboardEvent<HTMLElement>): void {
  const items = [
    ...e.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
  ].filter((b) => !b.disabled);
  const at = items.indexOf(e.target as HTMLButtonElement);
  let next: number;
  if (e.key === "Home") next = 0;
  else if (e.key === "End") next = items.length - 1;
  else if (e.key === "ArrowDown") next = (at + 1) % items.length;
  else if (e.key === "ArrowUp") next = (at - 1 + items.length) % items.length;
  else return;
  e.preventDefault();
  items[next]?.focus();
}

/** The application's primary navigation. */
export function NavRail({
  current,
  onNavigate,
  footer,
  setlistsEnabled,
}: NavRailProps) {
  const t = useT();
  const item = (view: NavView) => ({
    type: "button" as const,
    className: styles.item,
    "aria-current": current === view ? ("page" as const) : undefined,
    onClick: () => onNavigate(view),
  });
  // Kept inside the component: scripts/desktop-contract.test.ts scans one JSX region per file.
  const icon = (view: NavView) => (
    <svg
      className={styles.icon}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path d={ICONS[view]} />
    </svg>
  );
  return (
    <div className={styles.rail} data-testid="nav-rail" data-ui-chrome>
      <nav
        className={styles.items}
        aria-label={t("navLabel")}
        onKeyDown={moveFocus}
      >
        <button
          {...item("songs")}
          id={SIDEBAR_TAB_IDS.songs}
          data-testid="tab-songs"
        >
          {icon("songs")}
          <span>{t("navSongs")}</span>
        </button>
        <button
          {...item("setlists")}
          id={SIDEBAR_TAB_IDS.setlists}
          disabled={!setlistsEnabled}
          data-testid="tab-setlists"
        >
          {icon("setlists")}
          <span>{t("navSetlists")}</span>
        </button>
        <button {...item("settings")} data-testid="nav-settings">
          {icon("settings")}
          <span>{t("navSettings")}</span>
        </button>
        <button {...item("help")} data-testid="nav-help">
          {icon("help")}
          <span>{t("navHelp")}</span>
        </button>
      </nav>
      <div className={styles.footer}>{footer}</div>
    </div>
  );
}
