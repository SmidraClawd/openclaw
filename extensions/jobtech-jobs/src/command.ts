import type { PluginCommandContext } from "openclaw/plugin-sdk/jobtech-jobs";
import { parseJobsCommandArgs } from "./args.js";
import {
  buildSearchText,
  buildWatchPreviewText,
  buildWatchSetupText,
  clearStoredResume,
  formatStatusText,
  listSavedJobs,
  markWatchChecked,
  rememberJobsForUser,
  resolveDeliveryTarget,
  resolveJobForUser,
  resolveOrCreateUser,
  runJobSearch,
  saveJobForUser,
  saveResumeForUser,
  setUserWatch,
  tailorCvForUser,
  turnWatchOff,
} from "./actions.js";
import type { JobsPluginConfig } from "./config.js";
import { JobsStateStore, buildUserKey } from "./store.js";

function helpText(): string {
  return [
    "Jobs commands:",
    "",
    "/jobs search <query> [--location stockholm] [--keywords react,typescript] [--remote] [--limit 5]",
    "/jobs save <jobId>",
    "/jobs saved",
    "/jobs apply <jobId>",
    "/jobs watch set <query> [--location stockholm] [--keywords react,typescript] [--remote] [--hours 6]",
    "/jobs watch status",
    "/jobs watch run",
    "/jobs watch off",
    "/jobs resume set <paste resume text>",
    "/jobs resume clear",
    "/jobs cv <jobId>",
    "/jobs status",
  ].join("\n");
}

export function createJobsCommand(store: JobsStateStore, pluginConfig: JobsPluginConfig) {
  return {
    name: "jobs",
    nativeNames: {
      default: "jobs",
    },
    description: "Search Swedish jobs, save roles, and manage Telegram job watches.",
    acceptsArgs: true,
    handler: async (ctx: PluginCommandContext) => {
      const parsed = parseJobsCommandArgs(
        ctx.args ?? "",
        pluginConfig.defaultLimit,
        pluginConfig.checkIntervalHours,
      );
      if (parsed.kind === "help") {
        return { text: helpText() };
      }

      const userKey = buildUserKey({
        channel: ctx.channel,
        senderId: ctx.senderId,
        accountId: ctx.accountId,
      });
      if (!userKey) {
        return { text: "Could not resolve a user identity for this jobs command." };
      }

      switch (parsed.kind) {
        case "status": {
          const state = await store.read();
          return { text: formatStatusText(state.users[userKey]) };
        }
        case "search": {
          if (!parsed.filters.query) {
            return {
              text: "Usage: /jobs search <query> [--location ...] [--keywords a,b] [--remote]",
            };
          }
          const jobs = await runJobSearch(pluginConfig, parsed.filters);
          await store.transact((state) => {
            const user = resolveOrCreateUser(state, userKey, ctx);
            rememberJobsForUser(user, jobs);
          });
          return { text: buildSearchText(parsed.filters, jobs) };
        }
        case "save": {
          if (!parsed.jobId) {
            return { text: "Usage: /jobs save <jobId>" };
          }
          const savedJob = await store.transact((state) => {
            const user = resolveOrCreateUser(state, userKey, ctx);
            return saveJobForUser(user, parsed.jobId);
          });
          return savedJob
            ? { text: `Saved ${savedJob.headline}.` }
            : { text: `Job ${parsed.jobId} is not in your recent search cache.` };
        }
        case "saved": {
          const state = await store.read();
          return { text: listSavedJobs(state.users[userKey]) };
        }
        case "apply": {
          if (!parsed.jobId) {
            return { text: "Usage: /jobs apply <jobId>" };
          }
          const state = await store.read();
          const job = resolveJobForUser(state.users[userKey], parsed.jobId);
          return job
            ? { text: `${job.headline}\n${job.webpageUrl}` }
            : { text: `No saved or cached job found for ${parsed.jobId}.` };
        }
        case "resume-set": {
          if (!parsed.text) {
            return { text: "Usage: /jobs resume set <paste resume text>" };
          }
          await store.transact((state) => {
            const user = resolveOrCreateUser(state, userKey, ctx);
            saveResumeForUser(user, parsed.text);
          });
          return { text: "Saved resume text for future CV tailoring." };
        }
        case "resume-clear": {
          await store.transact((state) => {
            const user = resolveOrCreateUser(state, userKey, ctx);
            clearStoredResume(user);
          });
          return { text: "Cleared stored resume text." };
        }
        case "cv": {
          if (!parsed.jobId) {
            return { text: "Usage: /jobs cv <jobId>" };
          }
          const result = await store.transact((state) => {
            const user = resolveOrCreateUser(state, userKey, ctx);
            return tailorCvForUser(user, parsed.jobId);
          });
          return {
            text:
              result ??
              "No resume text or matching job available. Run /jobs resume set ... first.",
          };
        }
        case "watch-status": {
          const state = await store.read();
          return { text: formatStatusText(state.users[userKey], true) };
        }
        case "watch-off": {
          await store.transact((state) => {
            const user = resolveOrCreateUser(state, userKey, ctx);
            turnWatchOff(user);
          });
          return { text: "Job watch turned off." };
        }
        case "watch-run": {
          const result = await store.transact(async (state) => {
            const user = resolveOrCreateUser(state, userKey, ctx);
            if (!user.watch?.enabled) {
              return "No watch configured.";
            }
            const jobs = await runJobSearch(pluginConfig, user.watch);
            rememberJobsForUser(user, jobs);
            const text = buildWatchPreviewText(user, jobs, pluginConfig.notificationLimit, true);
            markWatchChecked(user, jobs);
            return text;
          });
          return { text: result };
        }
        case "watch-set": {
          if (!parsed.filters.query) {
            return {
              text:
                "Usage: /jobs watch set <query> [--location ...] [--keywords a,b] [--remote] [--hours 6]",
            };
          }
          const delivery = resolveDeliveryTarget(ctx);
          if (!delivery) {
            return { text: "Automatic watch delivery is Telegram-only in this version." };
          }
          const jobs = await runJobSearch(pluginConfig, parsed.filters);
          await store.transact((state) => {
            const user = resolveOrCreateUser(state, userKey, ctx);
            rememberJobsForUser(user, jobs);
            setUserWatch(user, parsed.filters, parsed.hours, delivery, jobs.map((job) => job.id));
          });
          return { text: buildWatchSetupText(jobs, pluginConfig.notificationLimit) };
        }
        default:
          return { text: helpText() };
      }
    },
  };
}
