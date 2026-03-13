import type { WatchConfig } from "./types.js";

export function isWatchDue(
  watch: Pick<WatchConfig, "enabled" | "hours" | "lastCheckedAtMs">,
  nowMs: number,
): boolean {
  if (!watch.enabled) {
    return false;
  }
  if (typeof watch.lastCheckedAtMs !== "number" || !Number.isFinite(watch.lastCheckedAtMs)) {
    return true;
  }
  return nowMs - watch.lastCheckedAtMs >= watch.hours * 60 * 60 * 1000;
}
