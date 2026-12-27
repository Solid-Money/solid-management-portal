import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as supportAlerts from "@/lib/support-alerts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const SOURCE_DIRS = ["app", "components", "hooks", "lib"];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "__tests__" || name === "node_modules") return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

/** Stands in for the browser: a background tab with alerts allowed or not. */
function stubBrowser(permission: NotificationPermission, visibility: "hidden" | "visible") {
  const shown: { title: string; body?: string; tag?: string }[] = [];
  class FakeNotification {
    static permission = permission;
    onclick: (() => void) | null = null;
    constructor(title: string, options?: { body?: string; tag?: string }) {
      shown.push({ title, ...options });
    }
    close() {}
  }
  const audioContext = vi.fn();
  vi.stubGlobal("Notification", FakeNotification);
  vi.stubGlobal("window", {
    Notification: FakeNotification,
    AudioContext: audioContext,
    webkitAudioContext: audioContext,
  });
  vi.stubGlobal("document", { visibilityState: visibility });
  return { shown, audioContext };
}

const alert = {
  title: "A case needs a human",
  body: "Open the inbox to pick it up.",
  conversationId: "c".repeat(24),
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("support alerts", () => {
  it("has no chime to play", () => {
    expect(Object.keys(supportAlerts).sort()).toEqual([
      "notifySupportAgent",
      "requestSupportNotifications",
      "supportNotificationPermission",
    ]);
  });

  it("still shows a desktop notification in a background tab, without any audio", () => {
    const { shown, audioContext } = stubBrowser("granted", "hidden");
    supportAlerts.notifySupportAgent(alert);
    expect(shown).toEqual([
      { title: alert.title, body: alert.body, tag: `support-${alert.conversationId}` },
    ]);
    expect(audioContext).not.toHaveBeenCalled();
  });

  it("stays quiet when alerts are not turned on or the tab is in front", () => {
    const off = stubBrowser("default", "hidden");
    supportAlerts.notifySupportAgent(alert);
    expect(off.shown).toEqual([]);

    const inFront = stubBrowser("granted", "visible");
    supportAlerts.notifySupportAgent(alert);
    expect(inFront.shown).toEqual([]);
  });
});

describe("the admin plays no sound", () => {
  // Every way a page can make a noise on its own. The only media the admin
  // shows are the What's New preview videos, which are muted.
  const SOUND = [
    /AudioContext/,
    /\bnew Audio\(/,
    /<audio\b/,
    /createOscillator/,
    /speechSynthesis/,
    /\.(mp3|wav|ogg|m4a)\b/,
  ];

  it("has no audio code anywhere in the portal", () => {
    const offenders = SOURCE_DIRS.flatMap((dir) => sourceFiles(join(ROOT, dir)))
      .filter((path) => SOUND.some((pattern) => pattern.test(readFileSync(path, "utf8"))))
      .map((path) => relative(ROOT, path));
    expect(offenders).toEqual([]);
  });
});
