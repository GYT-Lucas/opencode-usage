/**
 * Shared request bounds.
 *
 * The RPC schemas, the clients and the service use the same numbers: a client
 * must clamp before it calls the RPC, because schema validation runs before the
 * service can clamp. These constants keep the three layers from drifting.
 */
/** Widest panel the server formats. */
export declare const MAX_PANEL_WIDTH = 200;
/** Widest turn history the server formats. */
export declare const MAX_HISTORY_WIDTH = 120;
/** Most turns the server returns for a history request. */
export declare const MAX_TURNS = 50;
/** A finite width within the panel bounds. */
export declare function clampPanelWidth(value: number): number;
/**
 * How many monospace cells fit in a panel width. The GUI passes the pane width
 * from `PanelProps.width` and an estimated monospace advance (0.6em); a zero or
 * non-finite width keeps the caller's previous columns instead of requesting a
 * minimum-width panel.
 */
export declare function panelColumns(available: number, charWidth: number): number;
/** A finite turn limit within the history bounds. */
export declare function clampTurnsLimit(value: number): number;
