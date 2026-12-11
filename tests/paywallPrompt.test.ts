import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dailyPaywallDue,
  markAutomaticPaywallShown,
  nextActionCount,
  patchAfterAutomaticPaywall,
  resetPaywallSession,
  shouldShowAutomaticPaywall,
  usagePaywallDue,
} from '../src/logic/paywallPrompt.ts';

const base = { ent: { pro: false, reportBuyer: false }, lastPaywallDay: 100, actionsSincePaywall: 0 };

test('automatic paywall: daily before usage, once per session', () => {
  resetPaywallSession();
  assert.equal(dailyPaywallDue({ ...base, lastPaywallDay: 99 }, 100), true);
  assert.equal(shouldShowAutomaticPaywall({ ...base, lastPaywallDay: 99 }, 100), 'daily');
  markAutomaticPaywallShown();
  assert.equal(dailyPaywallDue({ ...base, lastPaywallDay: 99 }, 100), false);
  resetPaywallSession();
  const atThreshold = { ...base, actionsSincePaywall: 5 };
  assert.equal(usagePaywallDue(atThreshold), true);
  assert.equal(shouldShowAutomaticPaywall(atThreshold, 100), 'usage');
  assert.deepEqual(patchAfterAutomaticPaywall(100), { lastPaywallDay: 100, actionsSincePaywall: 0 });
  assert.equal(nextActionCount(2), 3);
  assert.equal(dailyPaywallDue({ ...base, ent: { pro: true, reportBuyer: false } }, 100), false);
});