const mongoose = require('mongoose');

const User = require('../models/user.model');
const ViewHistory = require('../models/view_history.model');
const coinLedgerService = require('./coinLedger.service');
const notificationService = require('./notification.service');

/**
 * Watch Streak Logic
 *
 * Rules:
 * - A "watch day" counts only after the user reaches 10 watched minutes in that calendar day (Vietnam time)
 * - Streak increments by 1 for each consecutive qualified watch day
 * - Streak resets to 1 when the user qualifies again after missing a day
 * - longestStreak tracks the personal best
 * - The day a streak reaches a milestone pays its coins, once per account and never for days already past
 */
const MIN_WATCH_SECONDS = 600;

const STREAK_REWARDS = [
  { days: 7, coins: 50 },
  { days: 30, coins: 200 },
  { days: 100, coins: 500 },
  { days: 365, coins: 2000 },
];

// Days turn at midnight in Vietnam wherever the server runs. UTC+7 all year, no daylight saving.
const DAY_MS = 24 * 60 * 60 * 1000;
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

const startOfDay = (date) =>
  new Date(Math.floor((new Date(date).getTime() + VIETNAM_OFFSET_MS) / DAY_MS) * DAY_MS - VIETNAM_OFFSET_MS);

const addDays = (date, days) => new Date(new Date(date).getTime() + days * DAY_MS);

const isSameDay = (a, b) => {
  if (!a || !b) return false;
  return startOfDay(a).getTime() === startOfDay(b).getTime();
};

const clampWatchSeconds = (seconds) => Math.max(0, Number(seconds) || 0);

const getStoredQualifiedDay = (user) =>
  user?.lastQualifiedWatchDate ? startOfDay(new Date(user.lastQualifiedWatchDate)) : null;

const getCurrentStreakValue = (user, referenceDate = new Date()) => {
  const lastQualifiedDay = getStoredQualifiedDay(user);
  if (!lastQualifiedDay) return 0;

  const today = startOfDay(referenceDate);
  const yesterday = addDays(today, -1);

  if (
    lastQualifiedDay.getTime() === today.getTime() ||
    lastQualifiedDay.getTime() === yesterday.getTime()
  ) {
    return user.watchStreak || 0;
  }

  return 0;
};

const getWatchSecondsForDay = async (userId, user, day) => {
  if (user?.todayWatchDate && isSameDay(user.todayWatchDate, day)) {
    return clampWatchSeconds(user.todayWatchSeconds);
  }

  const start = startOfDay(day);
  const end = addDays(start, 1);

  const todayWatchAgg = await ViewHistory.aggregate([
    {
      $match: {
        userId: new mongoose.Types.ObjectId(userId),
        createdAt: { $gte: start, $lt: end },
      },
    },
    {
      $group: {
        _id: null,
        totalSeconds: { $sum: '$watchDuration' },
      },
    },
  ]);

  return clampWatchSeconds(todayWatchAgg[0]?.totalSeconds || 0);
};

const toRewards = (claimed = []) =>
  STREAK_REWARDS.map((reward) => ({ ...reward, claimed: claimed.includes(reward.days) }));

const buildStreakPayload = (user, todaySeconds, referenceDate = new Date()) => ({
  currentStreak: getCurrentStreakValue(user, referenceDate),
  longestStreak: user.longestStreak || 0,
  lastWatchDate: user.lastWatchDate || null,
  lastQualifiedWatchDate: user.lastQualifiedWatchDate || null,
  isActiveToday: todaySeconds >= MIN_WATCH_SECONDS,
  todayProgress: Math.floor(todaySeconds / 60),
  rewards: toRewards(user.streakRewards),
  earnedToday: isSameDay(user.streakRewardAt, referenceDate) ? user.watchStreak : null,
});

/**
 * Get user's current streak data.
 */
const getStreak = async (userId) => {
  const user = await User.findById(userId).lean();
  if (!user) return null;

  const today = startOfDay(new Date());
  const todaySeconds = await getWatchSecondsForDay(userId, user, today);

  return buildStreakPayload(user, todaySeconds, today);
};

/**
 * Pay the milestone this streak has just reached. Never throws: watching must go on.
 * @returns {Promise<Object>} the user's reward fields that changed
 */
const payMilestone = async (userId, { watchStreak, streakRewards }, now) => {
  const claimed = streakRewards || [];
  const reward = STREAK_REWARDS.find(({ days }) => days === watchStreak);
  if (!reward || claimed.includes(reward.days)) return {};

  const { days, coins } = reward;
  try {
    // The $ne condition is the lock: of several heartbeats at once, one marks the milestone and pays.
    const { modifiedCount } = await User.updateOne(
      { _id: userId, streakRewards: { $ne: days } },
      { $addToSet: { streakRewards: days }, $set: { streakRewardAt: now } },
    );
    if (modifiedCount) {
      await coinLedgerService.applyCoinChange({
        userId,
        delta: coins,
        reason: 'streak_milestone',
        sourceType: 'streak_milestone',
        sourceId: days,
        note: `Thưởng chuỗi xem ${days} ngày liên tiếp`,
      });
      await notificationService.createNotification({
        userId,
        title: `Chuỗi ${days} ngày, bạn có huy hiệu mới!`,
        message: `Bạn đã xem phim ${days} ngày liên tiếp và được tặng ${coins.toLocaleString('vi-VN')} coin.`,
        type: 'system',
        targetUrl: '/account?tabs=streak',
      });
    }
  } catch (error) {
    // No rollback: the coins may already be credited, so reopening the milestone could pay twice.
    console.error('[watchStreak] milestone payout failed', { userId: String(userId), days, message: error.message });
    await User.updateOne({ _id: userId }, { $set: { streakRewardAt: null } }).catch(() => {});
    return { streakRewards: [...claimed, days], streakRewardAt: null };
  }
  return { streakRewards: [...claimed, days], streakRewardAt: now };
};

/**
 * Record watched seconds and update streak.
 *
 * @param {string} userId
 * @param {number} secondsWatched - delta seconds watched since the previous heartbeat
 * @returns {Object} updated streak info
 */
const recordStreak = async (userId, secondsWatched = 0) => {
  const user = await User.findById(userId);
  if (!user) return null;

  const now = new Date();
  const today = startOfDay(now);
  const yesterday = addDays(today, -1);
  const safeSeconds = clampWatchSeconds(secondsWatched);

  if (!isSameDay(user.todayWatchDate, today)) {
    user.todayWatchSeconds = 0;
  }

  user.lastWatchDate = now;
  user.todayWatchSeconds = clampWatchSeconds(user.todayWatchSeconds) + safeSeconds;
  user.todayWatchDate = now;

  const todaySeconds = clampWatchSeconds(user.todayWatchSeconds);
  const didReachThreshold = todaySeconds >= MIN_WATCH_SECONDS;
  const lastQualifiedDay = getStoredQualifiedDay(user);
  const qualifiedToday = lastQualifiedDay && lastQualifiedDay.getTime() === today.getTime();

  if (didReachThreshold && !qualifiedToday) {
    const isConsecutiveQualifiedDay =
      lastQualifiedDay && lastQualifiedDay.getTime() === yesterday.getTime();

    user.watchStreak = isConsecutiveQualifiedDay
      ? getCurrentStreakValue(user, yesterday) + 1
      : 1;
    user.lastQualifiedWatchDate = now;

    if (user.watchStreak > (user.longestStreak || 0)) {
      user.longestStreak = user.watchStreak;
    }
  }

  await user.save();
  if (didReachThreshold && !qualifiedToday) Object.assign(user, await payMilestone(userId, user, now));

  return {
    ...buildStreakPayload(user, todaySeconds, now),
    minutesWatchedToday: Math.floor(todaySeconds / 60),
    thresholdMinutes: MIN_WATCH_SECONDS / 60,
  };
};

const toDateKey = (date) => new Date(new Date(date).getTime() + VIETNAM_OFFSET_MS).toISOString().slice(0, 10);

/**
 * Days watched in one month (any since the account was created), cut at the same midnight the streak itself uses.
 *
 * @param {string} userId
 * @param {string} [month] - YYYY-MM, defaults to the current month
 */
const getStreakCalendar = async (userId, month, now = new Date()) => {
  const today = toDateKey(now);
  const wanted = month === undefined ? today.slice(0, 7) : month;
  if (typeof wanted !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(wanted)) {
    throw Object.assign(new Error('Tháng không hợp lệ'), { statusCode: 400 });
  }

  const [year, monthNumber] = wanted.split('-').map(Number);
  const range = {
    $gte: new Date(Date.UTC(year, monthNumber - 1, 1) - VIETNAM_OFFSET_MS),
    $lt: new Date(Date.UTC(year, monthNumber, 1) - VIETNAM_OFFSET_MS),
  };
  const [user, records] = await Promise.all([
    User.findById(userId).lean(),
    ViewHistory.find({ userId, createdAt: range }).select('createdAt watchDuration').lean(),
  ]);
  if (!user) return null;

  const seconds = new Map();
  records.forEach(({ createdAt, watchDuration }) => {
    const key = toDateKey(createdAt);
    seconds.set(key, (seconds.get(key) || 0) + clampWatchSeconds(watchDuration));
  });
  if (today.startsWith(wanted) && isSameDay(user.todayWatchDate, now)) {
    seconds.set(today, clampWatchSeconds(user.todayWatchSeconds));
  }

  // A session belongs to the day it began, so one that ran past midnight can leave a streak day short.
  const streakDays = new Set();
  const lastQualifiedDay = getStoredQualifiedDay(user);
  for (let i = 0; lastQualifiedDay && i < (user.watchStreak || 0); i += 1) {
    const key = toDateKey(addDays(lastQualifiedDay, -i));
    if (key.startsWith(wanted)) streakDays.add(key);
  }

  const days = [...new Set([...seconds.keys(), ...streakDays])].sort()
    .map((date) => ({
      date,
      minutes: Math.floor((seconds.get(date) || 0) / 60),
      qualified: streakDays.has(date) || (seconds.get(date) || 0) >= MIN_WATCH_SECONDS,
    }))
    .filter((day) => day.qualified || day.minutes > 0);

  return { month: wanted, today, firstMonth: toDateKey(user.createdAt || now).slice(0, 7), days };
};

module.exports = {
  getCurrentStreakValue,
  getStreak,
  getStreakCalendar,
  recordStreak,
  MIN_WATCH_SECONDS,
  STREAK_REWARDS,
};
