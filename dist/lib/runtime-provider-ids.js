export function createRuntimeProviderIdResolver(listProviderIds) {
  let pending;
  return () => {
    pending ??= listProviderIds().then((ids) => new Set(ids));
    return pending;
  };
}
//# sourceMappingURL=runtime-provider-ids.js.map
