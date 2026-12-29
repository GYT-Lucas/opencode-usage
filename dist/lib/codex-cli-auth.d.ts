export type CodexCliAuth = {
  /** A fixed display label. The actual directory can contain private information. */
  location: "$CODEX_HOME/auth.json" | "~/.codex/auth.json";
} & (
  | {
      state: "missing";
    }
  | {
      state: "unavailable";
      detail: string;
    }
  | {
      state: "configured";
      sourceKey: "codex";
      accessToken: string;
      accountId?: string;
      expiresAt?: number;
    }
);
export declare function codexCliAuthPath(env: NodeJS.ProcessEnv): string;
export declare function readCodexCliAuth(env?: NodeJS.ProcessEnv): Promise<CodexCliAuth>;
