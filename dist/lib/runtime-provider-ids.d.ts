export type RuntimeProviderIdResolver = () => Promise<ReadonlySet<string>>;
export declare function createRuntimeProviderIdResolver(
  listProviderIds: () => Promise<string[]>,
): RuntimeProviderIdResolver;
