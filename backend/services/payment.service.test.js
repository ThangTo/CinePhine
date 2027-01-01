const test = require('node:test');
const assert = require('node:assert/strict');

for (const key of ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY']) process.env[key] = 'test-placeholder';
// Replace the vendor SDK itself, so these tests hold however the code around it is arranged.
const sdk = { create: async () => ({}), verify: async () => ({}) };
const sdkPath = require.resolve('@payos/node');
require.cache[sdkPath] = { id: sdkPath, filename: sdkPath, loaded: true, exports: { PayOS: class {
  paymentRequests = { create: (body) => sdk.create(body) };
  webhooks = { verify: (body) => sdk.verify(body) };
} } };
const User = require('../models/user.model');
const Transaction = require('../models/transaction.model');
const adminService = require('./admin.service');
const coinLedgerService = require('./coinLedger.service');
const paymentService = require('./payment.service');

const pack = { id: 'p1', price: 20000, amount: 200, bonus: 20, label: 'Gói 1' };

test('a payment link is priced from the package and recorded before the vendor is asked', async (t) => {
  t.mock.method(adminService, 'getSetting', async () => true);
  t.mock.method(adminService, 'getCoinPackages', async () => [pack]);
  t.mock.method(User, 'findById', async () => ({ _id: 'u' }));
  const steps = [];
  t.mock.method(Transaction, 'create', async (row) => { steps.push(['row', row]); });
  sdk.create = async (body) => { steps.push(['vendor', body]); return { checkoutUrl: 'https://pay/1' }; };
  assert.deepEqual(await paymentService.createPaymentLink({ userId: 'u', packageId: 'p1' }), { checkoutUrl: 'https://pay/1' });
  const [[first, row], [second, body]] = steps;
  assert.deepEqual([first, second], ['row', 'vendor']);
  assert.equal(row.orderCode, String(body.orderCode));
  assert.equal(typeof body.orderCode, 'number');
  assert.deepEqual([row.amount, row.coinAmount, row.bonusCoin, row.provider, row.status], [20000, 200, 20, 'PAYOS', 'PENDING']);
  assert.equal(body.amount, 20000);
  assert.match(body.returnUrl, /success=true$/);
  assert.match(body.cancelUrl, /canceled=true$/);
});

test('a forged webhook changes nothing', async (t) => {
  const update = t.mock.method(Transaction, 'findOneAndUpdate', async () => null);
  sdk.verify = async () => { throw new Error('bad signature'); };
  await assert.rejects(paymentService.handleWebhook({ code: '00', success: true }), /bad signature/);
  assert.equal(update.mock.callCount(), 0);
});

test('a failed payment is marked failed and gives no coins', async (t) => {
  const update = t.mock.method(Transaction, 'findOneAndUpdate', async () => null);
  const coins = t.mock.method(coinLedgerService, 'applyCoinChange', async () => {});
  sdk.verify = async () => ({ orderCode: 123 });
  for (const webhook of [{ code: '01', success: false }, { code: '00', success: false }, { code: '01', success: true }]) {
    await paymentService.handleWebhook(webhook);
    assert.deepEqual(update.mock.calls.at(-1).arguments, [
      { orderCode: '123', status: 'PENDING' }, { $set: { status: 'FAILED', webhookData: webhook } }]);
  }
  assert.equal(coins.mock.callCount(), 0);
});

test('a paid order gives its coins once', async (t) => {
  t.mock.method(adminService, 'getCoinPackages', async () => [pack]);
  const order = { _id: 't', user: 'u', orderCode: '123', packageId: 'p1', provider: 'PAYOS', save: t.mock.fn(async () => {}) };
  const found = [order, null];
  t.mock.method(Transaction, 'findOneAndUpdate', async () => found.shift());
  const coins = t.mock.method(coinLedgerService, 'applyCoinChange', async () => {});
  sdk.verify = async () => ({ orderCode: 123 });
  await paymentService.handleWebhook({ code: '00', success: true });
  await paymentService.handleWebhook({ code: '00', success: true });
  assert.equal(coins.mock.callCount(), 1);
  assert.equal(coins.mock.calls[0].arguments[0].delta, 220);
  assert.equal(order.status, 'SUCCESS');
});
