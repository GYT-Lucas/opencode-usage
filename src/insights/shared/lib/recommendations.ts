/** Explanation and threshold copy shared by the line and native recommendation details. */
export type RuleDetail = {
  why: string;
  action: string;
  setting?: string | undefined;
};

export const RULE_DETAIL: Record<string, RuleDetail> = {
  "long-context": {
    why: "相当比例的步骤上下文超过 300k Token，每次请求都要重发大段提示，而压缩触发得太晚。",
    action: "把 compaction.buffer 调低，让压缩更早触发。",
    setting: "compaction.buffer",
  },
  "shell-output": {
    why: "Shell 输出被导入上下文后又被后续步骤反复重读；裁剪它可以缩小之后的每一次提示。",
    action: "用 tool_output.max_bytes 或 tool_output.max_lines 裁剪工具输出。",
    setting: "tool_output.max_bytes or tool_output.max_lines",
  },
  "subagent-reports": {
    why: "子代理的最终报告进入父会话上下文，并被其后的步骤反复重读。",
    action: "要求子代理给出更简短的最终报告。",
  },
  "unused-skill": {
    why: "某个技能目录条目或激活内容被反复加载，但对重读成本的贡献很小；技能目录本身也是每次请求的一部分。",
    action: "从目录中移除未使用的技能，或停用其自动调用。",
  },
  "heavy-start": {
    why: "由于继承了工具、指令和技能，该代理的新会话带着很大的固定提示启动。",
    action: "检查该代理继承的工具与指令。",
  },
  "long-conversation": {
    why: "会话持续超过 24 小时会积累回合并重读较早的上下文；每个任务开一个新会话可以让上下文更小、缓存更健康。",
    action: "为每个任务开启新会话。",
  },
};
