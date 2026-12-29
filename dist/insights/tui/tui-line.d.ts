/** @jsxImportSource @opentui/solid */
import type { ResolvedTheme } from "@opencode/theme/tui";
import { type ColorInput } from "@opentui/core";
import type { PanelLine } from "../shared/lib/panel-data.js";
/**
 * One panel or sidebar line. A line with `parts` is rendered as coloured runs;
 * a plain line stays one run in its own tone. The content is replaced through
 * the renderable property because this OpenTUI build appends StyledText
 * children on every update instead of replacing them.
 */
export declare function TuiPanelLine(props: {
  readonly line: PanelLine;
  readonly theme: ResolvedTheme;
  readonly id?: string | undefined;
  readonly bg?: ColorInput | undefined;
  readonly attributes?: number | undefined;
}): any;
