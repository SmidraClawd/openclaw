export type DeliveryTarget = {
  channel: "telegram";
  target: string;
  accountId?: string;
  messageThreadId?: number;
};

export type SearchFilters = {
  query: string;
  location?: string;
  keywords: string[];
  remoteOnly: boolean;
  limit: number;
};

export type JobRecord = {
  id: string;
  headline: string;
  employerName: string;
  location: string;
  description: string;
  webpageUrl: string;
  applicationDeadline?: string;
  publishedAt?: string;
  remote: boolean;
  relevance?: number;
};

export type SavedJob = JobRecord & {
  savedAtMs: number;
};

export type WatchConfig = SearchFilters & {
  enabled: boolean;
  hours: number;
  delivery: DeliveryTarget;
  seenJobIds: string[];
  lastCheckedAtMs?: number;
  lastNotifiedAtMs?: number;
};

export type UserState = {
  senderId: string;
  channel: string;
  accountId?: string;
  cachedJobs: Record<string, JobRecord>;
  savedJobs: Record<string, SavedJob>;
  resumeText?: string;
  resumeUpdatedAtMs?: number;
  watch?: WatchConfig;
};

export type JobsPluginState = {
  version: 1;
  users: Record<string, UserState>;
};

export type TailoredCvResult = {
  headline: string;
  summary: string;
  matchedKeywords: string[];
  missingKeywords: string[];
  recommendedBullets: string[];
};