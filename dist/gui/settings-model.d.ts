/**
 * The Settings page apart from how it is drawn: which settings each section lists (the UI map),
 * the control each setting gets from its rule in the server's schema (`settingsSchema` over the
 * quota RPC), the presets, and the settings a section's Reset puts back. The rules decide every
 * key, kind, range and default; this map only groups and labels them. Pure.
 */
import type { QuotaRpcSettingsOutput } from "../rpc.js";
import type { SettingRule, SurfaceSettings } from "../settings/display.js";
import { type SearchableSetting } from "../settings/search.js";
import { type PresetName } from "../view/presets.js";
export type SectionId =
  | "places"
  | "sidebar"
  | "collapsed"
  | "statusLine"
  | "toast"
  | "colors"
  | "layout"
  | "words"
  | "providers"
  | "checking"
  | "plugin"
  | "file"
  | "opencode";
export type Section = {
  id: SectionId;
  /** The settings it lists as rows, top to bottom. */
  keys: readonly string[];
  /** The preset on top of the section. */
  preset?: PresetName;
  /** The surface whose tree settings a section's Reset also puts back. */
  editor?: SurfaceEditor;
  /** Its switches save at once, apart from the draft. */
  instant?: true;
};
/** The surfaces a section's Reset can also cover, without listing a tree editor. */
type SurfaceEditor = "sidebar" | "collapsed" | "statusLine" | "toast";
/** The provider settings the Providers section nests under each provider's switch. */
export declare const PROVIDER_KEYS: Readonly<Record<string, readonly string[]>>;
/** Every section, in page order. */
export declare const SECTIONS: readonly Section[];
/** The settings this fork's desktop window no longer reads (TUI and status strip are gone). */
export declare const HIDDEN_KEYS: ReadonlySet<string>;
/** A choice's words: an i18n key, with its values. */
export type Words = {
  key: string;
  params?: Record<string, string | number>;
};
export type Option = {
  value: unknown;
  words: Words;
};
export type Control =
  | {
      kind: "switch";
    }
  | {
      kind: "select";
      options: Option[];
    }
  /** A typed number within the rule's bounds; `word` ("fill") is taken instead of one. */
  | {
      kind: "number";
      integer: boolean;
      min?: number;
      above?: number;
      max?: number;
      nullable: boolean;
      word?: string;
    }
  /** A theme color, the theme's own (undefined), or a typed "#rrggbb". */
  | {
      kind: "color";
      options: Option[];
    }
  | {
      kind: "text";
      maxLength: number;
    }
  /** Shown by the section itself (the providers' switches) or only in the file. */
  | {
      kind: "none";
    };
/** The control `key` gets from its rule, with `current` among a suggested list's choices. */
export declare function controlFor(key: string, rule: SettingRule, current?: unknown): Control;
/** The value a typed number stands for: null for nothing typed when allowed, else undefined. */
export declare function typedNumber(
  control: Extract<
    Control,
    {
      kind: "number";
    }
  >,
  text: string,
): number | null | undefined;
/** A number control's range in words, from the rule: "1–120", "above 0", "at least 1". */
export declare function rangeWords(
  control: Extract<
    Control,
    {
      kind: "number";
    }
  >,
): Words | undefined;
export type SectionRow = {
  key: string;
  rule: SettingRule;
};
/**
 * A section's rows: its keys the rules have, so a key an older server lacks is left out. The
 * Providers section lists only its nested provider settings here.
 */
export declare function sectionRows(
  section: Section,
  rules: Readonly<Record<string, SettingRule>>,
): SectionRow[];
/** The settings each surface's tree holds, from the rules: hidden, order, names, window. */
export declare function editorKeys(
  surface: SurfaceEditor,
  rules: Readonly<Record<string, SettingRule>>,
): string[];
/**
 * The settings a section's Reset puts back to their defaults: its rows, and its tree's settings
 * but the row names.
 */
export declare function resetKeys(
  section: Section,
  rules: Readonly<Record<string, SettingRule>>,
): string[];
/** The settings only settings.jsonc sets, from the rules: the file-only ones and `version`. */
export declare function fileOnlyKeys(rules: Readonly<Record<string, SettingRule>>): string[];
export declare function presetNames(name: PresetName): string[];
/**
 * The surface settings `after` changes from `before`, among `keys`, as [key, new value]: what a
 * tree edit (show or hide, order, name, window) sets in the draft.
 */
export declare function changedSettings(
  before: SurfaceSettings,
  after: SurfaceSettings,
  keys: readonly string[],
): Array<[string, unknown]>;
type DesktopSetting = SearchableSetting & {
  group: Section;
  parent?: string;
};
type Translate = (key: string, params?: Record<string, string | number>) => string;
/** Search the same translated words and rule choices the page displays. IDs follow data-action. */
export declare function desktopSettingsIndex(
  rules: Readonly<Record<string, SettingRule>>,
  saved: Pick<QuotaRpcSettingsOutput, "providers" | "custom">,
  t: Translate,
): DesktopSetting[];
/** Group by the first (highest ranked) hit. Parent switches give context without inflating the count. */
export declare function desktopMatches(
  index: DesktopSetting[],
  query: string,
): {
  sections: Section[];
  ids: Set<string>;
  count: number;
};
export {};
