/** The value signals shared clients need. Hosts decide how a write triggers rendering. */
export type SignalFactory = <T>(initial: T) => [() => T, (next: T | ((current: T) => T)) => void];
export declare function createHostSignalFactory(onChange: () => void): SignalFactory;
