type Target = "directory" | "temporary" | "file";
/** Verify the directory in the same process that creates or reads the key. */
export declare function checkWindowsIdentityAcl(
  path: string,
  kind: Target,
): Promise<string | undefined>;
export {};
