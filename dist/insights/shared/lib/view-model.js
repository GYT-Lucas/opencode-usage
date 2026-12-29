export const LOSS_BADGE = "⚠ 缓存丢失";
export function nativeTone(tone) {
  switch (tone) {
    case "muted":
    case "accent":
    case "success":
    case "warning":
    case "danger":
      return tone;
    default:
      return "base";
  }
}
export function lossLegend(label = "缓存丢失") {
  return {
    label,
    tone: "warning",
    loss: true,
    help: "缓存丢失：本应命中提示词缓存的缓存 Token，服务商未再从缓存读取",
  };
}
/** Shared hover explanations for the three prompt-token segments. */
export const PROMPT_LEGEND_HELP = {
  cached: "从服务商提示词缓存读取的提示 Token",
  fresh: "全新发送的提示 Token（未走缓存）",
  write: "写入服务商提示词缓存的提示 Token",
};
export function lossBadge(reason) {
  return `⚠ ${reason}`;
}
/** Strip `undefined` optional fields so the RPC payload is plain JSON. */
export function cleanNativeView(view) {
  return JSON.parse(JSON.stringify(view));
}
/** Replace a fixed-context slot block with client-built context blocks. */
export function replaceContextSlot(blocks, replacement) {
  const out = [];
  for (const block of blocks) {
    if (block.kind === "slot" && block.slot === "fixedContext") out.push(...replacement);
    else out.push(block);
  }
  return out;
}
//# sourceMappingURL=view-model.js.map
