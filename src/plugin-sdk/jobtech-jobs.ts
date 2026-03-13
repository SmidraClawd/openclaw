// Narrow plugin-sdk surface for the bundled jobtech-jobs plugin.

export type { OpenClawConfig } from "../config/config.js";
export type {
  AnyAgentTool,
  OpenClawPluginApi,
  OpenClawPluginCommandDefinition,
  OpenClawPluginService,
  OpenClawPluginToolContext,
  PluginCommandContext,
  PluginLogger,
} from "../plugins/types.js";
export {
  readJsonFileWithFallback,
  writeJsonFileAtomically,
} from "./json-store.js";