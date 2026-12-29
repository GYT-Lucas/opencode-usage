import { Plugin } from "@opencode/plugin";
/** 主插件 server 端的宿主上下文类型（与 Plugin.define 的 setup 参数一致）。 */
type InsightsServerContext = Parameters<Parameters<typeof Plugin.define>[0]["setup"]>[0];
/** 挂载后的清理函数。 */
type InsightsCleanup = () => Promise<void> | void;
/**
 * 合并插件的 server 端挂载点：原 opencode-usage-insights 的独立插件入口改写为
 * 可由主插件（@gyt-lucas/opencode-usage）的 server setup 调用的挂载函数。
 * 返回清理函数（关闭订阅、停止 worker、关闭数据库）。
 */
export declare function mountInsightsServer(ctx: InsightsServerContext): Promise<InsightsCleanup>;
export {};
