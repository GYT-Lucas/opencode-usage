/** @jsxImportSource @opentui/solid */
import type { Context } from "@opencode/plugin/tui/context";
import { type TurnStats } from "../shared/lib/core.js";
import { type PanelView, type RangeKey } from "../shared/lib/panel-data.js";
export declare const __test: {
  line: ((sessionID: string) => TurnStats | undefined) | undefined;
  lineText: ((sessionID: string) => string) | undefined;
  open: ((input?: string) => boolean) | undefined;
  state:
    | (() => {
        view: PanelView;
        range: RangeKey;
      })
    | undefined;
};
/**
 * 合并插件的 TUI 端挂载点：原 opencode-usage-insights 的独立插件入口改写为
 * 可由主插件（@gyt-lucas/opencode-usage）的 TUI setup 调用的挂载函数。
 * 注册三条界面贡献：composer 顶部行、统计面板、侧栏回合历史，以及
 * /usage-insights 与 /insights-settings 两个命令。返回清理函数。
 */
export declare function mountInsightsTui(ctx: Context): () => void;
