/**
 * Text hygiene for everything that reaches a terminal.
 *
 * Some of what the plugin displays is not written by the user: a model writes
 * a session title, an NDJSON export can come from anywhere. A control
 * character in any of those is interpreted by the terminal that renders it
 * (title changes, cursor moves, colours), so every such string is stripped of
 * control characters before it is stored or drawn.
 *
 * The rule is deliberately blunt: drop C0 controls, DEL and the C1 block, keep
 * everything else (the text is otherwise arbitrary Unicode), and cap the
 * length so a hostile value cannot bloat the database or the frame. Layout is
 * never touched: whitespace is preserved, because callers build indentation
 * into the strings they truncate.
 */
/** Longest value kept by default: a title, an id or a path, not a document. */
export declare const TEXT_LIMIT = 512;
/** Longest title or path kept: a label on a line, not a document. */
export declare const LABEL_LIMIT: number;
/**
 * Strip control characters and cap the length. Newlines and tabs go too: a
 * line is one line, and the renderers lay out their own spacing.
 */
export declare function sanitizeText(value: string, limit?: number): string;
/** `sanitizeText` without the layout, for a stored label: trimmed as well. */
export declare function sanitizeLabel(value: string, limit?: number): string;
export declare function isToken(value: string, limit?: number): boolean;
/** Human-readable size used by the plugin Debug surfaces. */
export declare function formatBytes(bytes: number): string;
/** Human-readable message for an unknown thrown value. */
export declare function errorMessage(cause: unknown): string;
