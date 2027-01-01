const test = require('node:test');
const assert = require('node:assert/strict');

const User = require('../models/user.model');
const ViewHistory = require('../models/view_history.model');
const coinLedgerService = require('./coinLedger.service');
const notificationService = require('./notification.service');
const { getStreak, getStreakCalendar, recordStreak } = require('./watchStreak.service');

const USER_ID = '64b000000000000000000001';
// A moment on a clock in Vietnam, whatever timezone the tests run in.
const at = (year, month, day, hour = 0, minute = 0) => new Date(Date.UTC(year, month, day, hour - 7, minute));

const mockData = (t, user, records) => {
  t.mock.method(User, 'findById', () => ({ lean: async () => user }));
  t.mock.method(ViewHistory, 'find', (query) => ({
    select: () => ({
      lean: async () => records.filter((r) => r.createdAt >= query.createdAt.$gte && r.createdAt < query.createdAt.$lt),
    }),
  }));
};

test('a month lists the minutes of each watched day and which days count', async (t) => {
  mockData(t, { createdAt: at(2026, 7, 20) }, [
    { createdAt: at(2026, 9, 3, 9), watchDuration: 900 },
    { createdAt: at(2026, 11, 5, 9), watchDuration: 400 },
    { createdAt: at(2026, 11, 5, 21), watchDuration: 260 },
    { createdAt: at(2026, 11, 9, 9), watchDuration: 120 },
    { createdAt: at(2026, 11, 10, 9), watchDuration: 0 },
    { createdAt: at(2027, 0, 1, 0), watchDuration: 999 },
  ]);
  assert.deepEqual(await getStreakCalendar(USER_ID, '2026-12', at(2027, 0, 1, 12)), {
    month: '2026-12',
    today: '2027-01-01',
    firstMonth: '2026-08',
    days: [
      { date: '2026-12-05', minutes: 11, qualified: true },
      { date: '2026-12-09', minutes: 2, qualified: false },
    ],
  });
});

test('days of the running streak always count, and today uses the live counter', async (t) => {
  mockData(t, {
    watchStreak: 3,
    lastQualifiedWatchDate: at(2027, 0, 2, 20),
    todayWatchDate: at(2027, 0, 2, 20),
    todayWatchSeconds: 1200,
  }, [
    // Started before midnight, so its minutes sit on the day before.
    { createdAt: at(2027, 0, 1, 23, 50), watchDuration: 300 },
  ]);
  const { days } = await getStreakCalendar(USER_ID, '2027-01', at(2027, 0, 2, 21));
  assert.deepEqual(days, [
    { date: '2027-01-01', minutes: 5, qualified: true },
    { date: '2027-01-02', minutes: 20, qualified: true },
  ]);
});

test('a viewer without history gets an empty current month', async (t) => {
  mockData(t, {}, []);
  assert.deepEqual(await getStreakCalendar(USER_ID, undefined, at(2027, 0, 2)), {
    month: '2027-01', today: '2027-01-02', firstMonth: '2027-01', days: [],
  });
});

test('a malformed month is refused', async (t) => {
  mockData(t, {}, []);
  for (const month of ['2026-13', '2026', { $gt: '' }, ['2026-12']]) {
    await assert.rejects(getStreakCalendar(USER_ID, month), { statusCode: 400 });
  }
});

test('the day turns at midnight in Vietnam, not at the server\'s midnight', async (t) => {
  const user = { watchStreak: 4, longestStreak: 4, lastQualifiedWatchDate: at(2027, 0, 1, 23, 30), save: async () => {} };
  t.mock.timers.enable({ apis: ['Date'], now: at(2027, 0, 2, 1) });
  t.mock.method(User, 'findById', () => Object.assign(Promise.resolve(user), { lean: async () => user }));
  t.mock.method(ViewHistory, 'aggregate', async () => []);

  const before = await getStreak(USER_ID);
  assert.equal(before.currentStreak, 4);
  assert.equal(before.isActiveToday, false);

  const after = await recordStreak(USER_ID, 600);
  assert.equal(after.currentStreak, 5);

  t.mock.timers.setTime(at(2027, 0, 2, 20).getTime());
  assert.equal((await recordStreak(USER_ID, 600)).currentStreak, 5);

  t.mock.timers.setTime(at(2027, 0, 4, 0, 1).getTime());
  assert.equal((await getStreak(USER_ID)).currentStreak, 0);
});

// One stored account; each read is a separate copy, as two requests at once would see it.
const mockAccount = (t, stored) => {
  const paid = [];
  t.mock.timers.enable({ apis: ['Date'], now: at(2027, 0, 10, 20) });
  t.mock.method(ViewHistory, 'aggregate', async () => []);
  t.mock.method(User, 'findById', async () => {
    const copy = { ...stored, streakRewards: [...stored.streakRewards] };
    copy.save = async () => { const { save, streakRewards, ...rest } = copy; Object.assign(stored, rest); };
    return copy;
  });
  t.mock.method(User, 'updateOne', async ({ streakRewards }, { $set }) => {
    const days = streakRewards?.$ne;
    if (!days) { Object.assign(stored, $set); return { modifiedCount: 1 }; }
    if (stored.streakRewards.includes(days)) return { modifiedCount: 0 };
    stored.streakRewards.push(days);
    Object.assign(stored, $set);
    return { modifiedCount: 1 };
  });
  t.mock.method(coinLedgerService, 'applyCoinChange', async (change) => { paid.push(change); });
  t.mock.method(notificationService, 'createNotification', async () => {});
  return paid;
};
const account = (watchStreak, longestStreak, streakRewards = []) =>
  ({ watchStreak, longestStreak, streakRewards, lastQualifiedWatchDate: at(2027, 0, 9, 20) });

test('reaching a milestone pays its coins once, even when two heartbeats arrive together', async (t) => {
  const paid = mockAccount(t, account(6, 6));
  const [first] = await Promise.all([recordStreak(USER_ID, 600), recordStreak(USER_ID, 600)]);
  await recordStreak(USER_ID, 600);

  assert.deepEqual(paid.map(({ delta, reason, sourceId }) => [delta, reason, sourceId]), [[50, 'streak_milestone', 7]]);
  assert.equal(notificationService.createNotification.mock.callCount(), 1);
  assert.equal(first.earnedToday, 7);
  assert.equal((await recordStreak(USER_ID, 60)).earnedToday, 7);
  t.mock.timers.setTime(at(2027, 0, 11, 20).getTime());
  assert.equal((await recordStreak(USER_ID, 60)).earnedToday, null);
  assert.deepEqual(first.rewards[0], { days: 7, coins: 50, claimed: true });
  assert.deepEqual(first.rewards.map(({ coins }) => coins), [50, 200, 500, 2000]);
});

test('a milestone already paid, or passed before rewards existed, pays nothing', async (t) => {
  assert.equal((await (async () => { const paid = mockAccount(t, account(6, 24, [7])); await recordStreak(USER_ID, 600); return paid; })()).length, 0);
  t.mock.reset();
  const paid = mockAccount(t, account(8, 8));
  await recordStreak(USER_ID, 600);
  assert.equal(paid.length, 0);
});

test('a failed payout still records the streak', async (t) => {
  mockAccount(t, account(29, 29));
  t.mock.method(console, 'error', () => {});
  t.mock.method(coinLedgerService, 'applyCoinChange', async () => { throw new Error('offline'); });
  const streak = await recordStreak(USER_ID, 600);
  assert.equal(streak.currentStreak, 30);
  assert.equal(streak.earnedToday, null);
  assert.equal(console.error.mock.callCount(), 1);
});
