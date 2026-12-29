/** Widths inside the window. The host gutters, window border, padding and scrollbar reserve ten cells. */
export declare function studioColumns(
  width: number,
  content: number,
): {
  split: boolean;
  gap: number;
  left: number;
  right: number;
  canvas: number;
};
export declare const FIELD_NAMES: Record<string, string>;
export declare const GUIDES: {
  sidebar: string[];
  collapsed: string[];
  statusLine: string[];
  toast: string[];
};
