import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fakes } from './nativeFakes.ts';
import { withTimeout } from '../src/logic/startup.ts';
import { decodeState, freshState } from '../src/logic/savedState.ts';
import { mergeEntitlements, proAnswer, isPurchased, type Entitlements } from '../src/logic/entitlements.ts';
import { addTransaction, confirmPaidOrder } from '../src/logic/delivery.ts';
import { applyRestored } from '../src/logic/restore.ts';

const never = () => new Promise<never>(() => {});
const iap = fakes['expo-iap'];
let deliver: (p: unknown) => void = () => {};
Object.assign(iap, {
  initConnection: async () => true, purchaseErrorListener: () => ({ remove() {} }),
  purchaseUpdatedListener: (fn: typeof deliver) => { deliver = fn; return { remove() {} }; },
  getActiveSubscriptions: async () => [], currentEntitlementIOS: async () => null, isUserCancelledError: () => false,
  fetchProducts: async () => [], isEligibleForIntroOfferIOS: async () => false, finishTransaction: async () => {}, restorePurchases: async () => {}, requestPurchase: async () => null,
});
const paid: { ent: Entitlements } = { ent: { pro: true, reportBuyer: true } };
function holder(start: { ent: Entitlements }) {
  const h = { cur: start, set: async (p: (c: { ent: Entitlements }) => { ent: Entitlements }) => { h.cur = { ...h.cur, ...p(h.cur) }; return true; } };
  return h;
}

test('a wait ends on time, and errors count as no answer', async () => {
  assert.equal(await withTimeout(never, 10, 'late'), 'late');
  assert.equal(await withTimeout(async () => { throw new Error('x'); }, 1000, 'failed'), 'failed');
  assert.equal(await withTimeout(() => { throw new Error('x'); }, 1000, 'threw'), 'threw');
  assert.equal(await withTimeout(async () => 5, 1000, 0), 5);
});

test('state saved by live version 1.0.2 loads with nothing lost', () => {
  const old = {
    onboarded: true, language: 'hi', focus: ['career'], profiles: [{ id: 'p1', name: 'Asha Rao', day: 3, month: 4, year: 1990 }, { id: 'p2', name: 'Ravi', day: 1, month: 2, year: 1985 }],
    activeId: 'p2', usage: { freeUsed: 1, day: 20780, today: 0 }, ent: { reportBuyer: true, pro: true }, paidProfiles: ['p1'], unusedReports: 1,
    notif: { daily: true, tips: 'yes', time: '07:30' }, startDay: 20700, lastOpenDay: 20780, email: 'a@example.com', accountId: 'acc',
    pendingOrders: [{ id: 'o1', appUserId: 'rc', email: 'a@example.com', language: 'en', profile: { id: 'p1', name: 'Asha Rao', day: 3, month: 4, year: 1990 }, tips: false, createdAt: 1, purchaseState: 'confirmed', deliveryState: 'queued' }],
  };
  const s = decodeState(JSON.stringify(old));
  for (const k of ['onboarded', 'language', 'profiles', 'activeId', 'usage', 'ent', 'paidProfiles', 'unusedReports', 'startDay', 'email', 'accountId', 'pendingOrders'] as const) assert.deepEqual(s[k], old[k], k);
  assert.equal(s.notif.time, '07:30'); assert.equal(s.notif.daily, true); assert.equal(s.notif.tips, 'yes');
  assert.equal(s.loaded, true);
  assert.throws(() => decodeState('{"profiles":"broken"}')); // shown as "protected", never replaced
  assert.equal(decodeState(null).onboarded, false);
});

test('Pro is dropped only on a definite no from the store', () => {
  assert.deepEqual(mergeEntitlements(paid.ent, { pro: null, reportBuyer: null }), paid.ent);
  assert.deepEqual(mergeEntitlements(paid.ent, null), paid.ent);
  assert.deepEqual(mergeEntitlements(paid.ent, { pro: false, reportBuyer: false }), { pro: false, reportBuyer: true });
  const none = { active: false, expired: false };
  assert.equal(proAnswer(null, none, true), null);
  assert.equal(proAnswer(false, { active: true, expired: false }, true), true); // trial already running is honoured
  assert.equal(proAnswer(false, { active: false, expired: true }, true), false);
  assert.equal(proAnswer(null, none, false), null);
  assert.equal(proAnswer(null, { active: false, expired: true }, false), false);
  assert.equal(freshState(true).ent.pro, true);
  assert.equal(freshState().profiles.length, 0);
});

test('the real purchase service survives a store that hangs, fails, then works', async (t) => {
  const P = await import('../src/services/purchases.ts');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const settle = async <T,>(p: Promise<T>) => {
    let out: { v: T } | undefined; void p.then((v) => { out = { v }; });
    for (let i = 0; i < 40 && !out; i++) { for (let j = 0; j < 20; j++) await Promise.resolve(); await new Promise((r) => setImmediate(r)); if (!out) t.mock.timers.tick(1000); }
    assert.ok(out, 'the store must never be waited for without a limit'); return out.v;
  };
  const h = holder(paid);
  iap.initConnection = never;
  assert.deepEqual(await settle(P.syncEntitlements(h.set)), { pro: null, reportBuyer: null });
  assert.deepEqual(h.cur, paid, 'a hung store must not remove Pro');
  assert.deepEqual(await settle(P.proPlans()), []);
  assert.equal(await settle(P.reportPrice()), null);

  iap.initConnection = async () => true; // connection retries after a hang
  iap.getActiveSubscriptions = never;
  assert.equal((await settle(P.refreshEntitlements())).pro, null);
  iap.getActiveSubscriptions = async () => { throw new Error('offline'); };
  await settle(P.syncEntitlements(h.set));
  assert.equal(h.cur.ent.pro, true, 'a store error must not remove Pro');
  iap.getActiveSubscriptions = async () => [];
  await settle(P.syncEntitlements(h.set));
  assert.equal(h.cur.ent.pro, false, 'a definite no does');
  iap.currentEntitlementIOS = async (id: unknown) => id === 'ank_pro_lifetime' ? {} : null;
  await settle(P.syncEntitlements(h.set));
  assert.equal(h.cur.ent.pro, true);
  iap.restorePurchases = async () => { throw new Error('cancelled'); };
  const r = await settle(P.restore());
  assert.equal(r.synced, false); assert.equal(r.answer.pro, true);
});

test('only a finished purchase unlocks; empty and pending results do not', async () => {
  assert.equal(isPurchased(null, ['a']), false);
  assert.equal(isPurchased([], ['a']), false);
  assert.equal(isPurchased({ productId: 'a', purchaseState: 'pending' }, ['a']), false);
  assert.equal(isPurchased({ productId: 'b', purchaseState: 'purchased' }, ['a']), false);
  assert.equal(isPurchased([{ productId: 'a', purchaseState: 'purchased' }], ['a']), true);
  const P = await import('../src/services/purchases.ts');
  iap.requestPurchase = async () => null;
  assert.equal((await P.buyNameReport('p', 'e')).ok, false);
  iap.requestPurchase = async () => { throw Object.assign(new Error('x'), { code: 'deferred-payment' }); };
  const waiting = await P.buyNameReport('p', 'e');
  assert.ok(!waiting.ok && /waiting for approval/.test(waiting.message ?? ''));
  iap.requestPurchase = async () => ({ productId: 'ank_name_report', purchaseState: 'purchased', transactionId: 't9' });
  assert.deepEqual(await P.buyNameReport('p', 'e'), { ok: true, transactionId: 't9' });
});

test('a payment is saved before it is finished, and one that arrives early is kept', async () => {
  const P = await import('../src/services/purchases.ts');
  const log: string[] = [];
  iap.finishTransaction = async () => { log.push('finish'); };
  const tick = () => new Promise((r) => setTimeout(r, 5));
  deliver({ productId: 'ank_name_report', purchaseState: 'purchased' });
  await tick(); assert.equal(log.length, 0);
  P.setPurchaseHandler(async (id: string) => { log.push(`save ${id}`); return true; });
  await tick(); assert.deepEqual(log, ['save ank_name_report', 'finish']);
  log.length = 0; P.setPurchaseHandler(async () => false); // could not be saved
  deliver({ productId: 'ank_name_report', purchaseState: 'purchased' });
  await tick(); assert.equal(log.length, 0, 'an unsaved payment stays unfinished so the store sends it again');
});

test('a payment that lands after a crash confirms its order once', () => {
  const profile = { id: 'p1', name: 'A', day: 1, month: 1, year: 2000 };
  const order = { id: 'o', appUserId: 'u', email: 'a@b.co', language: 'en', profile, tips: false, createdAt: 5, purchaseState: 'awaiting_purchase' as const };
  const start = { pendingOrders: [order], paidProfiles: [], ent: { pro: false, reportBuyer: false } };
  const once = confirmPaidOrder(start, 't1');
  assert.equal(once.pendingOrders[0].purchaseState, 'confirmed');
  assert.deepEqual(once.paidProfiles, ['p1']); assert.equal(once.ent.reportBuyer, true);
  assert.deepEqual(confirmPaidOrder(once, 't1'), once);
});

test('a repeated store message never unlocks a second, unpaid order', () => {
  const mk = (id: string, createdAt: number, purchaseState: 'awaiting_purchase' | 'confirmed') => ({ id, appUserId: 'u', email: 'a@b.co', language: 'en', profile: { id: `p-${id}`, name: 'A', day: 1, month: 1, year: 2000 }, tips: false, createdAt, purchaseState });
  // "old" failed and was never paid. "new" was paid, and the screen has already recorded payment t2.
  const cur = { pendingOrders: [mk('old', 1, 'awaiting_purchase'), mk('new', 2, 'confirmed')], paidProfiles: ['p-new'], paidTransactions: addTransaction([], 't2'), ent: { pro: false, reportBuyer: true } };
  assert.deepEqual(confirmPaidOrder(cur, 't2'), cur);
  assert.deepEqual(confirmPaidOrder(cur, 't3').paidProfiles, ['p-new', 'p-old']); // a different payment does count
});

test('restoring reports keeps profiles and Pro that changed while the server answered', () => {
  const now = { profiles: [{ id: 'new', name: 'New Person', day: 1, month: 1, year: 2001 }], paidProfiles: [], ent: { pro: true, reportBuyer: false } };
  const r = applyRestored(now, { profiles: [{ fp: 'f', name: 'Old', day: 2, month: 2, year: 1990 }], unused: 0 });
  assert.deepEqual(r.profiles.map((p) => p.name), ['New Person', 'Old']);
  assert.deepEqual(r.ent, { pro: true, reportBuyer: true });
});

test('the first screen does not wait for the store or for fonts', () => {
  const read = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
  assert.doesNotMatch(read('store/index.tsx'), /services\/(purchases|lifetimeTrial)/);
  assert.match(read('app/_layout.tsx'), /const ready = s\.loaded && \(fontsLoaded \|\| !!fontError \|\| fontWaitOver\)/);
  for (const f of ['services/push.ts', 'ads/remoteConfig.ts']) assert.doesNotMatch(read(f), /^import (?!type).*'react-native-(onesignal|google-mobile-ads)'/m);
});
