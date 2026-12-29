import type { DebugDetail } from "../core/types.js";
import { type ApiKeySpec, type VendorKeys } from "../lib/api-key-resolver.js";
export declare function statusDetailsFromRecord(
  values: Readonly<Record<string, string | undefined>>,
): DebugDetail[];
export declare function configStatusDetails(diagnostics: {
  state: string;
  source: string | null;
  checkedPaths: readonly string[];
}): DebugDetail[];
export declare function simpleApiKeyStatusDetails(diagnostics: {
  configured: boolean;
  source: string | null;
  checkedPaths: readonly string[];
  credentialDatabasePaths: readonly string[];
}): DebugDetail[];
type KeyState =
  | {
      state: "none";
      source: null;
    }
  | {
      state: "configured";
      source: string;
    }
  | {
      state: "invalid";
      source: "opencode.db";
      error: string;
    };
/** The key the vendor uses first: a stored login when there is one, else the env or config key. */
export declare function vendorKeyState(keys: VendorKeys): KeyState;
/** Where a vendor's API key was looked for, what its first key holds, and any stranded login. */
export declare function vendorKeyDetails(
  spec: ApiKeySpec,
  keys: VendorKeys,
  directory: string,
): DebugDetail[];
export declare function apiKeyStatusDetails(diagnostics: {
  state: string;
  source: string | null;
  checkedPaths: readonly string[];
  credentialDatabasePaths: readonly string[];
  error?: string;
}): DebugDetail[];
export {};
