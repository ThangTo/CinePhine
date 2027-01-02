// Tools about the user's own account. They call the services behind the account pages, so the same rules apply.
// Besides `result` a handler may return:
//   say      the sentence that answers the user, so the LLM need not write one
//   account  fields of the user that changed, for the page to show
//   confirm  something that costs coins: the page asks first and does it itself
const { fold, findMovie, fn, movieRef, NOT_FOUND } = require('./movieTools');
const { howToGet } = require('./siteKnowledge');

const ABOUT = ['COINS', 'STREAK', 'QUESTS', 'NOTIFICATIONS', 'EFFECTS', 'PREMIUM'];

const TOOLS = [
  fn(
    'get_my_account',
    'Xem số liệu hiện tại của CHÍNH người dùng (cần đăng nhập): số xu, chuỗi xem, nhiệm vụ hôm nay và tuần này, thông báo chưa đọc, hiệu ứng đang có, hạn Premium. Quy định chung của web đã có trong phần CINEPHINE, không cần gọi.',
    { about: { type: 'string', enum: ABOUT } },
    ['about'],
  ),
];

// These change the account, so only an assistant whose page can show the change gets them.
const ACCOUNT_TOOLS = [
  fn(
    'set_cursor_effect',
    'Đổi hoặc tắt hiệu ứng con trỏ chuột. Chưa có hiệu ứng đó thì công cụ tự hỏi mua hoặc nói cách nhận.',
    { effect: { type: 'string', description: 'Mã hiệu ứng trong ngoặc vuông ở phần CINEPHINE, hoặc tên người dùng nói. Tắt hiệu ứng = "none"' } },
    ['effect'],
  ),
  fn('claim_quest_rewards', 'Nhận hết xu của các nhiệm vụ đã làm xong.'),
  fn('mark_notifications_read', 'Đánh dấu đã đọc tất cả thông báo.'),
  fn('rate_movie', 'Chấm sao một phim. Chỉ gọi khi người dùng nói rõ số sao.',
    { ...movieRef, stars: { type: 'integer', description: '1 đến 5' } }, ['stars']),
  fn('remove_from_watchlist', 'Bỏ một phim khỏi danh sách xem sau.', movieRef),
];

const SCORE_PER_STAR = 2; // the site stores 2, 4, 6, 8 or 10 for its five faces

const readCoins = async (userId, { models }) => (await models.User.findById(userId).select('coin').lean())?.coin || 0;

const readers = {
  COINS: async (userId, deps) => ({ coins: await readCoins(userId, deps) }),
  async STREAK(userId, { watchStreakService }) {
    const { currentStreak, longestStreak, todayProgress, isActiveToday, rewards } = (await watchStreakService.getStreak(userId)) || {};
    return { currentStreak, longestStreak, minutesToday: todayProgress, countedToday: isActiveToday, rewards };
  },
  async QUESTS(userId, { questService }) {
    const { daily, weekly } = await questService.getUserQuestProgress(userId);
    const brief = ({ quests, completionBonusCoins }) => ({ bonusCoins: completionBonusCoins,
      quests: quests.map((q) => ({ title: q.title, coins: q.rewardCoins, done: q.isCompleted, claimed: q.isClaimed,
        progress: q.targetMetric === 'watch_seconds' ? Math.floor(q.currentValue / 60) + '/' + Math.round(q.targetValue / 60) + ' phút' : q.currentValue + '/' + q.targetValue })) });
    return { daily: brief(daily), weekly: brief(weekly) };
  },
  async NOTIFICATIONS(userId, { notificationService }) {
    const [unread, latest] = await Promise.all([notificationService.getUnreadCount(userId), notificationService.getUnreadNotifications(userId, { limit: 3 })]);
    return { unread, latest: latest.map(({ title, message }) => ({ title, message: String(message || '').slice(0, 160) })) };
  },
  async EFFECTS(userId, { cursorEffectService }) {
    const effects = await cursorEffectService.getEffectsWithOwnership(userId);
    return { effects: effects.map((e) => ({ name: e.nameVi, owned: e.isOwned, inUse: e.isEquipped })) };
  },
  async PREMIUM(userId, { models }) {
    const user = await models.User.findById(userId).select('role premiumPlan premiumExpiresAt').lean();
    return { active: require('../premium.service').isPremiumActive(user), plan: user?.premiumPlan, until: user?.premiumExpiresAt };
  },
};

function findEffect(effects, text) {
  const wanted = fold(text);
  return effects.find((e) => e.effectId === wanted)
    || effects.find((e) => [e.nameVi, e.name].some((name) => name && wanted && (fold(name).includes(wanted) || wanted.includes(fold(name)))));
}

const handlers = {
  async get_my_account({ about }, deps, userId) {
    const read = ABOUT.includes(about) && readers[about];
    return { result: read ? await read(userId, deps) : { error: 'invalid_about' } };
  },

  async set_cursor_effect({ effect: wanted }, deps, userId) {
    const { cursorEffectService } = deps;
    const effects = await cursorEffectService.getEffectsWithOwnership(userId);
    const effect = findEffect(effects, wanted);
    if (!effect) return { result: { error: 'unknown_effect', effects: effects.map((e) => e.nameVi) } };
    if (effect.isOwned) {
      const { cursorEffectId } = await cursorEffectService.equipEffect(userId, effect.effectId);
      return { result: { ok: true }, account: { cursorEffectId },
        say: effect.effectId === 'none' ? 'Em đã tắt hiệu ứng con trỏ.' : 'Em đã đổi con trỏ sang ' + effect.nameVi + '.' };
    }
    if (!effect.canBuy) {
      return { result: { ok: false }, say: 'Bạn chưa có hiệu ứng ' + effect.nameVi + ', hiệu ứng này là '
        + howToGet(effect, cursorEffectService.EFFECT_SOURCES || {}) + '.' };
    }
    const coins = await readCoins(userId, deps);
    const price = 'Hiệu ứng ' + effect.nameVi + ' giá ' + effect.price + ' xu, bạn đang có ' + coins + ' xu';
    if (coins < effect.price) return { result: { ok: false }, say: price + ' nên chưa đủ để mua.' };
    const question = price + '. Bạn có muốn mua không?';
    return { result: { ok: false }, confirm: { kind: 'BUY_EFFECT', effectId: effect.effectId, question }, say: question };
  },

  async claim_quest_rewards(args, { questService }, userId) {
    let coins = 0, coin;
    const take = ({ coinsAwarded = 0, newBalance }) => {
      coins += coinsAwarded;
      coin = newBalance ?? coin;
    };
    const ready = async () => Object.entries(await questService.getUserQuestProgress(userId)).filter(([, group]) => group?.quests);
    // One at a time: each claim changes the same balance.
    for (const [, { quests }] of await ready()) {
      for (const { questId } of quests.filter((q) => q.canClaim)) take(await questService.claimReward(userId, questId));
    }
    for (const [type, { canClaimCompletionBonus }] of await ready()) {
      if (canClaimCompletionBonus) take(await questService.claimCompletionBonus(userId, type));
    }
    return coins ? { result: { ok: true }, account: { coin }, say: 'Em đã nhận cho bạn ' + coins + ' xu.' }
      : { result: { ok: false }, say: 'Bạn chưa có nhiệm vụ nào xong để nhận thưởng.' };
  },

  async mark_notifications_read(args, { notificationService }, userId) {
    const { modifiedCount } = await notificationService.markAllAsRead(userId);
    return { result: { ok: true }, account: {},
      say: modifiedCount ? 'Em đã đánh dấu đã đọc ' + modifiedCount + ' thông báo.' : 'Bạn không có thông báo nào chưa đọc.' };
  },

  async rate_movie({ stars, ...film }, { movieService, questService }, userId) {
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) return { result: { error: 'invalid_stars', message: 'Số sao từ 1 đến 5.' } };
    const movie = await findMovie(film, movieService);
    if (!movie) return NOT_FOUND;
    await movieService.rateMovie(String(movie.id), userId, stars * SCORE_PER_STAR);
    // Same side effect as POST /movies/:id/rate.
    questService.checkAndUpdateProgress(userId, { type: 'rating' }).catch(() => {});
    return { result: { ok: true }, account: {}, say: 'Em đã chấm ' + stars + ' sao cho phim ' + movie.title + '.' };
  },

  async remove_from_watchlist(film, { movieService, models }, userId) {
    const movie = await findMovie(film, movieService);
    if (!movie) return NOT_FOUND;
    const { deletedCount } = await models.UserWatchlist.deleteOne({ userId, movieId: String(movie.id) });
    if (deletedCount) await movieService.invalidateForYou?.(userId);
    return { result: { ok: deletedCount > 0 }, account: {},
      say: deletedCount ? 'Em đã bỏ phim ' + movie.title + ' khỏi danh sách xem sau.' : 'Phim ' + movie.title + ' không có trong danh sách xem sau.' };
  },
};

module.exports = { TOOLS, ACCOUNT_TOOLS, handlers };
