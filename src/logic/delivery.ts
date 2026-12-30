import type { Order } from '../store';

/** Merge only the attempted orders; a background retry must not erase a newer checkout. */
export function mergePending(current: Order[], attempted: Order[], remaining: Order[]): Order[] {
  const originals = new Map(attempted.map(o => [o.id, o]));
  const left = new Map(remaining.map(o => [o.id, o]));
  return current.flatMap(o => originals.get(o.id) !== o ? [o] : left.has(o.id) ? [left.get(o.id)!] : []);
}

type Paid = { pendingOrders: Order[]; paidProfiles: string[]; paidTransactions?: string[]; ent: { pro: boolean; reportBuyer: boolean } };
/** The store delivered a Name Report payment: confirm the order that was waiting for it. Safe to run twice. */
export const addTransaction = (used: string[] | undefined, id?: string): string[] => id ? [...new Set([...(used ?? []), id])].slice(-50) : used ?? [];

export function confirmPaidOrder(cur: Paid, transactionId: string): Paid {
  if (cur.paidTransactions?.includes(transactionId)) return cur; // one payment unlocks one order
  const paidTransactions = addTransaction(cur.paidTransactions, transactionId);
  const ent = { ...cur.ent, reportBuyer: true };
  const waiting = cur.pendingOrders.filter(o => o.purchaseState === 'awaiting_purchase').sort((a, b) => b.createdAt - a.createdAt)[0];
  if (!waiting) return { pendingOrders: cur.pendingOrders, paidProfiles: cur.paidProfiles, paidTransactions, ent };
  return {
    pendingOrders: cur.pendingOrders.map(o => o.id === waiting.id ? { ...o, purchaseState: 'confirmed', deliveryState: 'queued' } : o),
    paidProfiles: [...new Set([...cur.paidProfiles, waiting.profile.id])], paidTransactions, ent,
  };
}
