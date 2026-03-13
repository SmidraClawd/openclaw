import type { SearchFilters } from "./types.js";

export type JobsCommandInput =
  | { kind: "help" }
  | { kind: "status" }
  | { kind: "search"; filters: SearchFilters }
  | { kind: "save"; jobId: string }
  | { kind: "saved" }
  | { kind: "apply"; jobId: string }
  | { kind: "resume-set"; text: string }
  | { kind: "resume-clear" }
  | { kind: "cv"; jobId: string }
  | { kind: "watch-status" }
  | { kind: "watch-off" }
  | { kind: "watch-run" }
  | { kind: "watch-set"; filters: SearchFilters; hours: number };

export function parseJobsCommandArgs(
  rawArgs: string,
  defaultLimit: number,
  defaultWatchHours: number = 6,
): JobsCommandInput {
  const trimmed = rawArgs.trim();
  if (!trimmed) {
    return { kind: "help" };
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const primary = (tokens.shift() ?? "").toLowerCase();

  switch (primary) {
    case "help":
      return { kind: "help" };
    case "status":
      return { kind: "status" };
    case "search":
      return { kind: "search", filters: parseSearchFilters(tokens, defaultLimit) };
    case "save":
      return { kind: "save", jobId: tokens.join(" ").trim() };
    case "saved":
      return { kind: "saved" };
    case "apply":
      return { kind: "apply", jobId: tokens.join(" ").trim() };
    case "resume": {
      const action = (tokens.shift() ?? "").toLowerCase();
      if (action === "clear") {
        return { kind: "resume-clear" };
      }
      if (action === "set") {
        return { kind: "resume-set", text: tokens.join(" ").trim() };
      }
      return { kind: "help" };
    }
    case "cv":
      return { kind: "cv", jobId: tokens.join(" ").trim() };
    case "watch": {
      const action = (tokens.shift() ?? "status").toLowerCase();
      if (action === "status") {
        return { kind: "watch-status" };
      }
      if (action === "off") {
        return { kind: "watch-off" };
      }
      if (action === "run") {
        return { kind: "watch-run" };
      }
      if (action === "set") {
        const parsed = parseSearchFilters(tokens, defaultLimit);
        return {
          kind: "watch-set",
          filters: parsed,
          hours: parsedHours(tokens) ?? defaultWatchHours,
        };
      }
      return { kind: "help" };
    }
    default:
      return { kind: "search", filters: parseSearchFilters([primary, ...tokens], defaultLimit) };
  }
}

function parseSearchFilters(tokens: string[], defaultLimit: number): SearchFilters {
  const keywords: string[] = [];
  const queryParts: string[] = [];
  let location: string | undefined;
  let remoteOnly = false;
  let limit = defaultLimit;

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index] ?? "";
    if (!token.startsWith("--")) {
      queryParts.push(token);
      continue;
    }
    const flag = token.toLowerCase();
    const next = tokens[index + 1];
    switch (flag) {
      case "--location":
        if (next) {
          location = next;
          index += 1;
        }
        break;
      case "--keywords":
        if (next) {
          keywords.push(
            ...next
              .split(",")
              .map((value) => value.trim().toLowerCase())
              .filter(Boolean),
          );
          index += 1;
        }
        break;
      case "--remote":
        remoteOnly = true;
        break;
      case "--limit":
        if (next) {
          const parsed = Number.parseInt(next, 10);
          if (Number.isFinite(parsed) && parsed > 0) {
            limit = Math.min(10, Math.max(1, parsed));
          }
          index += 1;
        }
        break;
      case "--hours":
        if (next) {
          index += 1;
        }
        break;
      default:
        break;
    }
  }

  return {
    query: queryParts.join(" ").trim(),
    location,
    keywords,
    remoteOnly,
    limit,
  };
}

function parsedHours(tokens: string[]): number | null {
  for (let index = 0; index < tokens.length; index += 1) {
    if ((tokens[index] ?? "").toLowerCase() !== "--hours") {
      continue;
    }
    const next = tokens[index + 1];
    if (!next) {
      return null;
    }
    const parsed = Number.parseInt(next, 10);
    if (!Number.isFinite(parsed)) {
      return null;
    }
    return Math.min(24, Math.max(1, parsed));
  }
  return null;
}
