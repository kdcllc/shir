import { getVersion } from "@tauri-apps/api/app";
import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";

export interface UpdateProgress {
  downloaded: number;
  total: number | null;
}

export interface AvailableUpdate {
  version: string;
  notes: string | null;
  date: string | null;
  install(onProgress: (p: UpdateProgress) => void): Promise<void>;
}

/** The only module that talks to the updater, process and app plugins. Errors propagate unchanged. */
export function getAppVersion(): Promise<string> {
  return getVersion();
}

export async function checkForUpdate(): Promise<AvailableUpdate | null> {
  const update = await check();
  if (update === null) return null;
  return {
    version: update.version,
    notes: update.body ?? null,
    date: update.date ?? null,
    install: async (onProgress) => {
      let downloaded = 0;
      let total: number | null = null;
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          total = event.data.contentLength ?? null;
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
        }
        onProgress({ downloaded, total });
      });
    },
  };
}

export function restartApp(): Promise<void> {
  return relaunch();
}
