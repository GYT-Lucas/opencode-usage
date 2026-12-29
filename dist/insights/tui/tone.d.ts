import type { ResolvedTheme } from "@opencode/theme/tui";
import type { RGBA } from "@opentui/core";
import type { PanelTone } from "../shared/lib/panel-data.js";
/**
 * The theme colour a panel line tone paints with. The panel and the sidebar
 * share it so a new tone cannot drift between the two.
 */
export declare function panelToneColor(theme: ResolvedTheme, tone: PanelTone | undefined): RGBA;
