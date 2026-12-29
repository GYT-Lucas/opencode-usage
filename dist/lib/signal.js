export function createHostSignalFactory(onChange) {
  return (value) => [
    () => value,
    (next) => {
      const updated = typeof next === "function" ? next(value) : next;
      if (updated === value) return;
      value = updated;
      onChange();
    },
  ];
}
//# sourceMappingURL=signal.js.map
