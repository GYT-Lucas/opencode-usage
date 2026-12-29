import type { ProviderSnapshot, QuotaRow, SessionModel } from "../core/types.js";
export declare function externalProviderId(name: string): Promise<string | undefined>;
type ExternalRow = QuotaRow & {
  observedAtMs: number;
  expiresAtMs: number;
};
export type ExternalProvider = Omit<ProviderSnapshot, "rows"> & {
  rows: ExternalRow[];
};
export type ExternalRead = {
  sequence: number;
  providers: ExternalProvider[];
};
/** Checks can span a deadline. Count newly expired rows alongside those dropped on read. */
export declare function externalProviderAt(
  provider: ExternalProvider,
  nowMs: number,
): ExternalProvider;
export declare function readExternalSources(
  off: readonly string[],
  only?: string,
): Promise<ExternalRead>;
export declare function externalPrefixes(
  providers: readonly ExternalProvider[],
  model: SessionModel,
): Record<string, string[]>;
/** Watch directories, not file inodes: publishers commonly replace files by rename. */
export declare function watchExternalSources(
  off: () => readonly string[],
  update: (read: ExternalRead) => void,
): () => void;
export {};
