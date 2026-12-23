import { useEffect, useId, useState } from "react";
import { useT } from "../i18n";
import { getAppVersion } from "../updater";
import { readUpdatePrefs, storeUpdatePrefs } from "../updatePrefs";
import type { Updates } from "../useUpdates";
import styles from "./AboutDialog.module.css";
import { useDialogFocus } from "./useDialogFocus";

export interface AboutDialogProps {
  updates: Updates;
  onClose(): void;
  /** Reads the app version; injectable for tests. */
  loadVersion?: () => Promise<string>;
}

/** About dialog: version, update check and install, and the startup-check toggle. */
export function AboutDialog({
  updates,
  onClose,
  loadVersion = getAppVersion,
}: AboutDialogProps) {
  const t = useT();
  const titleId = useId();
  const bodyId = useId();
  const { dialog, first, last, onKeyDown } = useDialogFocus(onClose);
  const [version, setVersion] = useState<string | null | undefined>(undefined);
  const [autoCheck, setAutoCheck] = useState(() => readUpdatePrefs().autoCheck);

  useEffect(() => {
    let live = true;
    loadVersion().then(
      (v) => live && setVersion(v),
      () => live && setVersion(null),
    );
    return () => {
      live = false;
    };
  }, [loadVersion]);

  const { state } = updates;
  const busy =
    state.kind === "checking" ||
    state.kind === "downloading" ||
    state.kind === "installing";

  let status = "";
  switch (state.kind) {
    case "checking":
      status = t("updatesChecking");
      break;
    case "upToDate":
      status = t("updatesUpToDate");
      break;
    case "available":
      status = t("updatesAvailable", { version: state.version });
      break;
    case "downloading":
      status =
        state.percent === null
          ? t("updatesDownloadingUnknown")
          : t("updatesDownloading", { percent: state.percent });
      break;
    case "installing":
      status = t("updatesInstalling");
      break;
    case "error":
      status =
        state.during === "check"
          ? t("updatesCheckFailed")
          : t("updatesInstallFailed");
      break;
    case "idle":
      break;
  }

  const versionLine =
    version === undefined
      ? ""
      : version === null
        ? t("aboutVersionUnknown")
        : t("aboutVersion", { version });

  return (
    <div className={styles.backdrop} data-ui-chrome>
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        tabIndex={-1}
        className={styles.dialog}
        data-testid="about-dialog"
        onKeyDown={onKeyDown}
      >
        <h2 id={titleId} className={styles.title}>
          {t("aboutTitle")}
        </h2>
        <p id={bodyId} className={styles.body}>
          {t("aboutDescription")}
        </p>
        <p className={styles.body}>
          {t("appName")} {t("separator")}{" "}
          <bdi lang="he">{t("appNameHebrew")}</bdi>
        </p>
        <p className={styles.body} data-testid="about-version">
          {versionLine}
        </p>
        <p className={styles.body}>{t("aboutPrivacy")}</p>
        <p
          className={styles.status}
          role="status"
          aria-live="polite"
          data-testid="about-status"
        >
          {status}
        </p>
        <label className={styles.toggle}>
          <input
            type="checkbox"
            data-testid="about-auto-check"
            checked={autoCheck}
            onChange={(e) => {
              setAutoCheck(e.target.checked);
              storeUpdatePrefs(window.localStorage, {
                autoCheck: e.target.checked,
              });
            }}
          />
          {t("updatesAutoCheck")}
        </label>
        <div className={styles.actions}>
          <button
            ref={first}
            type="button"
            data-testid="about-check"
            disabled={busy}
            onClick={() => void updates.check()}
          >
            {t("updatesCheck")}
          </button>
          {state.kind === "available" && (
            <button
              type="button"
              data-testid="about-install"
              onClick={() => void updates.install()}
            >
              {t("updatesInstall")}
            </button>
          )}
          <button
            ref={last}
            type="button"
            data-testid="about-close"
            onClick={onClose}
          >
            {t("aboutClose")}
          </button>
        </div>
      </div>
    </div>
  );
}
