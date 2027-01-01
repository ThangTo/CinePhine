const test = require('node:test');
const assert = require('node:assert/strict');

const User = require('../models/user.model');
const ViewHistory = require('../models/view_history.model');
const { getStreakCalendar } = require('./watchStreak.service');

const USER_ID = '64b000000000000000000001';
const at = (...parts) => new Date(...parts);

const mockData = (t, user, records) => {
  t.mock.method(User, 'findById', () => ({ lean: async () => user }));
  t.mock.method(ViewHistory, 'find', (query) => ({
    select: () => ({
      lean: async () => records.filter((r) => r.createdAt >= query.createdAt.$gte && r.createdAt < query.createdAt.$lt),
    }),
  }));
  t.mock.method(ViewHistory, 'findOne', () => ({
    sort: () => ({ select: () => ({ lean: async () => records[0] || null }) }),
  }));
};

test('a month lists the minutes of each watched day and which days count', async (t) => {
  mockData(t, {}, [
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
    firstMonth: '2026-10',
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
