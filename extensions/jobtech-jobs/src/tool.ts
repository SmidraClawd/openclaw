import { Type } from "@sinclair/typebox";
import type {
  AnyAgentTool,
  OpenClawPluginApi,
  OpenClawPluginToolContext,
} from "openclaw/plugin-sdk/jobtech-jobs";
import type { JobsPluginConfig } from "./config.js";
import {
  clearStoredResume,
  formatStatusText,
  listSavedJobs,
  rememberJobsForUser,
  resolveJobForUser,
  runJobSearch,
  saveJobForUser,
  saveResumeForUser,
  tailorCvForUser,
} from "./actions.js";
import { JobsStateStore, buildUserKey, ensureUser } from "./store.js";

function json(text: string, details: unknown) {
  return {
    content: [{ type: "text" as const, text }],
    details,
  };
}

export function createJobsTool(
  api: OpenClawPluginApi,
  store: JobsStateStore,
  pluginConfig: JobsPluginConfig,
): AnyAgentTool {
  return {
    name: "jobtech_jobs",
    label: "JobTech Jobs",
    description:
      "Search Swedish jobs, save candidate roles, store resume text, and tailor CV drafts against a saved job.",
    parameters: Type.Object({
      action: Type.String({ description: "search, save_job, list_saved, apply_link, save_resume, clear_resume, tailor_cv, status" }),
      query: Type.Optional(Type.String({ description: "Search query for Swedish jobs." })),
      location: Type.Optional(Type.String({ description: "Optional location filter." })),
      keywords: Type.Optional(Type.String({ description: "Comma-separated keywords." })),
      remoteOnly: Type.Optional(Type.Boolean({ description: "Prefer remote jobs only." })),
      limit: Type.Optional(Type.Number({ description: "Maximum number of jobs to return." })),
      jobId: Type.Optional(Type.String({ description: "Cached or saved JobTech job id." })),
      resumeText: Type.Optional(Type.String({ description: "Resume text to save or tailor." })),
    }),
    async execute(_toolCallId: string, params: Record<string, unknown>, ctx?: OpenClawPluginToolContext) {
      const userKey = buildUserKey({
        channel: ctx?.messageChannel ?? "agent",
        senderId: ctx?.requesterSenderId ?? ctx?.sessionKey ?? ctx?.sessionId,
        accountId: ctx?.agentAccountId,
      });
      if (!userKey) {
        throw new Error("jobtech_jobs requires requester identity or session context");
      }
      const action = typeof params.action === "string" ? params.action.trim().toLowerCase() : "";

      switch (action) {
        case "search": {
          const query = typeof params.query === "string" ? params.query.trim() : "";
          if (!query) {
            throw new Error("query required for search");
          }
          const location = typeof params.location === "string" ? params.location.trim() : undefined;
          const keywords =
            typeof params.keywords === "string"
              ? params.keywords
                  .split(",")
                  .map((value) => value.trim().toLowerCase())
                  .filter(Boolean)
              : [];
          const remoteOnly = params.remoteOnly === true;
          const limit =
            typeof params.limit === "number" && Number.isFinite(params.limit)
              ? Math.max(1, Math.min(10, Math.trunc(params.limit)))
              : pluginConfig.defaultLimit;
          const jobs = await runJobSearch(pluginConfig, { query, location, keywords, remoteOnly, limit });
          await store.transact((state) => {
            const user = ensureUser(state, userKey, {
              senderId: ctx?.requesterSenderId ?? ctx?.sessionKey ?? ctx?.sessionId ?? userKey,
              channel: ctx?.messageChannel ?? "agent",
              accountId: ctx?.agentAccountId,
            });
            rememberJobsForUser(user, jobs);
          });
          return json(`Found ${jobs.length} job(s) for ${query}.`, { jobs });
        }
        case "save_job": {
          const jobId = typeof params.jobId === "string" ? params.jobId.trim() : "";
          if (!jobId) {
            throw new Error("jobId required for save_job");
          }
          const savedJob = await store.transact((state) => {
            const user = ensureUser(state, userKey, {
              senderId: ctx?.requesterSenderId ?? ctx?.sessionKey ?? ctx?.sessionId ?? userKey,
              channel: ctx?.messageChannel ?? "agent",
              accountId: ctx?.agentAccountId,
            });
            return saveJobForUser(user, jobId);
          });
          if (!savedJob) {
            throw new Error(`job ${jobId} was not found in cached results`);
          }
          return json(`Saved ${savedJob.headline}.`, { job: savedJob });
        }
        case "list_saved": {
          const state = await store.read();
          const user = state.users[userKey];
          return json(listSavedJobs(user), { jobs: Object.values(user?.savedJobs ?? {}) });
        }
        case "apply_link": {
          const jobId = typeof params.jobId === "string" ? params.jobId.trim() : "";
          if (!jobId) {
            throw new Error("jobId required for apply_link");
          }
          const state = await store.read();
          const job = resolveJobForUser(state.users[userKey], jobId);
          if (!job) {
            throw new Error(`job ${jobId} was not found`);
          }
          return json(job.webpageUrl, { job });
        }
        case "save_resume": {
          const resumeText = typeof params.resumeText === "string" ? params.resumeText.trim() : "";
          if (!resumeText) {
            throw new Error("resumeText required for save_resume");
          }
          await store.transact((state) => {
            const user = ensureUser(state, userKey, {
              senderId: ctx?.requesterSenderId ?? ctx?.sessionKey ?? ctx?.sessionId ?? userKey,
              channel: ctx?.messageChannel ?? "agent",
              accountId: ctx?.agentAccountId,
            });
            saveResumeForUser(user, resumeText);
          });
          return json("Saved resume text.", { saved: true });
        }
        case "clear_resume": {
          await store.transact((state) => {
            const user = ensureUser(state, userKey, {
              senderId: ctx?.requesterSenderId ?? ctx?.sessionKey ?? ctx?.sessionId ?? userKey,
              channel: ctx?.messageChannel ?? "agent",
              accountId: ctx?.agentAccountId,
            });
            clearStoredResume(user);
          });
          return json("Cleared resume text.", { cleared: true });
        }
        case "tailor_cv": {
          const jobId = typeof params.jobId === "string" ? params.jobId.trim() : "";
          if (!jobId) {
            throw new Error("jobId required for tailor_cv");
          }
          const result = await store.transact((state) => {
            const user = ensureUser(state, userKey, {
              senderId: ctx?.requesterSenderId ?? ctx?.sessionKey ?? ctx?.sessionId ?? userKey,
              channel: ctx?.messageChannel ?? "agent",
              accountId: ctx?.agentAccountId,
            });
            const resumeText = typeof params.resumeText === "string" ? params.resumeText.trim() : undefined;
            if (resumeText) {
              saveResumeForUser(user, resumeText);
            }
            return tailorCvForUser(user, jobId, resumeText);
          });
          if (!result) {
            throw new Error("No stored resume text or matching job found");
          }
          return json(result, { tailored: true });
        }
        case "status": {
          const state = await store.read();
          return json(formatStatusText(state.users[userKey]), { user: state.users[userKey] ?? null });
        }
        default:
          throw new Error(`Unknown action: ${action || "(empty)"}`);
      }
    },
  };
}