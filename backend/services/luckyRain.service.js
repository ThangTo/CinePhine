const moment = require('moment-timezone');
const User = require('../models/user.model');
const adminService = require('./admin.service');
const coinLedgerService = require('./coinLedger.service');
const premiumService = require('./premium.service');
const { isGoatReady } = require('./goatGift.service');

const RAIN_TIMEZONE = 'Asia/Ho_Chi_Minh';
const NEED_SECONDS = 10 * 60;
// The page reports every minute; a longer gap means it was hidden or closed and does not count.
const MAX_PING_GAP_SECONDS = 90;
const MIN_PLAY_SECONDS = 8;
const BAG_COUNT = 24;
const DAILY_CAP = 25;
// Percent of days that hold a gift bag, split evenly between the gifts.
const GIFT_CHANCE = 4;
const GIFT_TIERS = ['qua', 'premium'];
const PREMIUM_GIFT_DAYS = 1;
const GIFT_EFFECT_ID = 'sakura';
// Claiming on this many days, in a row or not, unlocks the season's own effect.
const EFFECT_DAYS = 7;
const TET_EFFECT_ID = 'loc-xuan';

// Tier names must match BAGS in frontend/src/components/common/LuckyRain.jsx.
// About 0.9 coins per bag, so a usual catch of 11 bags is worth about 10 coins.
const BAG_TIERS = [
  { tier: 'chuc', chance: 45, coins: 0 },
  { tier: 'do', chance: 40, coins: 1 },
  { tier: 'vien', chance: 10, coins: 2 },
  { tier: 'vang', chance: 4, coins: 5 },
  { tier: 'rong', chance: 1, coins: 10 },
];
const COINS = Object.fromEntries(BAG_TIERS.map(({ tier, coins }) => [tier, coins]));

const createRainError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const pickTier = (random) => {
  let left = random * 100;
  return (BAG_TIERS.find((item) => (left -= item.chance) < 0) || BAG_TIERS[0]).tier;
};

/** Draw the day's bags; rarely one of them holds the gift. */
const drawBags = (random = Math.random) => {
  const giftAt = random() * 100 < GIFT_CHANCE ? Math.floor(random() * BAG_COUNT) : -1;
  const gift = GIFT_TIERS[Math.floor(random() * GIFT_TIERS.length)];
  return Array.from({ length: BAG_COUNT }, (_, index) => (index === giftAt ? gift : pickTier(random())));
};

// LUCKY_RAIN_DEV_SECONDS turns the rain on without the Tết theme and shortens the wait.
// For local QA only: production ignores it.
const devSeconds = () => (process.env.NODE_ENV !== 'production' && Number(process.env.LUCKY_RAIN_DEV_SECONDS)) || 0;
const needSeconds = () => devSeconds() || NEED_SECONDS;
const isEnabled = async () => devSeconds() > 0 || (await adminService.getTheme()) === 'tet';
const dayKey = (now) => moment(now).tz(RAIN_TIMEZONE).format('YYYY-MM-DD');

const readUser = async (userId) => {
  const user = await User.findById(userId).select('luckyRain luckyRainDays ownedCursorEffects coin role premiumExpiresAt').lean();
  if (!user) throw createRainError('User not found', 404);
  return user;
};

const toProgress = (user) => ({ days: Math.min(user.luckyRainDays || 0, EFFECT_DAYS), needDays: EFFECT_DAYS });

const toState = (rain, user, now) => ({
  success: true,
  enabled: true,
  seconds: rain.seconds,
  need: needSeconds(),
  ready: rain.seconds >= needSeconds() && !rain.claimedAt,
  claimed: Boolean(rain.claimedAt),
  ...toProgress(user),
  effectOwned: (user.ownedCursorEffects || []).includes(TET_EFFECT_ID),
  goatReady: isGoatReady(user, now),
});

/**
 * Count visible time on the site. The server clock decides how much a ping is worth,
 * and the lastPing condition lets only one of several tabs count the same minute.
 * @param {string} userId
 * @param {Date} [now]
 * @returns {Promise<Object>}
 */
const pingLuckyRain = async (userId, now = new Date()) => {
  if (!(await isEnabled())) return { success: true, enabled: false };
  const user = await readUser(userId);
  const { luckyRain: rain } = user;
  const today = dayKey(now);

  if (rain?.dateKey !== today) {
    const fresh = { dateKey: today, seconds: 0, lastPing: now, bags: [], startedAt: null, claimedAt: null, coins: 0, caught: 0, gift: null };
    await User.findOneAndUpdate({ _id: userId, 'luckyRain.dateKey': { $ne: today } }, { $set: { luckyRain: fresh } });
    return toState(fresh, user, now);
  }
  if (rain.claimedAt || rain.seconds >= needSeconds()) return toState(rain, user, now);

  const gap = Math.floor((now - new Date(rain.lastPing)) / 1000);
  if (gap <= 0) return toState(rain, user, now);
  const add = gap <= MAX_PING_GAP_SECONDS ? gap : 0;
  await User.findOneAndUpdate(
    { _id: userId, 'luckyRain.dateKey': today, 'luckyRain.lastPing': rain.lastPing },
    { $set: { 'luckyRain.lastPing': now }, $inc: { 'luckyRain.seconds': add } },
  );
  const latest = await readUser(userId);
  return toState(latest.luckyRain, latest, now);
};

/**
 * Start today's rain. Until it is claimed, calling again returns the same bags,
 * so a reload neither loses the turn nor draws better ones.
 * @param {string} userId
 * @param {Date} [now]
 * @returns {Promise<Object>}
 */
const startLuckyRain = async (userId, now = new Date()) => {
  if (!(await isEnabled())) throw createRainError('Mưa lì xì chỉ có trong mùa Tết');
  const today = dayKey(now);
  const { luckyRain: rain } = await readUser(userId);
  if (rain?.dateKey !== today || rain.seconds < needSeconds()) {
    throw createRainError('Bạn ở lại thêm chút nữa là có mưa lì xì nhé');
  }
  if (rain.claimedAt) throw createRainError('Hôm nay bạn đã giật lộc rồi, mai quay lại nhé', 409);
  if (!rain.startedAt) {
    await User.findOneAndUpdate(
      { _id: userId, 'luckyRain.dateKey': today, 'luckyRain.startedAt': null },
      { $set: { 'luckyRain.startedAt': now, 'luckyRain.bags': drawBags() } },
    );
  }
  return { success: true, bags: (await readUser(userId)).luckyRain.bags };
};

// An admin account has no Premium to extend, so its Premium bag holds the effect instead.
const findGift = (tiers, role) => {
  if (tiers.includes('premium') && role !== 'admin') return 'premium';
  return tiers.some((tier) => GIFT_TIERS.includes(tier)) ? GIFT_EFFECT_ID : null;
};

const toResult = (rain, user, premiumExpiresAt, newlyUnlocked = false) => ({
  success: true,
  coins: rain.coins,
  caught: rain.caught,
  gift: rain.gift || null,
  coinBalance: user.coin,
  ...toProgress(user),
  newlyUnlocked,
  ...(rain.gift === 'premium' ? { premiumExpiresAt } : {}),
});

/** Checked on every claim, so a day whose unlock failed is made up for by the next one. */
const unlockEffect = async (userId, days) => {
  if (!(days >= EFFECT_DAYS)) return false;
  try {
    const { modifiedCount } = await User.updateOne(
      { _id: userId, ownedCursorEffects: { $ne: TET_EFFECT_ID } },
      { $addToSet: { ownedCursorEffects: TET_EFFECT_ID } },
    );
    return modifiedCount > 0;
  } catch (error) {
    // The day's coins must still be paid.
    console.error('[luckyRain] effect unlock failed', { userId: String(userId), message: error.message });
    return false;
  }
};

/**
 * Pay for the caught bags, once per day. The client only names bags; their worth is stored here.
 * @param {string} userId
 * @param {number[]} caught bag indexes
 * @param {Date} [now]
 * @returns {Promise<Object>}
 */
const claimLuckyRain = async (userId, caught, now = new Date()) => {
  const user = await readUser(userId);
  const { luckyRain: rain, role, premiumExpiresAt } = user;
  if (!rain?.startedAt) throw createRainError('Chưa có cơn mưa lì xì nào');
  if (rain.claimedAt) return toResult(rain, user, premiumExpiresAt);
  if (now - new Date(rain.startedAt) < MIN_PLAY_SECONDS * 1000) throw createRainError('Mưa lì xì chưa tạnh');

  const tiers = [...new Set(Array.isArray(caught) ? caught : [])]
    .filter((index) => Number.isInteger(index) && index >= 0 && index < rain.bags.length)
    .map((index) => rain.bags[index]);
  const result = {
    coins: Math.min(DAILY_CAP, tiers.reduce((sum, tier) => sum + (COINS[tier] || 0), 0)),
    caught: tiers.length,
    gift: findGift(tiers, role),
  };

  // The claimedAt condition is the daily lock: only one concurrent request can be paid.
  const locked = await User.findOneAndUpdate(
    { _id: userId, 'luckyRain.dateKey': rain.dateKey, 'luckyRain.claimedAt': null },
    {
      $set: {
        'luckyRain.claimedAt': now,
        'luckyRain.coins': result.coins,
        'luckyRain.caught': result.caught,
        'luckyRain.gift': result.gift,
      },
      $inc: { luckyRainDays: 1 },
      ...(result.gift === GIFT_EFFECT_ID ? { $addToSet: { ownedCursorEffects: result.gift } } : {}),
    },
    { new: true, projection: { coin: 1, luckyRainDays: 1 } },
  );
  if (!locked) {
    const latest = await readUser(userId);
    return toResult(latest.luckyRain, latest, latest.premiumExpiresAt);
  }
  try {
    const newlyUnlocked = await unlockEffect(userId, locked.luckyRainDays);
    const premiumUntil = result.gift === 'premium'
      ? await premiumService.grantPremiumDays(userId, PREMIUM_GIFT_DAYS, now)
      : undefined;
    if (!result.coins) return toResult(result, locked, premiumUntil, newlyUnlocked);
    const { balanceAfter } = await coinLedgerService.applyCoinChange({
      userId,
      delta: result.coins,
      reason: 'lucky_rain',
      sourceType: 'lucky_rain',
      sourceId: rain.dateKey,
      note: `Mưa lì xì: bắt được ${result.caught} bao`,
      metadata: { dateKey: rain.dateKey, caught: result.caught, gift: result.gift },
    });
    return toResult(result, { coin: balanceAfter, luckyRainDays: locked.luckyRainDays }, premiumUntil, newlyUnlocked);
  } catch (error) {
    // No rollback: applyCoinChange credits before writing its ledger row, so reopening the turn could pay twice.
    console.error('[luckyRain] payout failed', { userId: String(userId), dateKey: rain.dateKey, message: error.message });
    throw error;
  }
};

module.exports = {
  BAG_TIERS,
  BAG_COUNT,
  DAILY_CAP,
  NEED_SECONDS,
  drawBags,
  pingLuckyRain,
  startLuckyRain,
  claimLuckyRain,
};
