const test = require('node:test');
const assert = require('node:assert/strict');
const User = require('../models/user.model');
const adminService = require('./admin.service');
const coinLedgerService = require('./coinLedger.service');
const { BAG_TIERS, BAG_COUNT, DAILY_CAP, NEED_SECONDS, drawBags, pingLuckyRain, startLuckyRain, claimLuckyRain } = require('./luckyRain.service');

const T0 = Date.parse('2027-02-06T03:00:00Z');
const at = (seconds) => new Date(T0 + seconds * 1000);

const read = (doc, path) => path.split('.').reduce((value, key) => value?.[key], doc);
const same = (a, b) => (a == null && b == null) || +a === +b || a === b;
const matches = (doc, filter) => Object.entries(filter).every(([path, want]) => {
  if (path === '_id') return true;
  const have = read(doc, path);
  if (want instanceof Date) return same(have, want);
  if (want && typeof want === 'object' && '$ne' in want) return !same(have, want.$ne);
  return same(have, want);
});

// One in-memory user that applies the same conditional updates MongoDB would.
const fakeUser = (t, { theme = 'tet', ledgerFails = false, ...account } = {}) => {
  const doc = { _id: 'u1', role: 'user', ...account, coin: 5, ownedCursorEffects: ['none'] };
  const credits = [];
  t.mock.method(adminService, 'getTheme', async () => theme);
  t.mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => structuredClone(doc) }) }));
  t.mock.method(User, 'findOneAndUpdate', async (filter, update) => {
    if (!matches(doc, filter)) return null;
    for (const [path, value] of Object.entries(update.$set || {})) {
      const keys = path.split('.');
      const last = keys.pop();
      keys.reduce((target, key) => target[key], doc)[last] = value;
    }
    for (const [path, value] of Object.entries(update.$inc || {})) {
      const keys = path.split('.');
      const last = keys.pop();
      const target = keys.reduce((from, key) => from[key], doc);
      target[last] = (target[last] || 0) + value;
    }
    const gift = update.$addToSet?.ownedCursorEffects;
    if (gift && !doc.ownedCursorEffects.includes(gift)) doc.ownedCursorEffects.push(gift);
    return structuredClone(doc);
  });
  t.mock.method(User, 'updateOne', async (filter, update) => {
    const effect = update.$addToSet.ownedCursorEffects;
    const isNew = !doc.ownedCursorEffects.includes(effect);
    if (isNew) doc.ownedCursorEffects.push(effect);
    return { modifiedCount: Number(isNew) };
  });
  t.mock.method(coinLedgerService, 'applyCoinChange', async ({ delta }) => {
    credits.push(delta);
    doc.coin += delta;
    if (ledgerFails) throw new Error('ledger insert failed');
    return { balanceAfter: doc.coin };
  });
  return { doc, credits };
};

const stay = async (seconds, from = 0) => {
  let state;
  for (let s = from; s <= from + seconds; s += 60) state = await pingLuckyRain('u1', at(s));
  return state;
};

test('the average catch of 11 bags is worth about 10 coins', () => {
  assert.equal(BAG_TIERS.reduce((sum, item) => sum + item.chance, 0), 100);
  const perBag = BAG_TIERS.reduce((sum, item) => sum + (item.chance * item.coins) / 100, 0);
  assert.ok(perBag * 11 >= 9 && perBag * 11 <= 11, `${perBag * 11}`);
  assert.equal(drawBags(() => 0.5).length, BAG_COUNT);
});

test('ten minutes of visible time open the rain, counted by the server clock', async (t) => {
  fakeUser(t);
  assert.equal((await stay(NEED_SECONDS - 60)).ready, false);
  const state = await pingLuckyRain('u1', at(NEED_SECONDS));
  assert.equal(state.ready, true);
});

test('pings in a burst or after a long break add no extra time', async (t) => {
  const { doc } = fakeUser(t);
  for (let i = 0; i < 50; i++) await pingLuckyRain('u1', at(0));
  assert.equal(doc.luckyRain.seconds, 0);
  await pingLuckyRain('u1', at(3600));
  assert.equal(doc.luckyRain.seconds, 0);
});

test('outside the Tết theme nothing is counted or paid', async (t) => {
  const { doc } = fakeUser(t, { theme: 'default' });
  assert.equal((await pingLuckyRain('u1', at(0))).enabled, false);
  assert.equal(doc.luckyRain, undefined);
  await assert.rejects(startLuckyRain('u1', at(0)), { statusCode: 400 });
});

test('the rain cannot start early, and a reload keeps the same bags', async (t) => {
  fakeUser(t);
  await pingLuckyRain('u1', at(0));
  await assert.rejects(startLuckyRain('u1', at(1)), { statusCode: 400 });
  await stay(NEED_SECONDS);
  const first = await startLuckyRain('u1', at(NEED_SECONDS));
  const again = await startLuckyRain('u1', at(NEED_SECONDS + 5));
  assert.equal(first.bags.length, BAG_COUNT);
  assert.deepEqual(again.bags, first.bags);
});

test('only caught bags pay, once a day, never above the cap', async (t) => {
  const { doc, credits } = fakeUser(t);
  await stay(NEED_SECONDS);
  await startLuckyRain('u1', at(NEED_SECONDS));
  doc.luckyRain.bags = doc.luckyRain.bags.map((_, i) => ['rong', 'vang', 'do'][i] || 'chuc');
  await assert.rejects(claimLuckyRain('u1', [0], at(NEED_SECONDS + 2)), { statusCode: 400 });
  // Repeats, unknown and malformed bags are ignored.
  const result = await claimLuckyRain('u1', [0, 0, 2, 999, -1, '1', null], at(NEED_SECONDS + 13));
  assert.equal(result.coins, 11);
  assert.equal(result.caught, 2);
  assert.equal(result.coinBalance, 16);
  const again = await claimLuckyRain('u1', [0, 1, 2], at(NEED_SECONDS + 20));
  assert.equal(again.coins, 11);
  assert.deepEqual(credits, [11]);
  assert.equal((await pingLuckyRain('u1', at(NEED_SECONDS + 60))).claimed, true);
});

test('catching everything stops at the daily cap', async (t) => {
  const { doc, credits } = fakeUser(t);
  await stay(NEED_SECONDS);
  await startLuckyRain('u1', at(NEED_SECONDS));
  doc.luckyRain.bags = doc.luckyRain.bags.map(() => 'rong');
  await claimLuckyRain('u1', doc.luckyRain.bags.map((_, i) => i), at(NEED_SECONDS + 13));
  assert.deepEqual(credits, [DAILY_CAP]);
});

test('the rare bag unlocks the blossom effect', async (t) => {
  const { doc, credits } = fakeUser(t);
  await stay(NEED_SECONDS);
  await startLuckyRain('u1', at(NEED_SECONDS));
  doc.luckyRain.bags = doc.luckyRain.bags.map((_, i) => (i === 3 ? 'qua' : 'chuc'));
  const result = await claimLuckyRain('u1', [3], at(NEED_SECONDS + 13));
  assert.equal(result.gift, 'sakura');
  assert.ok(doc.ownedCursorEffects.includes('sakura'));
  assert.deepEqual(credits, []);
});

test('a failed ledger write never pays twice', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { doc, credits } = fakeUser(t, { ledgerFails: true });
  await stay(NEED_SECONDS);
  await startLuckyRain('u1', at(NEED_SECONDS));
  doc.luckyRain.bags = doc.luckyRain.bags.map(() => 'do');
  await assert.rejects(claimLuckyRain('u1', [1], at(NEED_SECONDS + 13)), /ledger insert failed/);
  await claimLuckyRain('u1', [1], at(NEED_SECONDS + 20));
  assert.equal(credits.length, 1);
});

test('a new Vietnam day starts again from zero', async (t) => {
  const { doc } = fakeUser(t);
  await stay(NEED_SECONDS);
  const state = await pingLuckyRain('u1', at(24 * 3600));
  assert.equal(state.ready, false);
  assert.equal(doc.luckyRain.seconds, 0);
});

const catchPremium = async (doc) => {
  await stay(NEED_SECONDS);
  await startLuckyRain('u1', at(NEED_SECONDS));
  doc.luckyRain.bags = doc.luckyRain.bags.map((_, i) => (i === 3 ? 'premium' : 'chuc'));
  return claimLuckyRain('u1', [3], at(NEED_SECONDS + 13));
};
const DAY_SECONDS = 24 * 3600;

test('a Premium bag gives a regular member one day, once', async (t) => {
  const { doc } = fakeUser(t);
  const result = await catchPremium(doc);
  const until = at(NEED_SECONDS + 13 + DAY_SECONDS);
  assert.equal(result.gift, 'premium');
  assert.equal(doc.role, 'premium');
  assert.equal(+doc.premiumExpiresAt, +until);
  assert.equal(+new Date(result.premiumExpiresAt), +until);
  await claimLuckyRain('u1', [3], at(NEED_SECONDS + 30));
  assert.equal(+doc.premiumExpiresAt, +until);
});

test('a Premium bag extends a running plan instead of shortening it', async (t) => {
  const { doc } = fakeUser(t, { role: 'premium', premiumPlan: 'monthly', premiumExpiresAt: at(10 * DAY_SECONDS) });
  await catchPremium(doc);
  assert.equal(+doc.premiumExpiresAt, +at(11 * DAY_SECONDS));
  assert.equal(doc.premiumPlan, 'monthly');
});

test('an admin never loses the admin role to a Premium bag', async (t) => {
  const { doc } = fakeUser(t, { role: 'admin' });
  const result = await catchPremium(doc);
  assert.equal(doc.role, 'admin');
  assert.equal(result.gift, 'sakura');
});

// One whole day: stay, catch one bag, claim (twice, as a retry would).
const playDay = async (day) => {
  const from = day * 86400;
  await stay(NEED_SECONDS, from);
  await startLuckyRain('u1', at(from + 700));
  const first = await claimLuckyRain('u1', [0], at(from + 712));
  await claimLuckyRain('u1', [0], at(from + 713));
  return first;
};

test('the seventh day of rain, not in a row, unlocks Loc Xuan once', async (t) => {
  const { doc } = fakeUser(t);
  for (const [index, day] of [0, 1, 3, 4, 5, 8].entries()) {
    const paid = await playDay(day);
    assert.equal(paid.days, index + 1);
    assert.equal(paid.newlyUnlocked, false);
  }
  assert.ok(!doc.ownedCursorEffects.includes('loc-xuan'));
  const seventh = await playDay(9);
  assert.equal(seventh.newlyUnlocked, true);
  assert.ok(doc.ownedCursorEffects.includes('loc-xuan'));
  const state = await pingLuckyRain('u1', at(10 * 86400));
  assert.deepEqual([state.days, state.needDays, state.effectOwned], [7, 7, true]);
  assert.equal((await playDay(10)).newlyUnlocked, false);
});

test('the ping says when the golden goat is waiting', async (t) => {
  const { doc } = fakeUser(t);
  assert.equal((await pingLuckyRain('u1', at(0))).goatReady, true);
  doc.ownedCursorEffects.push('de-vang');
  assert.equal((await pingLuckyRain('u1', at(60))).goatReady, false);
});
