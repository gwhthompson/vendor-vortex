import {
  generateHelpers,
  useDisplayMode,
  useLayout,
  useSendFollowUpMessage,
  useWidgetState,
} from "skybridge/web";
import type { AppType } from "../../server/src/server.js";

export const { useToolInfo, useCallTool } = generateHelpers<AppType>();
export { useWidgetState, useDisplayMode, useSendFollowUpMessage, useLayout };
