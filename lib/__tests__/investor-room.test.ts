import { describe, expect, it } from "vitest";

import {
  draftOf,
  formatSeconds,
  isInternalEmailRule,
  isIpRule,
  prepareUpload,
  settingsChanges,
  settingsProblems,
  slideRows,
  topSlide,
  type PickedFile,
} from "@/lib/investor-room";
import type { InvestorRoomLimits, InvestorRoomSettings } from "@/types/investor-room";

const LIMITS: InvestorRoomLimits = {
  maxFileBytes: 15 * 1024 * 1024,
  maxFiles: 300,
  maxTotalBytes: 200 * 1024 * 1024,
  allowedExtensions: ["html", "css", "js", "png", "jpg", "svg", "woff2"],
};

const file = (path: string, size = 10): PickedFile => ({
  path,
  size,
  read: () => Promise.resolve(new Blob(["x"])),
});

const SETTINGS: InvestorRoomSettings = {
  enabled: true,
  emailOnOpen: true,
  emailOnSummary: false,
  emailRecipients: ["alex@example.com"],
  slackOnOpen: true,
  slackOnSummary: true,
  skipAutomated: true,
  requireEmail: true,
  internalEmails: [],
  internalIps: [],
  timeZone: "UTC",
  idleMinutes: 15,
  hiddenMinutes: 3,
  heartbeatSeconds: 30,
  reopenCooldownMinutes: 30,
  minSummarySeconds: 10,
  previewMinutes: 60,
  eventRetentionDays: 90,
  maxSecondsPerEvent: 3600,
  rememberEmailDays: 90,
  slackWebhook: { configured: true, hint: "…abcd" },
  activeVersionId: null,
  version: 4,
  updatedBy: null,
  updatedAt: null,
};

describe("investor room: uploads", () => {
  it("drops the folder a zip wraps the page in, and the debris", () => {
    const prepared = prepareUpload(
      [
        file("investor-room/"),
        file("investor-room/index.html"),
        file("investor-room/slides/01.png"),
        file("investor-room/.DS_Store"),
        file("__MACOSX/investor-room/._index.html"),
        file("investor-room/notes.docx"),
      ],
      LIMITS,
    );
    expect(prepared.problem).toBeNull();
    expect(prepared.files.map((f) => f.uploadPath)).toEqual(["index.html", "slides/01.png"]);
    expect(prepared.skipped).toEqual([{ path: "investor-room/notes.docx", reason: ".docx isn't served" }]);
  });

  it("keeps a folder picked as is, index.html at the top", () => {
    const prepared = prepareUpload([file("index.html"), file("slides/1.png"), file("app.js")], LIMITS);
    expect(prepared.files.map((f) => f.uploadPath)).toEqual(["app.js", "index.html", "slides/1.png"]);
  });

  it("refuses a page without index.html, or over the limits", () => {
    expect(prepareUpload([file("slides/1.png")], LIMITS).problem).toMatch(/no index\.html/);
    expect(
      prepareUpload([file("index.html"), file("big.png", LIMITS.maxFileBytes + 1)], LIMITS).skipped[0].reason,
    ).toMatch(/^over/);
    expect(
      prepareUpload(
        [file("index.html"), ...Array.from({ length: 300 }, (_, i) => file(`s/${i}.png`))],
        LIMITS,
      ).problem,
    ).toMatch(/at most 300/);
  });
});

describe("investor room: settings", () => {
  it("lists each change from → to, and sends only those", () => {
    const draft = { ...draftOf(SETTINGS), idleMinutes: 20, emailRecipients: ["alex@example.com", "sam@example.com"] };
    const { changes, patch } = settingsChanges(SETTINGS, draft);
    expect(patch).toEqual({ idleMinutes: 20, emailRecipients: ["alex@example.com", "sam@example.com"] });
    expect(changes.map((c) => `${c.label}: ${c.from} → ${c.to}`)).toEqual([
      "Email recipients: alex@example.com → alex@example.com, sam@example.com",
      "End a visit after: 15 → 20",
    ]);
    expect(settingsChanges(SETTINGS, draftOf(SETTINGS)).changes).toEqual([]);
  });

  it("never sends the webhook back unless it was replaced or removed", () => {
    expect(settingsChanges(SETTINGS, { ...draftOf(SETTINGS), removeWebhook: true }).patch).toEqual({
      slackWebhookUrl: null,
    });
    const replaced = settingsChanges(SETTINGS, {
      ...draftOf(SETTINGS),
      slackWebhookUrl: " https://hooks.slack.com/services/T1/B2/xyzxyzxyzxyz ",
    });
    expect(replaced.patch).toEqual({ slackWebhookUrl: "https://hooks.slack.com/services/T1/B2/xyzxyzxyzxyz" });
    expect(replaced.changes[0]).toMatchObject({ from: "set (…abcd)", to: "new (…zxyz)" });
  });

  it("stops a save that the backend would refuse", () => {
    expect(settingsProblems(draftOf(SETTINGS), "example.com")).toEqual([]);
    const problems = settingsProblems(
      {
        ...draftOf(SETTINGS),
        idleMinutes: 0,
        heartbeatSeconds: NaN,
        emailRecipients: ["someone@elsewhere.test"],
        slackWebhookUrl: "https://example.com/hook",
      },
      "example.com",
    );
    expect(problems).toHaveLength(4);
  });

  it("shows the door's settings and the team's lists as changes", () => {
    const draft = {
      ...draftOf(SETTINGS),
      requireEmail: false,
      rememberEmailDays: 0,
      internalEmails: ["@fuse.io"],
    };
    const { changes, patch } = settingsChanges(SETTINGS, draft);
    expect(patch).toEqual({ requireEmail: false, rememberEmailDays: 0, internalEmails: ["@fuse.io"] });
    expect(changes.map((c) => `${c.label}: ${c.from} → ${c.to}`)).toEqual([
      "Ask for an email before the room opens: On → Off",
      "Internal emails: none → @fuse.io",
      "Remember the email on the device for: 90 → 0",
    ]);
  });

  it("reads settings from a backend without the door's fields as its defaults, and no change", () => {
    const { requireEmail, internalEmails, internalIps, rememberEmailDays, ...older } = SETTINGS;
    void [requireEmail, internalEmails, internalIps, rememberEmailDays];
    const settings = older as unknown as InvestorRoomSettings;
    expect(draftOf(settings)).toMatchObject({
      requireEmail: true,
      rememberEmailDays: 90,
      internalEmails: [],
      internalIps: [],
    });
    expect(settingsChanges(settings, draftOf(settings)).changes).toEqual([]);
    expect(settingsProblems(draftOf(settings), "example.com")).toEqual([]);
  });

  it("takes an internal email as an address or a domain, and an IP as an address or a range", () => {
    for (const ok of ["luka@fuse.io", "@fuse.io"]) expect(isInternalEmailRule(ok)).toBe(true);
    for (const wrong of ["fuse.io", "luka@", "@fuse", "a b@fuse.io"]) expect(isInternalEmailRule(wrong)).toBe(false);
    for (const ok of ["203.0.113.7", "203.0.113.0/24", "0.0.0.0/0", "2001:db8::1", "2001:db8::/32", "::ffff:1.2.3.4"])
      expect(isIpRule(ok)).toBe(true);
    for (const wrong of ["203.0.113.256", "203.0.113.0/33", "2001:db8::/129", "fuse.io", "1.2.3", "1.2.3.4/8/9", "gggg::1"])
      expect(isIpRule(wrong)).toBe(false);
    expect(
      settingsProblems({ ...draftOf(SETTINGS), internalEmails: ["fuse.io"], internalIps: ["10.0.0.0/40"] }, "example.com"),
    ).toEqual([
      "Internal emails are an address or a domain (@fuse.io): fuse.io.",
      "Not an IP address or a range: 10.0.0.0/40.",
    ]);
  });
});

describe("investor room: numbers", () => {
  it("shows every slide of the deck, in order", () => {
    expect(slideRows({ "10": 5, "2": 7 }, 3)).toEqual([
      { slide: "1", seconds: 0 },
      { slide: "2", seconds: 7 },
      { slide: "3", seconds: 0 },
      { slide: "10", seconds: 5 },
    ]);
    expect(topSlide({ "1": 5, "4": 62 })).toBe("Slide 4 · 1m 2s");
    expect(topSlide({})).toBeNull();
    expect(formatSeconds(372)).toBe("6m 12s");
  });
});

describe("investor room: reading a zip", () => {
  it("lists a zip's files (folders left out) ready for prepareUpload", async () => {
    const { zipSync, strToU8 } = await import("fflate");
    const { readZip } = await import("@/lib/investor-room-files");
    const bytes = zipSync({
      "room/": new Uint8Array(),
      "room/index.html": strToU8("<html></html>"),
      "room/slides/01.png": new Uint8Array([1, 2, 3]),
    });
    const { files, skipped } = await readZip(new File([new Uint8Array(bytes)], "room.zip"), LIMITS);
    expect(skipped).toEqual([]);
    expect(files.map((f) => [f.path, f.size])).toEqual([
      ["room/index.html", 13],
      ["room/slides/01.png", 3],
    ]);
    const prepared = prepareUpload(files, LIMITS, skipped);
    expect(prepared.files.map((f) => f.uploadPath)).toEqual(["index.html", "slides/01.png"]);
    expect(await (await prepared.files[1].read()).arrayBuffer()).toEqual(new Uint8Array([1, 2, 3]).buffer);
  });
});

describe("investor room: what the zip reader counts", () => {
  it("never lets a hidden file crowd a page's own file out of the limits", async () => {
    const { zipSync, strToU8 } = await import("fflate");
    const { readZip } = await import("@/lib/investor-room-files");
    const bytes = zipSync({
      "index.html": strToU8("<html></html>"),
      ".hidden.png": new Uint8Array(20),
      "a.png": new Uint8Array(20),
    });
    const zip = new File([new Uint8Array(bytes)], "room.zip");
    for (const limits of [
      { ...LIMITS, maxTotalBytes: 40 },
      { ...LIMITS, maxFiles: 2 },
    ]) {
      const read = await readZip(zip, limits);
      const prepared = prepareUpload(read.files, limits, read.skipped);
      expect(prepared.problem).toBeNull();
      expect(prepared.files.map((f) => f.uploadPath)).toEqual(["a.png", "index.html"]);
      expect(prepared.skipped).toEqual([{ path: ".hidden.png", reason: "hidden file" }]);
    }
  });

  it("reads a zip's wrapping folder from every path in it, not just what was unpacked", async () => {
    const { zipSync, strToU8 } = await import("fflate");
    const { readZip } = await import("@/lib/investor-room-files");
    const bytes = zipSync({
      "deck/index.html": strToU8("<html></html>"),
      "deck/_room/x.png": new Uint8Array(4),
      "_room/x.png": new Uint8Array(4),
    });
    const one = { ...LIMITS, maxFiles: 1 };
    const read = await readZip(new File([new Uint8Array(bytes)], "room.zip"), one);
    expect(read.files.map((f) => f.path)).toEqual(["deck/index.html"]);
    // Two top-level folders: no wrapper, so `deck/_room/x.png` is part of the
    // page (only a top-level `_room` is the room's own): refused, not cut short.
    expect(prepareUpload(read.files, one, read.skipped).problem).toBe(
      "That is 2 files; the room takes at most 1.",
    );
  });

  it("reads a zip as the same files picked as a folder, whatever it skipped before unpacking", async () => {
    const { zipSync, strToU8 } = await import("fflate");
    const { readZip } = await import("@/lib/investor-room-files");
    const entries = {
      "deck/index.html": strToU8("<html></html>"),
      "deck/_room/x.png": new Uint8Array(4),
      "other/ignore.mov": new Uint8Array(4),
    };
    const one = { ...LIMITS, maxFiles: 1 };
    const read = await readZip(new File([new Uint8Array(zipSync(entries))], "room.zip"), one);
    const asZip = prepareUpload(read.files, one, read.skipped);
    const asFolder = prepareUpload(
      Object.entries(entries).map(([path, bytes]) => file(path, bytes.length)),
      one,
    );
    expect(asZip.problem).toBe("That is 2 files; the room takes at most 1.");
    expect(asZip.problem).toBe(asFolder.problem);
  });

  it("counts only files that would go up against the limits", async () => {
    const { zipSync, strToU8 } = await import("fflate");
    const { readZip } = await import("@/lib/investor-room-files");
    const long = `${"a".repeat(201)}.png`;
    const two = { ...LIMITS, maxFiles: 2 };
    for (const excluded of ["_room/a.png", long]) {
      const bytes = zipSync({
        [excluded]: new Uint8Array(4),
        "index.html": strToU8("<html></html>"),
        "b.png": new Uint8Array(4),
      });
      const read = await readZip(new File([new Uint8Array(bytes)], "room.zip"), two);
      const prepared = prepareUpload(read.files, two, read.skipped);
      // As the same files picked as a folder: two files go up, the third is left out.
      expect(prepared.problem).toBeNull();
      expect(prepared.files.map((f) => f.uploadPath)).toEqual(["b.png", "index.html"]);
      expect(prepared.skipped.map((f) => f.path)).toEqual([excluded]);
    }
  });

  it("takes a leading ./ as the top of the zip, not as a hidden file", async () => {
    const { zipSync, strToU8 } = await import("fflate");
    const { readZip } = await import("@/lib/investor-room-files");
    const bytes = zipSync({ "./index.html": strToU8("<html></html>") });
    const read = await readZip(new File([new Uint8Array(bytes)], "room.zip"), LIMITS);
    expect(read.skipped).toEqual([]);
    const prepared = prepareUpload(read.files, LIMITS, read.skipped);
    expect(prepared.problem).toBeNull();
    expect(prepared.files.map((f) => f.uploadPath)).toEqual(["index.html"]);
  });

  it("refuses rather than uploads part of a page, whatever crowded it out", () => {
    const tight = { ...LIMITS, maxTotalBytes: 40 };
    const prepared = prepareUpload([file("index.html", 13), file("_room/x.png", 20)], tight, [
      { path: "a.png", reason: "past the 40 B total", over: { limit: "total", size: 20 } },
    ]);
    expect(prepared.problem).toMatch(/^1 file wasn't read/);
  });
});

describe("investor room: zip limits before unpacking", () => {
  it("never unpacks a file the room would refuse, and lists it", async () => {
    const { zipSync, strToU8 } = await import("fflate");
    const { readZip } = await import("@/lib/investor-room-files");
    const bytes = zipSync({
      "index.html": strToU8("<html></html>"),
      "big.png": new Uint8Array(64),
      "movie.mov": new Uint8Array(8),
      "__MACOSX/._index.html": new Uint8Array(4),
    });
    const small = { ...LIMITS, maxFileBytes: 32, maxTotalBytes: 1000 };
    const { files, skipped } = await readZip(new File([new Uint8Array(bytes)], "room.zip"), small);
    expect(files.map((f) => f.path)).toEqual(["index.html"]);
    expect(skipped).toEqual([
      { path: "big.png", reason: "over 32 B" },
      { path: "movie.mov", reason: ".mov isn't served" },
    ]);
    const prepared = prepareUpload(files, small, skipped);
    expect(prepared.skipped.map((s) => s.path)).toEqual(["big.png", "movie.mov"]);
    expect(prepared.problem).toBeNull();
  });

  it("stops at the total size, and one past the file count", async () => {
    const { zipSync, strToU8 } = await import("fflate");
    const { readZip } = await import("@/lib/investor-room-files");
    const bytes = zipSync({
      "index.html": strToU8("<html></html>"),
      "a.png": new Uint8Array(20),
      "b.png": new Uint8Array(20),
      "c.png": new Uint8Array(20),
    });
    const tight = { ...LIMITS, maxTotalBytes: 40 };
    const byTotal = await readZip(new File([new Uint8Array(bytes)], "room.zip"), tight);
    expect(byTotal.files.map((f) => f.path)).toEqual(["index.html", "a.png"]);
    expect(byTotal.skipped.map((s) => s.reason)).toEqual(["past the 40 B total", "past the 40 B total"]);
    // What fits isn't uploaded on its own: the page is over the total, as the same folder would be.
    expect(prepareUpload(byTotal.files, tight, byTotal.skipped).problem).toBe(
      "That is 73 B; the room takes at most 40 B.",
    );
    const asFolder = prepareUpload(
      [file("index.html", 13), file("a.png", 20), file("b.png", 20), file("c.png", 20)],
      tight,
    );
    expect(asFolder.problem).toBe("That is 73 B; the room takes at most 40 B.");
    const few = { ...LIMITS, maxFiles: 2 };
    const byCount = await readZip(new File([new Uint8Array(bytes)], "room.zip"), few);
    expect(byCount.files).toHaveLength(2);
    expect(prepareUpload(byCount.files, few, byCount.skipped).problem).toBe(
      "That is 4 files; the room takes at most 2.",
    );
  });
});
