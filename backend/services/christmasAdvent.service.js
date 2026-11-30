const moment = require('moment-timezone');
const User = require('../models/user.model');
const CursorEffect = require('../models/cursorEffect.model');
const coinLedgerService = require('./coinLedger.service');

const ADVENT_TIMEZONE = 'Asia/Ho_Chi_Minh';
const ADVENT_DOORS = 25;
const ADVENT_EFFECT_DOORS = 7;
const CHRISTMAS_EFFECT_ID = 'christmas';

// Must match ADVENT_TIERS in frontend/src/components/common/ChristmasAdvent.jsx.
// Expected value is about 20 coins per door, roughly two daily quests.
const ADVENT_TIERS = [
  { tier: 'vang', name: 'Quà Vàng', chance: 10, coins: 50 },
  { tier: 'bac', name: 'Quà Bạc', chance: 40, coins: 20 },
  { tier: 'do', name: 'Quà Đỏ', chance: 50, coins: 10 },
];
// Doors 24 and 25 always pay these instead of a roll.
const EVE_GIFT = { tier: 'dem-noel', name: 'Quà Đêm Noel', coins: 100 };
const CHRISTMAS_GIFT = { tier: 'giang-sinh', name: 'Quà Giáng Sinh', coins: 100 };
const FIXED_GIFTS = { 24: EVE_GIFT, 25: CHRISTMAS_GIFT };

const createAdventError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

/**
 * Pick a tier from a random number in [0, 1).
 * @param {number} random
 * @returns {{tier: string, name: string, chance: number, coins: number}}
 */
const pickAdventTier = (random) => {
  let left = random * ADVENT_TIERS.reduce((sum, item) => sum + item.chance, 0);
  return ADVENT_TIERS.find((item) => (left -= item.chance) < 0) || ADVENT_TIERS[ADVENT_TIERS.length - 1];
};

/**
 * Calendar position in Vietnam time. open = Dec 1..25, after = Dec 26..31, before = otherwise.
 * @param {Date} now
 * @returns {{year: number, season: 'before'|'open'|'after', day: number|null}}
 */
const adventCalendarDay = (now) => {
  const vn = moment(now).tz(ADVENT_TIMEZONE);
  const year = vn.year();
  if (vn.month() !== 11) return { year, season: 'before', day: null };
  const day = vn.date();
  return { year, season: day <= ADVENT_DOORS ? 'open' : 'after', day };
};

// ADVENT_DEV_DATE (YYYY-MM-DD) fakes "today" for local QA only, never in production; invalid values are ignored.
const resolveNow = () => {
  const fake = process.env.NODE_ENV !== 'production' && /^\d{4}-\d{2}-\d{2}$/.test(process.env.ADVENT_DEV_DATE || '')
    ? new Date(`${process.env.ADVENT_DEV_DATE}T12:00:00+07:00`)
    : null;
  return fake && !Number.isNaN(fake.getTime()) ? fake : new Date();
};

const toState = (user, calendar) => {
  const stored = user?.christmasAdvent;
  const doors = stored?.year === calendar.year ? (stored.doors || []) : [];
  return {
    success: true,
    year: calendar.year,
    season: calendar.season,
    day: calendar.season === 'before' ? null : calendar.day,
    doorCount: ADVENT_DOORS,
    effectDoors: ADVENT_EFFECT_DOORS,
    doors: doors.map(({ day, tier, coins, pick }) => ({ day, tier, coins, pick })),
    openedCount: doors.length,
    effectUnlocked: (user?.ownedCursorEffects || []).includes(CHRISTMAS_EFFECT_ID),
  };
};

const USER_FIELDS = 'christmasAdvent coin ownedCursorEffects';

/**
 * Current Advent calendar state for a user.
 * @param {string} userId
 * @param {Date} [now]
 * @returns {Promise<Object>}
 */
const getAdventState = async (userId, now = resolveNow()) => {
  const user = await User.findById(userId).select(USER_FIELDS).lean();
  if (!user) {
    throw createAdventError('User not found', 404);
  }
  return toState(user, adventCalendarDay(now));
};

const toOpened = (user, calendar, door, extra) => ({
  ...toState(user, calendar),
  door: { day: door.day, tier: door.tier, coins: door.coins, pick: door.pick },
  alreadyOpened: extra.alreadyOpened,
  coinBalance: user.coin,
  newlyUnlocked: extra.newlyUnlocked,
});

const readOpenedToday = async (userId, calendar) => {
  const user = await User.findById(userId).select(USER_FIELDS).lean();
  if (!user) {
    throw createAdventError('User not found', 404);
  }
  const door = toState(user, calendar).doors.find((item) => item.day === calendar.day);
  if (!door) {
    throw createAdventError('Ô quà đang được mở, thử lại sau giây lát nhé', 409);
  }
  return toOpened(user, calendar, door, { alreadyOpened: true, newlyUnlocked: false });
};

/**
 * Open today's door. One door per user per Vietnam day, Dec 1..25 only;
 * calling again the same day returns the stored door.
 * @param {string} userId
 * @param {Date} [now]
 * @returns {Promise<Object>}
 */
const openAdventDoor = async (userId, now = resolveNow()) => {
  const calendar = adventCalendarDay(now);
  const { year, day } = calendar;
  if (calendar.season !== 'open') {
    throw createAdventError('Lịch Mùa Vọng chỉ mở từ ngày 1 đến 25/12');
  }

  const user = await User.findById(userId).select(USER_FIELDS).lean();
  if (!user) {
    throw createAdventError('User not found', 404);
  }
  if (user.christmasAdvent?.year === year && (user.christmasAdvent.doors || []).some((d) => d.day === day)) {
    return readOpenedToday(userId, calendar);
  }

  if (user.christmasAdvent?.year !== year) {
    await User.updateOne(
      { _id: userId, 'christmasAdvent.year': { $ne: year } },
      { $set: { christmasAdvent: { year, doors: [] } } },
    );
  }

  const rolled = FIXED_GIFTS[day] || pickAdventTier(Math.random());
  const door = {
    day,
    tier: rolled.tier,
    coins: rolled.coins,
    pick: Math.floor(Math.random() * 1000),
    openedAt: now,
  };

  // The doors.day condition is the daily lock: only one concurrent request can push today's door.
  const locked = await User.findOneAndUpdate(
    { _id: userId, 'christmasAdvent.year': year, 'christmasAdvent.doors.day': { $ne: day } },
    { $push: { 'christmasAdvent.doors': door } },
    { new: true, projection: { coin: 1, christmasAdvent: 1, ownedCursorEffects: 1 } },
  );
  if (!locked) {
    return readOpenedToday(userId, calendar);
  }

  let coinBalance = locked.coin;
  try {
    const coinChange = await coinLedgerService.applyCoinChange({
      userId,
      delta: door.coins,
      reason: 'christmas_advent',
      sourceType: 'christmas_advent',
      sourceId: `${year}-12-${String(day).padStart(2, '0')}`,
      note: `Lịch Mùa Vọng: ô số ${day} (${rolled.name})`,
      metadata: { tier: door.tier, day, year },
    });
    coinBalance = coinChange.balanceAfter;
  } catch (error) {
    // No rollback: applyCoinChange credits the coins before writing its ledger row, so undoing the door
    // after a ledger failure would let every retry pay again. Worst case the door stays open unpaid.
    console.error('[christmasAdvent] coin credit failed', { userId: String(userId), year, day, message: error.message });
    throw error;
  }

  let newlyUnlocked = false;
  let ownedCursorEffects = locked.ownedCursorEffects;
  if (locked.christmasAdvent.doors.length >= ADVENT_EFFECT_DOORS) {
    const effect = await CursorEffect.findOne({ effectId: CHRISTMAS_EFFECT_ID, isActive: true }).lean();
    if (effect) {
      const result = await User.updateOne(
        { _id: userId },
        { $addToSet: { ownedCursorEffects: CHRISTMAS_EFFECT_ID } },
      );
      newlyUnlocked = result.modifiedCount > 0;
      ownedCursorEffects = [...(ownedCursorEffects || []), CHRISTMAS_EFFECT_ID];
    }
  }

  return toOpened(
    { ...locked.toObject(), coin: coinBalance, ownedCursorEffects },
    calendar,
    door,
    { alreadyOpened: false, newlyUnlocked },
  );
};

module.exports = {
  ADVENT_TIERS,
  EVE_GIFT,
  CHRISTMAS_GIFT,
  ADVENT_DOORS,
  ADVENT_EFFECT_DOORS,
  CHRISTMAS_EFFECT_ID,
  pickAdventTier,
  adventCalendarDay,
  resolveNow,
  getAdventState,
  openAdventDoor,
};
