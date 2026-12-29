/** A scanner or a reader on Windows can briefly prevent opening, replacing or removing a file. */
export declare function retryFileAccess<T>(access: () => Promise<T>): Promise<T>;
/** The lock was taken over or the work's input changed. Nothing committed, so try again. */
export declare class LockLostError extends Error {}
/** The caller timed out waiting for another holder. */
export declare class LockBusyError extends Error {}
/** The directory or lock file could not be created. */
export declare class LockUnavailableError extends Error {}
/** Call right before the write that commits (the atomic rename over the file). */
export type LockFence = () => Promise<void>;
/**
 * Runs `work` while holding the lock file `lock`, making its folder (mode 700) first. `work`
 * calls the fence it gets right before it commits; when the lock was lost, the work runs again
 * under a new lock. `onBusy` reports contention. Aborting the wait or reaching `waitMs`
 * throws LockBusyError, without interrupting work that already started.
 */
export declare function withFileLock<T>(
  lock: string,
  work: (fence: LockFence) => Promise<T>,
  options: {
    waitMs: number;
    busyMessage: string;
    onBusy?: () => void;
    signal?: AbortSignal;
  },
): Promise<T>;
