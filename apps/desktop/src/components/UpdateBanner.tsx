import { useT } from "../i18n";
import styles from "./UpdateBanner.module.css";

export interface UpdateBannerProps {
  version: string;
  onView(): void;
  onDismiss(): void;
}

/** Dismissible banner shown when the startup check finds an update. */
export function UpdateBanner({
  version,
  onView,
  onDismiss,
}: UpdateBannerProps) {
  const t = useT();
  return (
    <div
      role="status"
      className={styles.banner}
      data-testid="update-banner"
      data-ui-chrome
    >
      <span>{t("updateBanner", { version })}</span>
      <button type="button" data-testid="update-banner-view" onClick={onView}>
        {t("updateBannerView")}
      </button>
      <button
        type="button"
        data-testid="update-banner-dismiss"
        onClick={onDismiss}
      >
        {t("updateBannerDismiss")}
      </button>
    </div>
  );
}
