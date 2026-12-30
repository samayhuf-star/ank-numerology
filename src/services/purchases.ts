import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  ErrorCode,
  currentEntitlementIOS,
  finishTransaction,
  getActiveSubscriptions,
  initConnection,
  isEligibleForIntroOfferIOS,
  purchaseErrorListener,
  purchaseUpdatedListener,
  restorePurchases,
  requestPurchase,
  fetchProducts as loadProducts,
  type Product,
  type ProductSubscription,
  type Purchase,
  isUserCancelledError,
} from 'expo-iap';
import {
  logPurchaseAttempt,
  logPurchaseFail,
  logPurchaseSuccess,
  logTrialStart,
} from './analytics';
import { getLifetimeTrialStatus } from './lifetimeTrial';
import { isPurchased, mergeEntitlements, proAnswer, type Entitlements, type StoreAnswer } from '../logic/entitlements';
import { CATALOG_MS, STORE_CONNECT_MS, STORE_READ_MS, withTimeout } from '../logic/startup';

// App Store product identifiers (must match App Store Connect + local StoreKit config).
export const ENT_PRO = 'pro';
export const ENT_BUYER = 'report_buyer';
export const OFFERING_NAME_REPORT = 'name_report';

export const PRODUCT_IDS = {
  weekly: 'ank_pro_weekly',
  monthly: 'ank_pro_monthly',
  annual: 'ank_pro_yearly',
  lifetime: 'ank_pro_lifetime',
  nameReport: 'ank_name_report',
} as const;

const PRO_SUB_IDS = [PRODUCT_IDS.weekly, PRODUCT_IDS.monthly, PRODUCT_IDS.annual];
const ALL_IDS: string[] = Object.values(PRODUCT_IDS);
const USER_KEY = 'ank.purchase.userId';

let configured = false;
let connecting: Promise<boolean> | null = null;
let purchaseUserId = '';
let subscriptionGroupId: string | null = null;
const cachedProducts = new Map<string, Product | ProductSubscription>();

const listeners: { remove: () => void }[] = [];

export function initPurchases(appUserId?: string) {
  if (appUserId) purchaseUserId = appUserId;
  if (Platform.OS !== 'ios') return false;
  if (configured) return true;
  void ensureConnection();
  return true;
}

/** Waits (with a limit) for the store connection. */
export const purchasesReady = () => ensureConnection();

export const getAppUserId = async () => {
  if (purchaseUserId) return purchaseUserId;
  const stored = await AsyncStorage.getItem(USER_KEY);
  if (stored) {
    purchaseUserId = stored;
    return stored;
  }
  const id = `anon_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  purchaseUserId = id;
  await AsyncStorage.setItem(USER_KEY, id);
  return id;
};

let identityTail: Promise<unknown> = Promise.resolve();

export function connectPurchaseAccount(id: string) {
  const run = identityTail.then(async () => {
    if (!initPurchases()) throw new Error('Purchases are unavailable in this build.');
    const previous = purchaseUserId || (await AsyncStorage.getItem(USER_KEY)) || '';
    purchaseUserId = id;
    await AsyncStorage.setItem(USER_KEY, id);
    const ent = await refreshEntitlements();
    return { previous, ent };
  });
  identityTail = run.catch(() => {});
  return run;
}

export function disconnectPurchaseAccount() {
  const run = identityTail.then(async () => {
    purchaseUserId = '';
    await AsyncStorage.removeItem(USER_KEY);
  });
  identityTail = run.catch(() => {});
  return run;
}

async function ensureConnection(): Promise<boolean> {
  if (configured) return true;
  if (Platform.OS !== 'ios') return false;
  if (connecting) return connecting;
  connecting = (async () => {
    try {
      if (!(await withTimeout(() => initConnection(), STORE_CONNECT_MS, false))) return false;
      if (!listeners.length) {
        listeners.push(
          purchaseUpdatedListener((purchase) => {
            void handlePurchaseUpdate(purchase);
          }),
          purchaseErrorListener(() => {}),
        );
      }
      configured = true;
      return true;
    } catch {
      configured = false;
      return false;
    } finally {
      connecting = null;
    }
  })();
  return connecting;
}

type PurchaseHandler = (productId: string, transactionId: string) => Promise<boolean>;
let onPurchase: PurchaseHandler | null = null;
let early: Purchase[] = [];

/** Called for every payment the store delivers, including ones approved or left unfinished earlier. Return false if it was not saved. */
export function setPurchaseHandler(handler: PurchaseHandler | null) {
  onPurchase = handler;
  if (!handler) return;
  const waiting = early;
  early = [];
  for (const p of waiting) void handlePurchaseUpdate(p);
}

async function handlePurchaseUpdate(purchase: Purchase) {
  if (!isPurchased(purchase, ALL_IDS)) return;
  if (!onPurchase) { early.push(purchase); return; }
  try {
    // Save first, then finish. An unfinished payment is delivered again on the next launch, so it cannot be lost.
    if (!(await onPurchase(purchase.productId, purchase.transactionId || purchase.id))) return;
    await finishTransaction({ purchase, isConsumable: purchase.productId === PRODUCT_IDS.nameReport });
    await logPurchaseSuccess(purchase.productId);
  } catch {
    /* listener must not throw; user can restore / retry */
  }
}

async function readProEntitlement(): Promise<boolean | null> {
  if (!(await ensureConnection())) return null;
  return withTimeout(async () => {
    const active = await getActiveSubscriptions(PRO_SUB_IDS);
    if (active.some((s) => s.isActive)) return true;
    return !!(await currentEntitlementIOS(PRODUCT_IDS.lifetime));
  }, STORE_READ_MS, null);
}

async function readReportBuyer(): Promise<boolean | null> {
  if (!(await ensureConnection())) return null;
  return withTimeout(async () => !!(await currentEntitlementIOS(PRODUCT_IDS.nameReport)), STORE_READ_MS, null);
}

/** Asks the store what is owned. Always answers within a few seconds; `null` fields mean "unknown, keep what is saved". */
export async function refreshEntitlements(): Promise<StoreAnswer> {
  const [store, reportBuyer, trial] = await Promise.all([
    readProEntitlement(),
    readReportBuyer(),
    withTimeout(() => getLifetimeTrialStatus(), STORE_READ_MS, { active: false, expired: false }),
  ]);
  return { pro: proAnswer(store, trial, Platform.OS === 'ios'), reportBuyer };
}

type SetEnt = (p: (cur: { ent: Entitlements }) => { ent: Entitlements }) => Promise<boolean>;
/** Refresh from the store and save the result over whatever the state is by then. */
export async function syncEntitlements(set: SetEnt): Promise<StoreAnswer> {
  const answer = await refreshEntitlements();
  await set((cur) => ({ ent: mergeEntitlements(cur.ent, answer) }));
  return answer;
}

/** Restore from the App Store. `synced` is false when the user cancelled or the store could not be reached. */
export async function restore(): Promise<{ answer: StoreAnswer; synced: boolean }> {
  let synced = false;
  if (await ensureConnection()) {
    try { await restorePurchases(); synced = true; } catch { /* reported through `synced` */ }
  }
  return { answer: await refreshEntitlements(), synced };
}

export type BuyResult = { ok: true; transactionId?: string } | { ok: false; cancelled: boolean; message?: string };

function productKind(sku: string): 'subs' | 'in-app' {
  return PRO_SUB_IDS.includes(sku as (typeof PRO_SUB_IDS)[number]) ? 'subs' : 'in-app';
}

const PENDING = 'Your purchase is waiting for approval. It unlocks here as soon as the App Store confirms it.';

async function purchaseSku(sku: string, options?: { withTrial?: boolean }): Promise<BuyResult> {
  if (!(await ensureConnection())) {
    return { ok: false, cancelled: false, message: 'The App Store is not available right now. You have not been charged. Please try again.' };
  }
  await logPurchaseAttempt(sku);
  try {
    const type = productKind(sku);
    const request: Parameters<typeof requestPurchase>[0] = {
      request: { apple: { sku } },
      type,
    };
    if (options?.withTrial && type === 'subs' && subscriptionGroupId) {
      const eligible = await isEligibleForIntroOfferIOS(subscriptionGroupId);
      if (eligible) await logTrialStart(sku);
    }
    const result = await requestPurchase(request);
    if (isPurchased(result, type === 'subs' ? PRO_SUB_IDS : [sku])) {
      const bought = Array.isArray(result) ? result.find((p) => p.productId === sku) : result;
      return { ok: true, transactionId: bought?.transactionId || bought?.id };
    }
    return { ok: false, cancelled: false, message: PENDING };
  } catch (e: unknown) {
    if (isUserCancelledError(e)) return { ok: false, cancelled: true };
    if ((e as { code?: string })?.code === ErrorCode.DeferredPayment) return { ok: false, cancelled: false, message: PENDING };
    const message = e instanceof Error ? e.message : 'Purchase failed';
    await logPurchaseFail(sku, message);
    return { ok: false, cancelled: false, message };
  }
}

export async function buyNameReport(_profileId: string, _email: string): Promise<BuyResult> {
  return purchaseSku(PRODUCT_IDS.nameReport);
}

/** The store's own price, or null while it is not known. Never a price written in the app. */
export async function reportPrice(): Promise<string | null> {
  const p = await loadCatalogProduct(PRODUCT_IDS.nameReport, 'in-app');
  return p?.displayPrice ?? null;
}

export type ProPlan = {
  key: 'weekly' | 'monthly' | 'annual' | 'lifetime';
  label: string;
  productId: string;
  product: Product | ProductSubscription;
};

const PLAN_ORDER: [ProPlan['key'], string][] = [
  ['weekly', 'Weekly'],
  ['monthly', 'Monthly'],
  ['annual', 'Yearly'],
  ['lifetime', 'Lifetime'],
];

async function loadCatalogProduct(sku: string, type: 'subs' | 'in-app') {
  if (!(await ensureConnection())) return null;
  const cached = cachedProducts.get(sku);
  if (cached) return cached;
  try {
    const items = await withTimeout(() => loadProducts({ skus: [sku], type }), CATALOG_MS, null);
    const item = items?.[0];
    if (item) cachedProducts.set(sku, item);
    return item ?? null;
  } catch {
    return null;
  }
}

/** Pro plans from StoreKit. Returns only products Apple returned (never invented). */
export async function proPlans(): Promise<ProPlan[]> {
  if (!(await ensureConnection())) return [];
  try {
    const [subs, inApps] = await Promise.all([
      withTimeout(() => loadProducts({ skus: PRO_SUB_IDS, type: 'subs' }), CATALOG_MS, null),
      withTimeout(() => loadProducts({ skus: [PRODUCT_IDS.lifetime], type: 'in-app' }), CATALOG_MS, null),
    ]);
    for (const item of [...(subs ?? []), ...(inApps ?? [])]) {
      cachedProducts.set(item.id, item);
      if (item.platform === 'ios' && item.type === 'subs' && 'subscriptionGroupIdIOS' in item) {
        const group = item.subscriptionGroupIdIOS;
        if (group && !subscriptionGroupId) subscriptionGroupId = group;
      }
    }
    const idByKey: Record<ProPlan['key'], string> = {
      weekly: PRODUCT_IDS.weekly,
      monthly: PRODUCT_IDS.monthly,
      annual: PRODUCT_IDS.annual,
      lifetime: PRODUCT_IDS.lifetime,
    };
    return PLAN_ORDER.flatMap(([key, label]) => {
      const productId = idByKey[key];
      const product = cachedProducts.get(productId);
      return product ? [{ key, label, productId, product }] : [];
    });
  } catch {
    return [];
  }
}

/** Whether the App Store will really give this Apple ID the free trial. Unknown counts as no. */
export async function introTrialEligible(): Promise<boolean> {
  const group = subscriptionGroupId;
  if (!group || Platform.OS !== 'ios') return false;
  return withTimeout(() => isEligibleForIntroOfferIOS(group), STORE_READ_MS, false);
}

export async function buyPlan(plan: ProPlan, options?: { hasTrial?: boolean }): Promise<BuyResult> {
  const withTrial = plan.key === 'annual' && !!options?.hasTrial;
  return purchaseSku(plan.productId, { withTrial });
}
