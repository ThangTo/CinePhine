const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSiteKnowledge } = require('./siteKnowledge');
const { executeTool } = require('./tools');

const EFFECTS = [
  { effectId: 'none', nameVi: 'Không hiệu ứng', unlockType: 'shop', price: 0 },
  { effectId: 'sakura', name: 'Sakura', nameVi: 'Cánh Hoa Anh Đào', unlockType: 'shop', price: 450 },
  { effectId: 'glitter', name: 'Glitter', nameVi: 'Kim Tuyến Lấp Lánh', unlockType: 'premium', price: 0 },
  { effectId: 'halloween', name: 'Halloween', nameVi: 'Đêm Hội Bí Ngô', unlockType: 'event', price: 0 },
];
const SHOP = { sakura: { canBuy: true }, halloween: {}, glitter: {} };
const world = (overrides = {}) => {
  const did = [];
  const quest = (questId, extra) => ({ questId, title: 'Việc ' + questId, currentValue: 1, targetValue: 1, rewardCoins: 20, ...extra });
  const group = (quests, extra) => ({ quests, total: quests.length, completed: 0, completionBonusCoins: 30, canClaimCompletionBonus: false, ...extra });
  return { did, deps: {
    cursorEffectService: {
      getEffectsWithOwnership: async () => EFFECTS.map((e) => ({ ...e, isOwned: e.effectId === 'none', isEquipped: false, canBuy: false, ...SHOP[e.effectId], ...overrides[e.effectId] })),
      equipEffect: async (userId, effectId) => { did.push(['equip', userId, effectId]); return { cursorEffectId: effectId }; },
      EFFECT_SOURCES: { halloween: 'tìm đủ 5 bí ngô' },
    },
    questService: {
      getUserQuestProgress: async () => ({ daily: group([quest('q1', { canClaim: true }), quest('q2')], overrides.daily), weekly: group([]) }),
      claimReward: async (userId, questId) => { did.push(['claim', questId]); return { coinsAwarded: 20, newBalance: 120 }; },
      claimCompletionBonus: async (userId, type) => { did.push(['bonus', type]); return { coinsAwarded: 30, newBalance: 150 }; },
      checkAndUpdateProgress: async (userId, event) => { did.push(['quest', event.type]); },
    },
    watchStreakService: { getStreak: async () => ({ currentStreak: 3, longestStreak: 9, todayProgress: 4, rewards: [{ days: 7, coins: 50, claimed: false }] }) },
    notificationService: { getUnreadCount: async () => 2, getUnreadNotifications: async () => [{ title: 'Phim mới', message: 'Có tập 5' }],
      markAllAsRead: async () => { did.push(['read']); return { modifiedCount: 2 }; } },
    movieService: { getById: async (id) => ({ id, title: 'Mai' }), rateMovie: async (...args) => { did.push(['rate', ...args]); return { rating: args[2] }; }, search: async () => ({ data: [] }) },
    models: {
      User: { findById: () => ({ select: () => ({ lean: async () => ({ coin: overrides.coins ?? 100, role: 'user' }) }) }) },
      UserWatchlist: { deleteOne: async (where) => { did.push(['unlist', where.movieId]); return { deletedCount: 1 }; } },
    },
  } };
};
const use = (name, args, { deps }, userId = 'u1') => executeTool(name, args, { deps, userId });

test('the assistants know the rules of the site from the values the site itself uses', () => {
  const text = buildSiteKnowledge({ rewards: [{ days: 7, coins: 50 }], minSeconds: 600, effects: EFFECTS, plans: [{ label: 'Tuần', days: 7, coins: 30 }],
    sources: { halloween: 'tìm đủ 5 bí ngô' } });
  assert.match(text, /7 ngày: 50 xu/);
  assert.match(text, /10 phút/);
  assert.match(text, /Cánh Hoa Anh Đào[^;]*450 xu/);
  assert.match(text, /Đêm Hội Bí Ngô[^;]*tìm đủ 5 bí ngô/);
  assert.match(text, /Tuần[^;]*30 xu/);
});

test('account questions are answered from the services the pages use, and need a login', async () => {
  const w = world();
  const ask = async (about) => JSON.stringify((await use('get_my_account', { about }, w)).result);
  assert.match(await ask('COINS'), /100/);
  assert.match(await ask('STREAK'), /"currentStreak":3/);
  assert.match(await ask('QUESTS'), /Việc q1/);
  assert.match(await ask('NOTIFICATIONS'), /Có tập 5/);
  assert.match(await ask('EFFECTS'), /Cánh Hoa Anh Đào/);
  for (const name of ['get_my_account', 'set_cursor_effect', 'claim_quest_rewards', 'mark_notifications_read', 'rate_movie', 'remove_from_watchlist']) {
    assert.equal((await use(name, { about: 'COINS' }, w, null)).result.error, 'login_required', name);
  }
  assert.deepEqual(w.did, []);
});

test('a cursor effect is put on when owned, offered when it is for sale, and explained when it is neither', async () => {
  const owned = world({ halloween: { isOwned: true } });
  const on = await use('set_cursor_effect', { effect: 'Halloween' }, owned);
  assert.deepEqual(owned.did, [['equip', 'u1', 'halloween']]);
  assert.deepEqual(on.account, { cursorEffectId: 'halloween' });
  assert.match(on.say, /Đêm Hội Bí Ngô/);

  const w = world();
  assert.match((await use('set_cursor_effect', { effect: 'bí ngô' }, w)).say, /tìm đủ 5 bí ngô/);
  const offer = await use('set_cursor_effect', { effect: 'hoa anh đào' }, world({ coins: 500 }));
  assert.deepEqual(offer.confirm, { kind: 'BUY_EFFECT', effectId: 'sakura', question: offer.say });
  assert.match(offer.say, /450 xu.*500 xu.*\?$/);
  assert.match((await use('set_cursor_effect', { effect: 'kim tuyến' }, w)).say, /Premium/);
  assert.equal((await use('set_cursor_effect', { effect: 'khủng long' }, w)).result.error, 'unknown_effect');
  assert.deepEqual(w.did, []);

  const off = world();
  await use('set_cursor_effect', { effect: 'none' }, off);
  assert.deepEqual(off.did, [['equip', 'u1', 'none']]);
});

test('an effect that costs more than the user has is not offered', async () => {
  const out = await use('set_cursor_effect', { effect: 'hoa anh đào' }, world({ coins: 100 }));
  assert.equal(out.confirm, undefined);
  assert.match(out.say, /chưa đủ/);
});

test('finished quests are claimed together, and the bonus once it is open', async () => {
  const w = world();
  const out = await use('claim_quest_rewards', {}, w);
  assert.deepEqual(w.did, [['claim', 'q1']]);
  assert.deepEqual(out.account, { coin: 120 });
  assert.match(out.say, /20 xu/);
  const none = world({ daily: { quests: [] } });
  assert.match((await use('claim_quest_rewards', {}, none)).say, /chưa có/i);
  const bonus = world({ daily: { quests: [], canClaimCompletionBonus: true } });
  assert.deepEqual((await use('claim_quest_rewards', {}, bonus)).account, { coin: 150 });
});

test('notifications, ratings and the watch later list', async () => {
  const w = world();
  assert.match((await use('mark_notifications_read', {}, w)).say, /2 thông báo/);
  assert.match((await use('rate_movie', { movie_id: 'm1', stars: 4 }, w)).say, /4 sao.*Mai/);
  assert.match((await use('remove_from_watchlist', { movie_id: 'm1' }, w)).say, /Mai/);
  assert.deepEqual(w.did, [['read'], ['rate', 'm1', 'u1', 8], ['quest', 'rating'], ['unlist', 'm1']]);
  assert.equal((await use('rate_movie', { movie_id: 'm1', stars: 9 }, w)).result.error, 'invalid_stars');
});
