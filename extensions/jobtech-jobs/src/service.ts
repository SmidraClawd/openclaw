import { formatNotification } from "./formatter.js";
import type { JobsPluginConfig } from "./config.js";
import { markWatchChecked, rememberJobsForUser, runJobSearch } from "./actions.js";
import type {
  OpenClawPluginApi,
  OpenClawPluginService,
} from "openclaw/plugin-sdk/jobtech-jobs";
import { JobsStateStore } from "./store.js";
import type { WatchConfig } from "./types.js";

const SERVICE_POLL_INTERVAL_MS = 60 * 60 * 1000;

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

export function createJobsWatchService(
  api: OpenClawPluginApi,
  store: JobsStateStore,
  pluginConfig: JobsPluginConfig,
): OpenClawPluginService {
  let timer: NodeJS.Timeout | undefined;
  let running = false;

  const runOnce = async () => {
    if (running) {
      return;
    }
    running = true;
    try {
      const snapshot = await store.read();
      const nowMs = Date.now();
      for (const [userKey, user] of Object.entries(snapshot.users)) {
        const watch = user.watch;
        if (!watch?.enabled || watch.delivery.channel !== "telegram" || !isWatchDue(watch, nowMs)) {
          continue;
        }

        const jobs = await runJobSearch(pluginConfig, watch);
        const fresh = jobs
          .filter((job) => !watch.seenJobIds.includes(job.id))
          .slice(0, pluginConfig.notificationLimit);

        if (fresh.length === 0) {
          await store.transact((state) => {
            const liveUser = state.users[userKey];
            if (!liveUser?.watch) {
              return;
            }
            rememberJobsForUser(liveUser, jobs);
            markWatchChecked(liveUser, jobs);
          });
          continue;
        }

        await api.runtime.channel.telegram.sendMessageTelegram(
          watch.delivery.target,
          formatNotification(fresh, watch.query),
          {
            accountId: watch.delivery.accountId,
            messageThreadId: watch.delivery.messageThreadId,
          },
        );

        await store.transact((state) => {
          const liveUser = state.users[userKey];
          if (!liveUser?.watch) {
            return;
          }
          rememberJobsForUser(liveUser, jobs);
          markWatchChecked(liveUser, jobs);
          liveUser.watch.lastNotifiedAtMs = Date.now();
        });
      }
    } catch (error) {
      api.logger.warn(`jobtech-jobs watcher failed: ${String(error)}`);
    } finally {
      running = false;
    }
  };

  return {
    id: "jobtech-jobs-watch",
    start: async (ctx) => {
      await runOnce().catch((error) => {
        api.logger.warn(`jobtech-jobs initial watcher run failed: ${String(error)}`);
      });

      // Poll hourly and honor each user's own watch.hours setting before querying JobTech.
      timer = setInterval(() => {
        void runOnce();
      }, SERVICE_POLL_INTERVAL_MS);
      timer.unref?.();
      ctx.logger.info(
        `jobtech-jobs watch service started (poll 1h, default watch ${pluginConfig.checkIntervalHours}h)`,
      );
    },
    stop: async (ctx) => {
      if (timer) {
        clearInterval(timer);
        timer = undefined;
      }
      ctx.logger.info("jobtech-jobs watch service stopped");
    },
  };
}
