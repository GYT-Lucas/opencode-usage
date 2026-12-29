/** Widths inside the window. The host gutters, window border, padding and scrollbar reserve ten cells. */
export function studioColumns(width, content) {
  const split = width >= 92 - 10;
  const gap = width < 96 ? 1 : 2;
  const desired = Math.max(46, content + 8);
  const left = Math.min(desired, split ? width - 36 - gap * 2 : width);
  return {
    split,
    gap,
    left,
    right: split ? width - left - 1 - gap * 2 : width,
    canvas: Math.max(1, Math.min(content, left - 6)),
  };
}
export const FIELD_NAMES = {
  theme: "OpenCode 主题",
  "statusLine.detail": "详细程度",
  "statusLine.withSidebar": "与侧栏同时显示",
  "statusLine.home": "主页底部",
  "statusLine.autoScrollSeconds": "自动滚动",
  "statusLine.showPlan": "显示套餐",
  "sidebar.showPlan": "显示套餐",
  "toast.seconds": "停留时间",
  "toast.sessionTokens": "会话 Token",
  "layout.providerGap": "服务商间距",
  "layout.evenUse": "均匀使用标记（┃）",
  "colors.statusName": "状态行名称",
  "colors.account": "账户标记",
  "colors.value": "余额",
  "colors.percent": "百分比",
  "colors.good": "正常进度条",
  "colors.warning": "警告",
  "colors.low": "偏低",
  "colors.empty": "空白进度条",
  "colors.arrows": "滚动箭头",
  "words.percent": "百分比用词",
  "words.reset": "重置格式",
};
export const GUIDES = {
  sidebar: [
    "点击任意进度条、百分比、重置时间或标签进行样式设置",
    "拖动服务商、行或「+ 分隔线」来排序",
  ],
  collapsed: ["点击服务商以选择其时间窗口与行顺序", "拖动服务商排序，或拖入「隐藏区」"],
  statusLine: [
    "选中服务商以选择其时间窗口",
    "左右拖动以调整服务商顺序",
    "点击分隔符或箭头进行样式设置",
  ],
  toast: [
    "点击标签、进度条或重置时间进行样式设置",
    "拖动服务商与行来排序",
    "测试通知以在 OpenCode 中查看效果",
  ],
};
//# sourceMappingURL=studio-layout.js.map
