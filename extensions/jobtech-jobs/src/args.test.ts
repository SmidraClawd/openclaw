import { describe, expect, it } from "vitest";
import { parseJobsCommandArgs } from "./args.js";

describe("parseJobsCommandArgs", () => {
  it("parses search flags", () => {
    const parsed = parseJobsCommandArgs(
      "search backend developer --location stockholm --keywords react,typescript --remote --limit 7",
      5,
    );

    expect(parsed).toEqual({
      kind: "search",
      filters: {
        query: "backend developer",
        location: "stockholm",
        keywords: ["react", "typescript"],
        remoteOnly: true,
        limit: 7,
      },
    });
  });

  it("parses watch setup hours", () => {
    const parsed = parseJobsCommandArgs(
      "watch set data engineer --location malmo --hours 12",
      5,
      6,
    );

    expect(parsed).toEqual({
      kind: "watch-set",
      filters: {
        query: "data engineer",
        location: "malmo",
        keywords: [],
        remoteOnly: false,
        limit: 5,
      },
      hours: 12,
    });
  });

  it("uses plugin default watch hours when --hours is omitted", () => {
    const parsed = parseJobsCommandArgs(
      "watch set react developer --location stockholm",
      5,
      8,
    );

    expect(parsed).toEqual({
      kind: "watch-set",
      filters: {
        query: "react developer",
        location: "stockholm",
        keywords: [],
        remoteOnly: false,
        limit: 5,
      },
      hours: 8,
    });
  });
});
