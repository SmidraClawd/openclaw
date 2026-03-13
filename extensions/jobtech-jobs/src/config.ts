export type JobsPluginConfig = {
  searchUrl: string;
  checkIntervalHours: number;
  defaultLimit: number;
  notificationLimit: number;
};

const DEFAULTS: JobsPluginConfig = {
  searchUrl: "https://jobsearch.api.jobtechdev.se/search",
  checkIntervalHours: 6,
  defaultLimit: 5,
  notificationLimit: 3,
};

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

export function resolvePluginConfig(raw: unknown): JobsPluginConfig {
  const cfg = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const searchUrl = typeof cfg.searchUrl === "string" && cfg.searchUrl.trim()
    ? cfg.searchUrl.trim()
    : DEFAULTS.searchUrl;

  return {
    searchUrl,
    checkIntervalHours: clampInt(cfg.checkIntervalHours, 1, 24, DEFAULTS.checkIntervalHours),
    defaultLimit: clampInt(cfg.defaultLimit, 1, 10, DEFAULTS.defaultLimit),
    notificationLimit: clampInt(cfg.notificationLimit, 1, 5, DEFAULTS.notificationLimit),
  };
}