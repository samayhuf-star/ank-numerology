// Lets node tests run the real service files. Native modules are replaced by fakes held on globalThis.__fakes.
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

type Fakes = Record<string, Record<string, unknown>>;
export const fakes: Fakes = {
  'react-native': { Platform: { OS: 'ios' }, AppState: { addEventListener: () => ({ remove() {} }) } },
  '@react-native-async-storage/async-storage': { default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } },
  'expo-constants': { default: { expoConfig: { extra: {} } } },
  'expo-secure-store': { getItemAsync: async () => null, setItemAsync: async () => {}, deleteItemAsync: async () => {} },
  'expo-tracking-transparency': { requestTrackingPermissionsAsync: async () => ({ status: 'denied' }) },
  'react-native-google-mobile-ads': {},
  'expo-iap': {},
};
(globalThis as { __fakes?: Fakes }).__fakes = fakes;

// Each name reads the fake at call time, so a test can swap behaviour between steps.
const NAMES: Record<string, string[]> = {
  'react-native': ['Platform', 'AppState'],
  'expo-secure-store': ['getItemAsync', 'setItemAsync', 'deleteItemAsync'],
  'expo-tracking-transparency': ['requestTrackingPermissionsAsync'],
  'react-native-google-mobile-ads': ['AdsConsent'],
  'expo-iap': ['currentEntitlementIOS', 'finishTransaction', 'getActiveSubscriptions', 'initConnection', 'isEligibleForIntroOfferIOS', 'purchaseErrorListener', 'purchaseUpdatedListener', 'restorePurchases', 'requestPurchase', 'fetchProducts', 'isUserCancelledError'],
};
const VALUES = new Set(['Platform', 'AppState', 'AdsConsent']);
function source(id: string): string {
  const f = `globalThis.__fakes[${JSON.stringify(id)}]`;
  const named = (NAMES[id] ?? []).map((n) => VALUES.has(n) ? `export const ${n} = ${f}.${n};` : `export const ${n} = (...a) => ${f}.${n}(...a);`);
  if (id === 'expo-iap') named.push("export const ErrorCode = { DeferredPayment: 'deferred-payment' };");
  return `${named.join('\n')}\nexport default ${f}.default;`;
}

registerHooks({
  resolve(specifier, context, next) {
    if (specifier in fakes) return { url: `fake:${specifier}`, shortCircuit: true };
    if (specifier.startsWith('.') && context.parentURL?.startsWith('file:') && !/\.[a-z]+$/.test(specifier)) {
      const url = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(fileURLToPath(url))) return next(url.href, context);
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.startsWith('fake:')) return { format: 'module', source: source(url.slice(5)), shortCircuit: true };
    return next(url, context);
  },
});
