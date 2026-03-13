import { describe, expect, it } from "vitest";
import { isWatchDue } from "./watch-schedule.js";
import type { WatchConfig } from "./types.js";

function createWatch(overrides: Partial<WatchConfig> = {}): WatchConfig {
  return {
    query: "backend developer",
    keywords: [],
    remoteOnly: false,
    limit: 5,
    enabled: true,
    hours: 6,
    delivery: {
      channel: "telegram",
      target: "12345",
    },
    seenJobIds: [],
    ...overrides,
  };
}

describe("isWatchDue", () => {
  it("runs immediately when the watch has never been checked", () => {
    expect(isWatchDue(createWatch(), 1000)).toBe(true);
  });

  it("waits until the configured interval has elapsed", () => {
    const watch = createWatch({ lastCheckedAtMs: 10000, hours: 6 });

    expect(isWatchDue(watch, 10000 + 5 * 60 * 60 * 1000)).toBe(false);
    expect(isWatchDue(watch, 10000 + 6 * 60 * 60 * 1000)).toBe(true);
  });

  it("never runs disabled watches", () => {
    expect(isWatchDue(createWatch({ enabled: false }), 1000)).toBe(false);
  });
});
