const test = require('node:test');
const assert = require('node:assert/strict');
const User = require('../models/user.model');
const CursorEffect = require('../models/cursorEffect.model');
const coinLedgerService = require('./coinLedger.service');
const { ADVENT_TIERS, EVE_GIFT, CHRISTMAS_GIFT, pickAdventTier, adventCalendarDay, openAdventDoor } = require('./christmasAdvent.service');

test('tier chances add up to 100 and expected value stays near 20 coins', () => {
  assert.equal(ADVENT_TIERS.reduce((sum, item) => sum + item.chance, 0), 100);
  const expected = ADVENT_TIERS.reduce((sum, item) => sum + (item.chance * item.coins) / 100, 0);
  assert.ok(expected >= 15 && expected <= 25, `expected value ${expected}`);
});

test('random number maps onto tier bands', () => {
  assert.equal(pickAdventTier(0).tier, 'vang');
  assert.equal(pickAdventTier(0.099).tier, 'vang');
  assert.equal(pickAdventTier(0.1).tier, 'bac');
  assert.equal(pickAdventTier(0.49).tier, 'bac');
  assert.equal(pickAdventTier(0.5).tier, 'do');
  assert.equal(pickAdventTier(0.9999).tier, 'do');
});

test('adventCalendarDay follows Vietnam time boundaries', () => {
  const at = (iso) => adventCalendarDay(new Date(iso));
  assert.deepEqual(at('2026-11-30T16:59:59Z'), { year: 2026, season: 'before', day: null });
  assert.deepEqual(at('2026-11-30T17:00:00Z'), { year: 2026, season: 'open', day: 1 });
  assert.deepEqual(at('2026-12-25T16:59:59Z'), { year: 2026, season: 'open', day: 25 });
  assert.deepEqual(at('2026-12-25T17:00:00Z'), { year: 2026, season: 'after', day: 26 });
  assert.deepEqual(at('2026-12-31T16:59:59Z'), { year: 2026, season: 'after', day: 31 });
  assert.deepEqual(at('2027-01-05T00:00:00Z'), { year: 2027, season: 'before', day: null });
});

// In-memory user document behind the few model calls openAdventDoor makes.
const fakeUser = (t, credit) => {
  const doc = { _id: 'u1', coin: 0, ownedCursorEffects: ['none'] };
  const copy = () => JSON.parse(JSON.stringify(doc));
  const calls = { credit: 0, pull: 0 };
  t.mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => copy() }) }));
  t.mock.method(User, 'updateOne', async (filter, update) => {
    if (update.$pull) calls.pull++;
    if (update.$set?.christmasAdvent && doc.christmasAdvent?.year !== filter['christmasAdvent.year'].$ne) {
      doc.christmasAdvent = { year: update.$set.christmasAdvent.year, doors: [] };
    }
    if (update.$addToSet && !doc.ownedCursorEffects.includes(update.$addToSet.ownedCursorEffects)) {
      doc.ownedCursorEffects.push(update.$addToSet.ownedCursorEffects);
      return { matchedCount: 1, modifiedCount: 1 };
    }
    return { matchedCount: 1, modifiedCount: 0 };
  });
  t.mock.method(User, 'findOneAndUpdate', async (filter, update) => {
    const advent = doc.christmasAdvent;
    if (advent?.year !== filter['christmasAdvent.year'] || advent.doors.some((d) => d.day === filter['christmasAdvent.doors.day'].$ne)) return null;
    advent.doors.push(update.$push['christmasAdvent.doors']);
    return { ...copy(), toObject: copy };
  });
  t.mock.method(CursorEffect, 'findOne', () => ({ lean: async () => ({ effectId: 'christmas', isActive: true }) }));
  t.mock.method(coinLedgerService, 'applyCoinChange', async ({ delta }) => {
    calls.credit++;
    doc.coin += delta; // coins move before the ledger row, like the real service
    if (credit === 'ledger-fails') throw new Error('ledger insert failed');
    return { balanceAfter: doc.coin };
  });
  return { doc, calls };
};

test('a door pays once per day; the second open returns the stored door', async (t) => {
  const { doc, calls } = fakeUser(t);
  const now = new Date('2026-12-12T05:00:00Z');
  const first = await openAdventDoor('u1', now);
  const second = await openAdventDoor('u1', now);
  assert.equal(calls.credit, 1);
  assert.equal(first.alreadyOpened, false);
  assert.equal(second.alreadyOpened, true);
  assert.deepEqual(second.door, first.door);
  assert.equal(doc.coin, first.door.coins);
  await assert.rejects(openAdventDoor('u1', new Date('2026-12-26T05:00:00Z')), { statusCode: 400 });
});

test('a failed ledger write never reopens the door for a second payout', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { calls } = fakeUser(t, 'ledger-fails');
  const now = new Date('2026-12-12T05:00:00Z');
  await assert.rejects(openAdventDoor('u1', now), /ledger insert failed/);
  const retry = await openAdventDoor('u1', now);
  assert.equal(calls.pull, 0);
  assert.equal(calls.credit, 1);
  assert.equal(retry.alreadyOpened, true);
});

test('the seventh door unlocks the cursor effect, once', async (t) => {
  const { doc } = fakeUser(t);
  let last;
  for (let day = 1; day <= 7; day++) last = await openAdventDoor('u1', new Date(`2026-12-${String(day).padStart(2, '0')}T05:00:00Z`));
  assert.equal(last.newlyUnlocked, true);
  assert.equal(last.effectUnlocked, true);
  const eighth = await openAdventDoor('u1', new Date('2026-12-08T05:00:00Z'));
  assert.equal(eighth.newlyUnlocked, false);
  assert.ok(doc.ownedCursorEffects.includes('christmas'));
});

test('door 24 pays the eve gift and door 25 pays the Christmas gift', async (t) => {
  const { doc } = fakeUser(t);
  const eve = await openAdventDoor('u1', new Date('2026-12-24T05:00:00Z'));
  const xmas = await openAdventDoor('u1', new Date('2026-12-25T05:00:00Z'));
  assert.equal(eve.door.tier, EVE_GIFT.tier);
  assert.equal(eve.door.coins, EVE_GIFT.coins);
  assert.equal(xmas.door.tier, 'giang-sinh');
  assert.equal(xmas.door.coins, CHRISTMAS_GIFT.coins);
  assert.equal(doc.coin, EVE_GIFT.coins + CHRISTMAS_GIFT.coins);
});
