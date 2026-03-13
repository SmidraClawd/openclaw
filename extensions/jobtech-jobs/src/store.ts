import path from "node:path";
import {
  readJsonFileWithFallback,
  writeJsonFileAtomically,
} from "openclaw/plugin-sdk/jobtech-jobs";
import type { JobsPluginState, UserState } from "./types.js";

const EMPTY_STATE: JobsPluginState = {
  version: 1,
  users: {},
};

export function buildUserKey(params: {
  channel: string;
  senderId?: string;
  accountId?: string;
}): string | null {
  const senderId = params.senderId?.trim();
  if (!senderId) {
    return null;
  }
  const channel = params.channel.trim().toLowerCase();
  const accountId = params.accountId?.trim() || "default";
  return `${channel}:${accountId}:${senderId}`;
}

export class JobsStateStore {
  private readonly filePath: string;
  private queue: Promise<void> = Promise.resolve();

  constructor(stateDir: string, pluginId: string) {
    this.filePath = path.join(stateDir, pluginId, "state.json");
  }

  async read(): Promise<JobsPluginState> {
    const { value } = await readJsonFileWithFallback(this.filePath, EMPTY_STATE);
    return sanitizeState(value);
  }

  async transact<T>(mutator: (state: JobsPluginState) => Promise<T> | T): Promise<T> {
    const run = this.queue.then(async () => {
      const state = await this.read();
      const result = await mutator(state);
      await writeJsonFileAtomically(this.filePath, state);
      return result;
    });
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return await run;
  }
}

export function ensureUser(state: JobsPluginState, userKey: string, params: {
  senderId: string;
  channel: string;
  accountId?: string;
}): UserState {
  const existing = state.users[userKey];
  if (existing) {
    existing.senderId = params.senderId;
    existing.channel = params.channel;
    existing.accountId = params.accountId;
    existing.cachedJobs = existing.cachedJobs ?? {};
    existing.savedJobs = existing.savedJobs ?? {};
    return existing;
  }
  const created: UserState = {
    senderId: params.senderId,
    channel: params.channel,
    accountId: params.accountId,
    cachedJobs: {},
    savedJobs: {},
  };
  state.users[userKey] = created;
  return created;
}

function sanitizeState(input: JobsPluginState): JobsPluginState {
  const state = input && typeof input === "object" ? input : EMPTY_STATE;
  const users = state.users && typeof state.users === "object" ? state.users : {};
  const normalized: JobsPluginState = {
    version: 1,
    users: {},
  };

  for (const [key, rawUser] of Object.entries(users)) {
    if (!rawUser || typeof rawUser !== "object") {
      continue;
    }
    const user = rawUser as UserState;
    normalized.users[key] = {
      senderId: typeof user.senderId === "string" ? user.senderId : "",
      channel: typeof user.channel === "string" ? user.channel : "",
      accountId: typeof user.accountId === "string" ? user.accountId : undefined,
      cachedJobs: user.cachedJobs && typeof user.cachedJobs === "object" ? user.cachedJobs : {},
      savedJobs: user.savedJobs && typeof user.savedJobs === "object" ? user.savedJobs : {},
      resumeText: typeof user.resumeText === "string" ? user.resumeText : undefined,
      resumeUpdatedAtMs:
        typeof user.resumeUpdatedAtMs === "number" ? user.resumeUpdatedAtMs : undefined,
      watch: user.watch,
    };
  }

  return normalized;
}