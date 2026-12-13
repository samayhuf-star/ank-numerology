// Web-only stand-in for native modules (ads, Firebase, OneSignal, StoreKit). Metro uses it only when platform === 'web'.
const noop = () => {};
const asyncNoop = () => Promise.resolve(undefined);
const handler = {
  get(_t, key) {
    if (key === '__esModule') return false;
    if (key === 'then') return undefined;
    return stub;
  },
  apply() { return Promise.resolve(undefined); },
  construct() { return stub; },
};
const stub = new Proxy(function () {}, handler);
module.exports = stub;
module.exports.default = stub;
module.exports.noop = noop;
module.exports.asyncNoop = asyncNoop;
