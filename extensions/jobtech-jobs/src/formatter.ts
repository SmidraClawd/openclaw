import type { JobRecord, SavedJob, SearchFilters, TailoredCvResult, WatchConfig } from "./types.js";

function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }
  return `${value.slice(0, maxLength - 1)}…`;
}

export function formatSearchResults(filters: SearchFilters, jobs: JobRecord[]): string {
  if (jobs.length === 0) {
    return `No Swedish jobs found for "${filters.query}".`;
  }

  const lines = [`Found ${jobs.length} job(s) for "${filters.query}".`, ""];
  for (const job of jobs) {
    lines.push(`- ${job.id} | ${job.headline}`);
    lines.push(`  ${job.employerName} | ${job.location}`);
    lines.push(`  ${truncate(job.webpageUrl, 110)}`);
  }
  lines.push("");
  lines.push("Next: /jobs save <jobId> or /jobs apply <jobId>");
  return lines.join("\n");
}

export function formatSavedJobs(savedJobs: SavedJob[]): string {
  if (savedJobs.length === 0) {
    return "No saved jobs yet. Use /jobs search first, then /jobs save <jobId>.";
  }
  const lines = ["Saved jobs:", ""];
  for (const job of savedJobs) {
    lines.push(`- ${job.id} | ${job.headline}`);
    lines.push(`  ${job.employerName} | ${job.location}`);
    lines.push(`  ${truncate(job.webpageUrl, 110)}`);
  }
  return lines.join("\n");
}

export function formatWatchStatus(watch?: WatchConfig): string {
  if (!watch || !watch.enabled) {
    return "Job watch is off.";
  }
  return [
    "Job watch is on.",
    `Query: ${watch.query}`,
    watch.location ? `Location: ${watch.location}` : undefined,
    watch.keywords.length > 0 ? `Keywords: ${watch.keywords.join(", ")}` : undefined,
    `Remote only: ${watch.remoteOnly ? "yes" : "no"}`,
    `Check interval: ${watch.hours}h`,
    `Seen jobs: ${watch.seenJobIds.length}`,
  ]
    .filter((line): line is string => Boolean(line))
    .join("\n");
}

export function formatWatchPreview(jobs: JobRecord[]): string {
  if (jobs.length === 0) {
    return "Watch saved. No current matches yet.";
  }
  const lines = ["Watch saved. Current top matches:", ""];
  for (const job of jobs) {
    lines.push(`- ${job.id} | ${job.headline}`);
    lines.push(`  ${job.employerName} | ${job.location}`);
  }
  return lines.join("\n");
}

export function formatNotification(jobs: JobRecord[], query: string): string {
  const lines = [`New jobs for "${query}":`, ""];
  for (const job of jobs) {
    lines.push(`- ${job.headline}`);
    lines.push(`  ${job.employerName} | ${job.location}`);
    lines.push(`  ${job.webpageUrl}`);
  }
  return lines.join("\n");
}

export function formatTailoredCv(job: JobRecord, result: TailoredCvResult): string {
  const lines = [
    `Tailored CV draft for ${job.headline}`,
    "",
    `Suggested headline: ${result.headline}`,
    "",
    "Summary:",
    result.summary,
  ];

  if (result.recommendedBullets.length > 0) {
    lines.push("");
    lines.push("Recommended bullets:");
    for (const bullet of result.recommendedBullets) {
      lines.push(`- ${bullet}`);
    }
  }

  if (result.matchedKeywords.length > 0) {
    lines.push("");
    lines.push(`Matched keywords: ${result.matchedKeywords.join(", ")}`);
  }

  if (result.missingKeywords.length > 0) {
    lines.push(`Keywords to strengthen: ${result.missingKeywords.join(", ")}`);
  }

  return lines.join("\n");
}