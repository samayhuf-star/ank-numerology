import type { Order } from '../store';

/** Merge only the attempted orders; a background retry must not erase a newer checkout. */
export function mergePending(current: Order[], attempted: Order[], remaining: Order[]): Order[] {
  const originals = new Map(attempted.map(o => [o.id, o]));
  const left = new Map(remaining.map(o => [o.id, o]));
  return current.flatMap(o => originals.get(o.id) !== o ? [o] : left.has(o.id) ? [left.get(o.id)!] : []);
}

type Paid = { pendingOrders: Order[]; paidProfiles: string[]; ent: { pro: boolean; reportBuyer: boolean } };
/** The store delivered a Name Report payment: confirm the order that was waiting for it. Safe to run twice. */
export function confirmPaidOrder(cur: Paid): Paid {
  const ent = { ...cur.ent, reportBuyer: true };
  const waiting = cur.pendingOrders.filter(o => o.purchaseState === 'awaiting_purchase').sort((a, b) => b.createdAt - a.createdAt)[0];
  if (!waiting) return { pendingOrders: cur.pendingOrders, paidProfiles: cur.paidProfiles, ent };
  return {
    pendingOrders: cur.pendingOrders.map(o => o.id === waiting.id ? { ...o, purchaseState: 'confirmed', deliveryState: 'queued' } : o),
    paidProfiles: [...new Set([...cur.paidProfiles, waiting.profile.id])], ent,
  };
}
