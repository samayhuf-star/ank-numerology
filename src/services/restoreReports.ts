import { fetchRestorable, type Restorable } from './reportApi';
import { getAppUserId } from './purchases';

/** Paid reports from the server ledger, or null when it cannot be reached so the caller can say so. Apply with `applyRestored`. */
export async function restoreReports(): Promise<Restorable | null> {
  const id = await getAppUserId();
  return id ? fetchRestorable(id) : null;
}
