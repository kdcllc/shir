import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { i18n } from "../i18n";
import { STRINGS } from "../strings";
import type { UpdateState, Updates } from "../useUpdates";
import { AboutDialog } from "./AboutDialog";

function updates(state: UpdateState): Updates {
  return {
    state,
    startupFound: false,
    check: vi.fn(async () => undefined),
    install: vi.fn(async () => undefined),
  };
}

async function open(
  state: UpdateState,
  version = "1.2.3",
  openLink: (url: string) => Promise<void> = vi.fn(async () => undefined),
) {
  const u = updates(state);
  const onClose = vi.fn();
  render(
    <AboutDialog
      updates={u}
      onClose={onClose}
      openLink={openLink}
      loadVersion={() =>
        version === ""
          ? Promise.reject(new Error("x"))
          : Promise.resolve(version)
      }
    />,
  );
  await act(async () => undefined);
  return { u, onClose, openLink };
}

describe("AboutDialog", () => {
  it("states the privacy line with the local model server in EN and HE", () => {
    const en = i18n.getFixedT("en")("aboutPrivacy");
    const he = i18n.getFixedT("he")("aboutPrivacy");
    expect(en).toContain("Ollama");
    expect(he).toContain("Ollama");
    expect(en).not.toMatch(/only network request/i);
    expect(he).not.toContain("הבקשה היחידה");
    expect(he).not.toBe(en);
  });

  it.each(["en", "he"])(
    "credits the developer with a website link in %s",
    async (lng) => {
      await act(() => i18n.changeLanguage(lng));
      await open({ kind: "idle" });
      const t = i18n.getFixedT(lng);
      const credit = screen.getByTestId("about-developer");
      expect(credit.textContent).toBe(t("aboutDeveloper"));
      expect(credit.querySelector('bdi[dir="ltr"]')?.textContent).toBe(
        "King David Consulting LLC (kdcllc)",
      );
      const link = screen.getByRole("link", { name: t("aboutWebsiteLabel") });
      expect(link).toBe(screen.getByTestId("about-website"));
      expect(link).toHaveTextContent(t("aboutWebsite"));
      expect(link).toHaveAttribute("href", "https://kdcllc.github.io/");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    },
  );

  it("opens the website externally without navigating", async () => {
    const { openLink } = await open({ kind: "idle" });
    // `false` means the default navigation was prevented.
    expect(fireEvent.click(screen.getByTestId("about-website"))).toBe(false);
    expect(openLink).toHaveBeenCalledExactlyOnceWith(
      "https://kdcllc.github.io/",
    );
  });

  it("stays open when opening the website fails", async () => {
    // A plain function: vi.fn observes the promise and would hide an unhandled rejection.
    let calls = 0;
    const openLink = () => {
      calls++;
      return Promise.reject(new Error("denied"));
    };
    const { onClose } = await open({ kind: "idle" }, "1.2.3", openLink);
    fireEvent.click(screen.getByTestId("about-website"));
    await act(async () => undefined);
    expect(calls).toBe(1);
    expect(screen.getByTestId("about-dialog")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("puts the link next in the Tab order after the dialog", async () => {
    await open({ kind: "idle" });
    const dialog = screen.getByTestId("about-dialog");
    const tabbable = dialog.querySelectorAll("a[href], input, button");
    expect(dialog).toHaveFocus();
    expect(tabbable[0]).toBe(screen.getByTestId("about-website"));
    // Not prevented: the browser moves focus natively.
    expect(fireEvent.keyDown(dialog, { key: "Tab" })).toBe(true);
  });

  it("keeps Shift+Tab from the link inside the dialog", async () => {
    await open({ kind: "idle" });
    const link = screen.getByTestId("about-website");
    link.focus();
    fireEvent.keyDown(link, { key: "Tab", shiftKey: true });
    expect(screen.getByTestId("about-close")).toHaveFocus();
    const check = screen.getByTestId("about-check");
    check.focus();
    // Not prevented: focus walks back to the toggle and the link.
    expect(fireEvent.keyDown(check, { key: "Tab", shiftKey: true })).toBe(true);
  });

  it("is a labelled, described modal dialog that takes focus", async () => {
    await open({ kind: "idle" });
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBe(screen.getByTestId("about-dialog"));
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleName(STRINGS.aboutTitle);
    expect(dialog).toHaveAccessibleDescription(STRINGS.aboutDescription);
    expect(dialog).toHaveFocus();
    expect(dialog.parentElement).toHaveAttribute("data-ui-chrome");
    expect(screen.getByTestId("about-version").textContent).toBe(
      "Version \u20681.2.3\u2069",
    );
  });

  it("shows an unknown version when the lookup fails", async () => {
    await open({ kind: "idle" }, "");
    expect(screen.getByTestId("about-version")).toHaveTextContent(
      STRINGS.aboutVersionUnknown,
    );
  });

  it("closes on Escape and the close button; Tab cycles", async () => {
    const { onClose } = await open({ kind: "idle" });
    fireEvent.keyDown(screen.getByTestId("about-dialog"), { key: "Escape" });
    fireEvent.click(screen.getByTestId("about-close"));
    expect(onClose).toHaveBeenCalledTimes(2);
    screen.getByTestId("about-close").focus();
    fireEvent.keyDown(screen.getByTestId("about-close"), { key: "Tab" });
    expect(screen.getByTestId("about-check")).toHaveFocus();
  });

  it.each([
    [{ kind: "checking" }, "Checking for updates\u2026", true],
    [{ kind: "upToDate" }, STRINGS.updatesUpToDate, false],
    [
      { kind: "available", version: "2.0.0", notes: null },
      "Version \u20682.0.0\u2069 is available.",
      false,
    ],
    [
      { kind: "downloading", percent: 40 },
      "Downloading the update\u2026 40%",
      true,
    ],
    [
      { kind: "downloading", percent: null },
      STRINGS.updatesDownloadingUnknown,
      true,
    ],
    [{ kind: "installing" }, STRINGS.updatesInstalling, true],
    [
      { kind: "error", during: "check", detail: "x" },
      STRINGS.updatesCheckFailed,
      false,
    ],
    [
      { kind: "error", during: "install", detail: "x" },
      STRINGS.updatesInstallFailed,
      false,
    ],
  ] as [UpdateState, string, boolean][])(
    "renders %j",
    async (state, text, disabled) => {
      await open(state);
      const status = screen.getByTestId("about-status");
      expect(status).toHaveTextContent(text);
      expect(status).toHaveAttribute("aria-live", "polite");
      if (disabled) expect(screen.getByTestId("about-check")).toBeDisabled();
      else expect(screen.getByTestId("about-check")).toBeEnabled();
    },
  );

  it("offers install only when an update is available", async () => {
    const { u } = await open({ kind: "available", version: "2", notes: null });
    fireEvent.click(screen.getByTestId("about-install"));
    expect(u.install).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByTestId("about-check"));
    expect(u.check).toHaveBeenCalledOnce();
  });

  it("has no install button otherwise", async () => {
    await open({ kind: "upToDate" });
    expect(screen.queryByTestId("about-install")).toBeNull();
  });

  it("reflects and stores the startup-check toggle", async () => {
    await open({ kind: "idle" });
    const box = screen.getByTestId("about-auto-check");
    expect(box).toBeChecked();
    fireEvent.click(box);
    expect(box).not.toBeChecked();
    expect(window.localStorage.getItem("shir.updates")).toBe(
      '{"autoCheck":false}',
    );
  });

  it("renders in Hebrew", async () => {
    await act(() => i18n.changeLanguage("he"));
    await open({ kind: "upToDate" });
    expect(screen.getByRole("dialog")).toHaveAccessibleName("אודות שיר");
    expect(screen.getByTestId("about-version").textContent).toContain(
      "\u20681.2.3\u2069",
    );
    expect(screen.getByTestId("about-check")).toHaveTextContent(
      "לבדוק עדכונים",
    );
  });
});
