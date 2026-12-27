import { openUrl } from "@tauri-apps/plugin-opener";

/** The developer website; the only address the app opens in the system browser. */
export const KDCLLC_URL = "https://kdcllc.github.io/";

/** Opens `url` in the system browser; rejects any other origin than the developer website's. */
export async function openExternal(url: string): Promise<void> {
  if (new URL(url).origin !== new URL(KDCLLC_URL).origin)
    throw new Error(`refusing to open ${url}`);
  await openUrl(url);
}
