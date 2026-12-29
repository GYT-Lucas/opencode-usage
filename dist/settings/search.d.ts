/** A setting's visible words and alternate names. The caller keeps its own navigation data. */
export type SearchableSetting = {
  id: string;
  title: string;
  description?: string;
  section?: string;
  keywords?: readonly string[];
  key?: string;
};
/** Index the Plugin rows by their visible labels, including both TUI menu choices. */
export declare function pluginSearchItem(line: {
  id: string;
  title: string;
  value: () => string;
  note?: () => string;
}): {
  tab: "system";
  section: string;
  title: string;
  description: string | undefined;
  key: string;
  id: string;
  value: string;
  keywords: string[];
};
export declare function fuzzyScore(query: string, candidate: string): number | null;
/** Each token may match a different field. Count its best hit once, even with repeated aliases. */
export declare function searchSettings<T extends SearchableSetting>(
  items: readonly T[],
  query: string,
): T[];
