import { useEffect, useState } from "react";
import {
  detectPlatform,
  fetchLatestRelease,
  type LatestRelease,
  type NavLike,
  type Platform,
} from "./downloads";
import type { Lang } from "./screenshots";

type State =
  | { kind: "loading" }
  | { kind: "failed" }
  | { kind: "ok"; release: LatestRelease; platform: Platform };

export interface DownloadsProps {
  lang: Lang;
  fetchImpl?: Parameters<typeof fetchLatestRelease>[0];
  nav?: NavLike;
}

export function useDownloads({ fetchImpl, nav }: Omit<DownloadsProps, "lang">) {
  const [state, setState] = useState<State>({ kind: "loading" });
  useEffect(() => {
    const ctl = new AbortController();
    const doFetch =
      fetchImpl ??
      (typeof fetch === "function"
        ? (fetch as unknown as NonNullable<DownloadsProps["fetchImpl"]>)
        : undefined);
    Promise.all([
      doFetch
        ? fetchLatestRelease(doFetch, ctl.signal)
        : Promise.reject(new Error("fetch unavailable")),
      detectPlatform(
        nav ?? (typeof navigator === "undefined" ? {} : navigator),
      ),
    ]).then(
      ([release, platform]) => {
        if (!ctl.signal.aborted) setState({ kind: "ok", release, platform });
      },
      () => {
        if (!ctl.signal.aborted) setState({ kind: "failed" });
      },
    );
    return () => ctl.abort();
  }, [fetchImpl, nav]);
  return state;
}
