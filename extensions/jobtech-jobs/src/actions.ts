import type { PluginCommandContext } from "openclaw/plugin-sdk/jobtech-jobs";
import type { JobsPluginConfig } from "./config.js";
import {
  formatSavedJobs,
  formatSearchResults,
  formatTailoredCv,
  formatWatchPreview,
} from "./formatter.js";
import { searchJobs } from "./jobtech-client.js";
import { ensureUser } from "./store.js";
import type {
  DeliveryTarget,
  JobRecord,
  SavedJob,
  SearchFilters,
  TailoredCvResult,
  UserState,
} from "./types.js";

const STOP_WORDS = new Set([
  "about",
  "after",
  "also",
  "and",
  "att",
  "candidate",
  "customer",
  "det",
  "eller",
  "for",
  "from",
  "har",
  "med",
  "och",
  "role",
  "that",
  "the",
  "this",
  "till",
  "with",
]);

export function resolveOrCreateUser(
  state: { users: Record<string, UserState> },
  userKey: string,
  ctx: Pick<PluginCommandContext, "senderId" | "channel" | "accountId">,
): UserState {
  return ensureUser(state, userKey, {
    senderId: ctx.senderId ?? "",
    channel: ctx.channel,
    accountId: ctx.accountId,
  });
}

export async function runJobSearch(
  pluginConfig: JobsPluginConfig,
  filters?: Pick<SearchFilters, "query" | "location" | "keywords" | "remoteOnly" | "limit">,
): Promise<JobRecord[]> {
  if (!filters?.query?.trim()) {
    return [];
  }
  const jobs = await searchJobs(pluginConfig, {
    query: filters.query,
    location: filters.location,
    keywords: filters.keywords ?? [],
    remoteOnly: filters.remoteOnly ?? false,
    limit: filters.limit ?? pluginConfig.defaultLimit,
  });
  return rankJobs(jobs, {
    query: filters.query,
    location: filters.location,
    keywords: filters.keywords ?? [],
    remoteOnly: filters.remoteOnly ?? false,
    limit: filters.limit ?? pluginConfig.defaultLimit,
  }).slice(0, filters.limit ?? pluginConfig.defaultLimit);
}

export function rememberJobsForUser(user: UserState, jobs: JobRecord[]): void {
  for (const job of jobs) {
    user.cachedJobs[job.id] = job;
  }
  const entries = Object.entries(user.cachedJobs);
  if (entries.length <= 100) {
    return;
  }
  user.cachedJobs = Object.fromEntries(entries.slice(-100));
}

export function saveJobForUser(user: UserState, jobId: string): SavedJob | null {
  const job = resolveJobForUser(user, jobId);
  if (!job) {
    return null;
  }
  const saved: SavedJob = {
    ...job,
    savedAtMs: Date.now(),
  };
  user.savedJobs[job.id] = saved;
  return saved;
}

export function listSavedJobs(user?: UserState): string {
  const saved = Object.values(user?.savedJobs ?? {}).sort((a, b) => b.savedAtMs - a.savedAtMs);
  return formatSavedJobs(saved);
}

export function resolveJobForUser(user: UserState | undefined, jobId: string): JobRecord | null {
  if (!user) {
    return null;
  }
  return user.savedJobs[jobId] ?? user.cachedJobs[jobId] ?? null;
}

export function saveResumeForUser(user: UserState, resumeText: string): void {
  user.resumeText = resumeText.trim();
  user.resumeUpdatedAtMs = Date.now();
}

export function clearStoredResume(user: UserState): void {
  user.resumeText = undefined;
  user.resumeUpdatedAtMs = undefined;
}

export function tailorCvForUser(
  user: UserState,
  jobId: string,
  resumeTextOverride?: string,
): string | null {
  const job = resolveJobForUser(user, jobId);
  const resumeText = resumeTextOverride?.trim() || user.resumeText?.trim();
  if (!job || !resumeText) {
    return null;
  }
  return formatTailoredCv(job, buildTailoredCv(job, resumeText));
}

export function setUserWatch(
  user: UserState,
  filters: SearchFilters,
  hours: number,
  delivery: DeliveryTarget,
  seenJobIds: string[],
): void {
  user.watch = {
    ...filters,
    enabled: true,
    hours,
    delivery,
    seenJobIds: Array.from(new Set(seenJobIds)),
    lastCheckedAtMs: Date.now(),
  };
}

export function turnWatchOff(user: UserState): void {
  if (!user.watch) {
    return;
  }
  user.watch.enabled = false;
}

export function resolveDeliveryTarget(ctx: PluginCommandContext): DeliveryTarget | null {
  if (ctx.channel !== "telegram") {
    return null;
  }
  const target = ctx.senderId?.trim() || ctx.from?.trim() || ctx.to?.trim();
  if (!target) {
    return null;
  }
  return {
    channel: "telegram",
    target,
    accountId: ctx.accountId,
    messageThreadId: ctx.messageThreadId,
  };
}

export function formatStatusText(user?: UserState, watchOnly: boolean = false): string {
  if (!user) {
    return watchOnly ? "Job watch is off." : "No jobs profile yet. Run /jobs search first.";
  }
  const savedCount = Object.keys(user.savedJobs).length;
  const cachedCount = Object.keys(user.cachedJobs).length;
  const watch = user.watch;
  const lines = watchOnly
    ? []
    : [
        `Saved jobs: ${savedCount}`,
        `Cached jobs: ${cachedCount}`,
        `Resume saved: ${user.resumeText ? "yes" : "no"}`,
      ];
  if (!watch || !watch.enabled) {
    lines.push("Job watch: off");
    return lines.join("\n");
  }
  lines.push(`Job watch: on (${watch.hours}h)`);
  lines.push(`Watch query: ${watch.query}`);
  if (watch.location) {
    lines.push(`Watch location: ${watch.location}`);
  }
  if (watch.keywords.length > 0) {
    lines.push(`Watch keywords: ${watch.keywords.join(", ")}`);
  }
  lines.push(`Remote only: ${watch.remoteOnly ? "yes" : "no"}`);
  return lines.join("\n");
}

export function buildSearchText(filters: SearchFilters, jobs: JobRecord[]): string {
  return formatSearchResults(filters, jobs);
}

export function buildWatchPreviewText(
  user: UserState | undefined,
  jobs: JobRecord[],
  limit: number,
  manualRun: boolean,
): string {
  if (!user?.watch) {
    return "No watch configured.";
  }
  const fresh = jobs.filter((job) => !user.watch?.seenJobIds.includes(job.id)).slice(0, limit);
  if (manualRun) {
    if (fresh.length === 0) {
      return "No new jobs since the last watch check.";
    }
    return formatWatchPreview(fresh);
  }
  return formatWatchPreview(jobs.slice(0, limit));
}

export function buildWatchSetupText(jobs: JobRecord[], limit: number): string {
  if (jobs.length === 0) {
    return "Watch saved. No current matches yet.";
  }
  return formatWatchPreview(jobs.slice(0, limit));
}

export function markWatchChecked(user: UserState, jobs: JobRecord[]): void {
  if (!user.watch) {
    return;
  }
  user.watch.lastCheckedAtMs = Date.now();
  user.watch.seenJobIds = Array.from(
    new Set([...user.watch.seenJobIds, ...jobs.map((job) => job.id)]),
  );
}

function rankJobs(jobs: JobRecord[], filters: SearchFilters): JobRecord[] {
  return jobs
    .map((job) => ({ job, score: scoreJob(job, filters) }))
    .filter((entry) => entry.score >= 0)
    .sort((left, right) => right.score - left.score)
    .map((entry) => entry.job);
}

function scoreJob(job: JobRecord, filters: SearchFilters): number {
  let score = typeof job.relevance === "number" ? job.relevance * 100 : 0;
  const haystack = `${job.headline} ${job.description} ${job.location}`.toLowerCase();
  const queryTerms = tokenize(filters.query);
  const keywordTerms = filters.keywords.map((value) => value.toLowerCase()).filter(Boolean);

  for (const term of queryTerms) {
    if (haystack.includes(term)) {
      score += 12;
    }
  }
  for (const term of keywordTerms) {
    if (haystack.includes(term)) {
      score += 8;
    }
  }
  if (filters.location && job.location.toLowerCase().includes(filters.location.toLowerCase())) {
    score += 15;
  }
  if (filters.remoteOnly) {
    score += job.remote ? 20 : -100;
  }
  return score;
}

function buildTailoredCv(job: JobRecord, resumeText: string): TailoredCvResult {
  const jobKeywords = tokenize(`${job.headline} ${job.description}`).slice(0, 16);
  const resumeKeywords = new Set(tokenize(resumeText));
  const matchedKeywords = jobKeywords.filter((keyword) => resumeKeywords.has(keyword)).slice(0, 8);
  const missingKeywords = jobKeywords.filter((keyword) => !resumeKeywords.has(keyword)).slice(0, 6);
  const recommendedBullets = selectResumeBullets(resumeText, new Set(jobKeywords)).slice(0, 4);
  const summaryPieces = [
    `Target the ${job.headline} role at ${job.employerName}.`,
    matchedKeywords.length > 0
      ? `Lead with ${matchedKeywords.join(", ")} because they already appear in your background.`
      : "Lead with your most relevant technical and delivery outcomes first.",
    missingKeywords.length > 0
      ? `Add evidence around ${missingKeywords.join(", ")} where you can support it honestly.`
      : "Use measurable outcomes and role-specific language from the job description.",
  ];

  return {
    headline: `Candidate for ${job.headline}`,
    summary: summaryPieces.join(" "),
    matchedKeywords,
    missingKeywords,
    recommendedBullets,
  };
}

function selectResumeBullets(resumeText: string, jobKeywords: Set<string>): string[] {
  const lines = resumeText
    .split(/\r?\n+/)
    .map((line) => line.replace(/^[\s\-•*]+/, "").trim())
    .filter((line) => line.length >= 24);
  const ranked = lines
    .map((line) => ({
      line,
      score: tokenize(line).filter((token) => jobKeywords.has(token)).length,
    }))
    .sort((left, right) => right.score - left.score);
  const selected = ranked.filter((entry) => entry.score > 0).map((entry) => entry.line);
  if (selected.length > 0) {
    return selected;
  }
  return lines.slice(0, 4);
}

function tokenize(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .split(/[^a-z0-9åäö]+/)
        .map((token) => token.trim())
        .filter((token) => token.length >= 3)
        .filter((token) => !STOP_WORDS.has(token)),
    ),
  );
}
