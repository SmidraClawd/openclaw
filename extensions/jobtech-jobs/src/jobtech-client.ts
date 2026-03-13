import type { JobsPluginConfig } from "./config.js";
import type { JobRecord, SearchFilters } from "./types.js";

type JobTechHit = Record<string, unknown>;

type JobTechSearchResponse = {
  hits?: JobTechHit[];
};

export async function searchJobs(
  pluginConfig: JobsPluginConfig,
  filters: SearchFilters,
): Promise<JobRecord[]> {
  const url = new URL(pluginConfig.searchUrl);
  url.searchParams.set("q", buildQuery(filters));
  url.searchParams.set("limit", String(Math.max(1, Math.min(filters.limit, 10))));

  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`JobTech API error (${response.status})`);
  }

  const payload = (await response.json()) as JobTechSearchResponse;
  const hits = Array.isArray(payload.hits) ? payload.hits : [];
  return hits.map(mapHit).filter((job) => job.id && job.headline && job.webpageUrl);
}

function buildQuery(filters: SearchFilters): string {
  return [filters.query, filters.location, filters.keywords.join(" ")]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value))
    .join(" ");
}

function mapHit(hit: JobTechHit): JobRecord {
  const description = readNestedString(hit, "description", "text");
  const location = [
    readNestedString(hit, "workplace_address", "municipality"),
    readNestedString(hit, "workplace_address", "region"),
    readNestedString(hit, "workplace_address", "country"),
  ]
    .filter(Boolean)
    .join(", ");

  return {
    id: readString(hit.id),
    headline: readString(hit.headline),
    employerName:
      readNestedString(hit, "employer", "name") ||
      readNestedString(hit, "employer", "workplace") ||
      readString(hit.employer),
    location: location || readString(hit.workplace_address) || "Sweden",
    description,
    webpageUrl: readString(hit.webpage_url),
    applicationDeadline: readString(hit.application_deadline) || undefined,
    publishedAt: readString(hit.publication_date) || undefined,
    remote: isRemoteHit(hit, description),
    relevance: typeof hit.relevance === "number" ? hit.relevance : undefined,
  };
}

function isRemoteHit(hit: JobTechHit, description: string): boolean {
  const text = [readString(hit.headline), description]
    .join(" ")
    .toLowerCase();
  if (typeof hit.remote === "boolean") {
    return hit.remote;
  }
  return text.includes("distans") || text.includes("remote") || text.includes("hybrid");
}

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function readNestedString(root: Record<string, unknown>, ...path: string[]): string {
  let current: unknown = root;
  for (const key of path) {
    if (!current || typeof current !== "object") {
      return "";
    }
    current = (current as Record<string, unknown>)[key];
  }
  return readString(current);
}