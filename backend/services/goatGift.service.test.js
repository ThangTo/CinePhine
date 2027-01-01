const test = require('node:test');
const assert = require('node:assert/strict');
const User = require('../models/user.model');
const { isGoatReady, claimGoat } = require('./goatGift.service');

const FIRST = new Date('2027-02-06T00:00:00+07:00');
const LAST = new Date('2027-02-12T23:59:59+07:00');
const BEFORE = new Date('2027-02-05T23:59:59+07:00');
const AFTER = new Date('2027-02-13T00:00:00+07:00');

test('the goat waits from the first to the seventh day of Tet 2027, Vietnam time, for those without it', () => {
  const user = { ownedCursorEffects: ['none'] };
  assert.deepEqual([BEFORE, FIRST, LAST, AFTER].map((now) => isGoatReady(user, now)), [false, true, true, false]);
  assert.equal(isGoatReady({}, FIRST), true);
  assert.equal(isGoatReady({ ownedCursorEffects: ['de-vang'] }, FIRST), false);
});

test('claiming keeps the goat for good, and a second claim is harmless', async (t) => {
  const owned = [];
  t.mock.method(User, 'updateOne', async (filter, update) => {
    assert.equal(filter._id, 'u1');
    if (owned.includes(filter.ownedCursorEffects.$ne)) return { modifiedCount: 0 };
    owned.push(update.$addToSet.ownedCursorEffects);
    return { modifiedCount: 1 };
  });
  assert.deepEqual(await claimGoat('u1', FIRST), { success: true, newlyUnlocked: true });
  assert.deepEqual(await claimGoat('u1', LAST), { success: true, newlyUnlocked: false });
  assert.deepEqual(owned, ['de-vang']);
});

test('outside those days nothing is given', async (t) => {
  const update = t.mock.method(User, 'updateOne', async () => ({ modifiedCount: 1 }));
  await assert.rejects(claimGoat('u1', BEFORE), { statusCode: 400 });
  await assert.rejects(claimGoat('u1', AFTER), { statusCode: 400 });
  assert.equal(update.mock.callCount(), 0);
});
