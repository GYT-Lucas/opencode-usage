/**
 * The parts of the settings schema a client bundles: plain values with no imports, so a client
 * that takes them takes in no provider definition, price list or Node module. `schema.ts`
 * re-exports each of them.
 */
/** External sources use the same slug for a filename stem and an account id. */
export declare const EXTERNAL_SLUG: RegExp;
export declare function isExternalProviderId(id: string): boolean;
/** The names a color setting takes besides "#rrggbb": theme colors, and the row's bar color. */
export declare const THEME_COLOR_NAMES: readonly [
  "text",
  "muted",
  "accent",
  "green",
  "yellow",
  "red",
  "blue",
  "bar",
];
/** The setting kinds that hold an object by id, which a patch merges entry by entry. */
export declare const RECORD_KINDS: readonly string[];
/**
 * Settings where no value is not the same as the default value: unset, the providers with their
 * own request timeout use it; set, every provider uses that one.
 */
export declare const UNSET_IS_NOT_DEFAULT: ReadonlySet<string>;
/** Why a custom provider is not switched on: its definition is not the one the user saw. */
export declare const CHANGED_SINCE_REVIEW =
  "\u4E0E\u4F60\u786E\u8BA4\u8FC7\u7684\u5B9A\u4E49\u4E0D\u4E00\u81F4\uFF0C\u8BF7\u91CD\u65B0\u68C0\u67E5";
/** Sets a dotted key in a nested object, making the groups on the way. */
export declare function setPath(target: object, key: string, value: unknown): void;
