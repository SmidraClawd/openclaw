import type {
  AnyAgentTool,
  OpenClawPluginApi,
  OpenClawPluginService,
} from "openclaw/plugin-sdk/jobtech-jobs";
import { createJobsCommand } from "./src/command.js";
import { resolvePluginConfig } from "./src/config.js";
import { createJobsWatchService } from "./src/service.js";
import { JobsStateStore } from "./src/store.js";
import { createJobsTool } from "./src/tool.js";

export default function register(api: OpenClawPluginApi) {
  const pluginConfig = resolvePluginConfig(api.pluginConfig);
  const store = new JobsStateStore(api.runtime.state.resolveStateDir(), api.id);

  api.registerTool(createJobsTool(api, store, pluginConfig) as AnyAgentTool, { optional: true });
  api.registerCommand(createJobsCommand(store, pluginConfig));
  api.registerService(createJobsWatchService(api, store, pluginConfig) as OpenClawPluginService);
}
