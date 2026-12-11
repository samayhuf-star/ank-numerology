import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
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
import { isLifetimeTrialPro } from './lifetimeTrial';

// App Store product identifiers (must match App Store Connect + local StoreKit config).
export const ENT_PRO = 'pro';
export const ENT_BUYER = 'report_buyer';
export const OFFERING_NAME_REPORT = 'name_report';

export const PRODUCT_IDS = {
  weekly: 'com.krosz.anknumerology.weekly',
  monthly: 'com.krosz.anknumerology.monthly',
  annual: 'com.krosz.anknumerology.yearly',
  lifetime: 'com.krosz.anknumerology.lifetime',
  nameReport: 'ank_name_report',
} as const;

const PRO_SUB_IDS = [PRODUCT_IDS.weekly, PRODUCT_IDS.monthly, PRODUCT_IDS.annual];
const USER_KEY = 'ank.purchase.userId';

let configured = false;
let connecting: Promise<boolean> | null = null;
let purchaseUserId = '';
let subscriptionGroupId: string | null = null;
let cachedProducts = new Map<string, Product | ProductSubscription>();

const listeners: { remove: () => void }[] = [];

export function initPurchases(appUserId?: string) {
  if (appUserId) purchaseUserId = appUserId;
  if (Platform.OS !== 'ios') return false;
  if (configured) return true;
  void ensureConnection();
  return true;
}

export const purchasesReady = () => configured && Platform.OS === 'ios';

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
    return { previous, ent: ent ?? { pro: false, reportBuyer: false } };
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

export function entitlementsFrom(state: { pro: boolean; reportBuyer: boolean }) {
  return state;
}

async function ensureConnection(): Promise<boolean> {
  if (configured) return true;
  if (Platform.OS !== 'ios') return false;
  if (connecting) return connecting;
  connecting = (async () => {
    try {
      await initConnection();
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

async function handlePurchaseUpdate(purchase: Purchase) {
  try {
    const consumable = purchase.productId === PRODUCT_IDS.nameReport;
    await finishTransaction({ purchase, isConsumable: consumable });
    await logPurchaseSuccess(purchase.productId);
  } catch {
    /* listener must not throw; user can restore / retry */
  }
}

async function readProEntitlement(): Promise<boolean> {
  if (!(await ensureConnection())) return false;
  try {
    const active = await getActiveSubscriptions(PRO_SUB_IDS);
    if (Array.isArray(active) && active.some((s) => s.isActive)) return true;
    const life = await currentEntitlementIOS(PRODUCT_IDS.lifetime);
    return !!life;
  } catch {
    return false;
  }
}

async function readReportBuyer(): Promise<boolean> {
  if (!(await ensureConnection())) return false;
  try {
    const ent = await currentEntitlementIOS(PRODUCT_IDS.nameReport);
    return !!ent;
  } catch {
    return false;
  }
}

export async function hasStoreKitPro(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  return readProEntitlement();
}

export async function refreshEntitlements() {
  if (Platform.OS !== 'ios') return null;
  if (!(await ensureConnection())) return null;
  const [storePro, reportBuyer, trialPro] = await Promise.all([
    readProEntitlement(),
    readReportBuyer(),
    isLifetimeTrialPro(),
  ]);
  return { pro: storePro || trialPro, reportBuyer };
}

export async function restore() {
  if (!(await ensureConnection())) return null;
  try {
    await restorePurchases();
    return await refreshEntitlements();
  } catch {
    return await refreshEntitlements();
  }
}

export type BuyResult = { ok: true } | { ok: false; cancelled: boolean; message?: string };

function productKind(sku: string): 'subs' | 'in-app' {
  return PRO_SUB_IDS.includes(sku as (typeof PRO_SUB_IDS)[number]) ? 'subs' : 'in-app';
}

async function purchaseSku(sku: string, options?: { withTrial?: boolean }): Promise<BuyResult> {
  if (!(await ensureConnection())) {
    return { ok: false, cancelled: false, message: 'Purchases are not set up in this build.' };
  }
  await logPurchaseAttempt(sku);
  try {
    const type = productKind(sku);
    const request: Parameters<typeof requestPurchase>[0] = {
      request: { apple: { sku }, google: { skus: [sku] } },
      type,
    };
    if (options?.withTrial && type === 'subs' && subscriptionGroupId) {
      const eligible = await isEligibleForIntroOfferIOS(subscriptionGroupId);
      if (eligible) await logTrialStart(sku);
    }
    await requestPurchase(request);
    return { ok: true };
  } catch (e: unknown) {
    if (isUserCancelledError(e)) return { ok: false, cancelled: true };
    const message = e instanceof Error ? e.message : 'Purchase failed';
    await logPurchaseFail(sku, message);
    return { ok: false, cancelled: false, message };
  }
}

export async function buyNameReport(_profileId: string, _email: string): Promise<BuyResult> {
  return purchaseSku(PRODUCT_IDS.nameReport);
}

export async function reportPrice(fallback: string): Promise<string> {
  const p = await loadCatalogProduct(PRODUCT_IDS.nameReport, 'in-app');
  return p?.displayPrice ?? fallback;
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
    const items = await loadProducts({ skus: [sku], type });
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
      loadProducts({ skus: PRO_SUB_IDS, type: 'subs' }),
      loadProducts({ skus: [PRODUCT_IDS.lifetime], type: 'in-app' }),
    ]);
    cachedProducts.clear();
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

export async function introTrialEligible(): Promise<boolean> {
  if (!subscriptionGroupId || Platform.OS !== 'ios') return false;
  try {
    return await isEligibleForIntroOfferIOS(subscriptionGroupId);
  } catch {
    return false;
  }
}

export async function buyPlan(plan: ProPlan, options?: { hasTrial?: boolean }): Promise<BuyResult> {
  const withTrial = plan.key === 'annual' && !!options?.hasTrial;
  return purchaseSku(plan.productId, { withTrial });
}

/** @deprecated Native paywall only; kept for type compatibility during migration. */
export async function showProPaywall(): Promise<boolean> {
  const ent = await refreshEntitlements();
  return !!ent?.pro;
}