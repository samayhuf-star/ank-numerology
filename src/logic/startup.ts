/** Longest wait for one App Store read. The app never waits for the store before showing the first screen. */
export const STORE_CONNECT_MS = 8_000;
export const STORE_READ_MS = 5_000;
export const CATALOG_MS = 15_000;
/** Longest wait for saved data before offering "Try again". Never replaced with empty data. */
export const SAVED_DATA_MS = 10_000;
/** Bundled fonts normally load at once. After this the app opens with the system font. */
export const FONT_WAIT_MS = 4_000;

/** Resolves to `fallback` when the work fails, throws, or does not answer in time. Never rejects. */
export function withTimeout<T, F>(work: () => Promise<T>, ms: number, fallback: F): Promise<T | F> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    const done = (value: T | F) => { clearTimeout(timer); resolve(value); };
    Promise.resolve().then(work).then(done, () => done(fallback));
  });
}
