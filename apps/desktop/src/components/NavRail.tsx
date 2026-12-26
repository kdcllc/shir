import type { ReactNode } from "react";
import { useT } from "../i18n";
import styles from "./NavRail.module.css";

export type NavView = "songs" | "setlists" | "settings" | "help";

export interface NavRailProps {
  current: NavView;
  onNavigate(view: NavView): void;
  footer?: ReactNode;
  setlistsEnabled: boolean;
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
  return (
    <div className={styles.rail} data-testid="nav-rail" data-ui-chrome>
      <nav className={styles.items} aria-label={t("navLabel")}>
        <button {...item("songs")} data-testid="tab-songs">
          {t("navSongs")}
        </button>
        <button
          {...item("setlists")}
          disabled={!setlistsEnabled}
          data-testid="tab-setlists"
        >
          {t("navSetlists")}
        </button>
        <button {...item("settings")} data-testid="nav-settings">
          {t("navSettings")}
        </button>
        <button {...item("help")} data-testid="nav-help">
          {t("navHelp")}
        </button>
      </nav>
      <div className={styles.footer}>{footer}</div>
    </div>
  );
}
