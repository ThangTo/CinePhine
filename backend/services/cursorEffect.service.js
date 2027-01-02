const CursorEffect = require('../models/cursorEffect.model');
const User = require('../models/user.model');
const { isPremiumActive } = require('./premium.service');
const coinLedgerService = require('./coinLedger.service');

// Must match HUNT_SPOTS / HUNT_TOTAL in frontend/src/components/common/HalloweenTreats.jsx
// (pumpkins pop up on random pages daily, any HALLOWEEN_HUNT_TOTAL different page keys win).
const HALLOWEEN_HUNT_SPOTS = ['home', 'genre', 'country', 'movie', 'type', 'cast', 'search', 'filter', 'premium', 'recharge'];
const HALLOWEEN_HUNT_TOTAL = 5;
const HALLOWEEN_EFFECT_ID = 'halloween';

// How each event effect is earned, in words for the assistants.
const EFFECT_SOURCES = {
  [HALLOWEEN_EFFECT_ID]: `tìm đủ ${HALLOWEEN_HUNT_TOTAL} bí ngô ẩn trên các trang khác nhau trong mùa Halloween`,
  christmas: 'mở 7 ô Lịch Mùa Vọng từ 1 đến 25 tháng 12',
  'loc-xuan': 'hứng Mưa Lì Xì đủ 7 ngày trong mùa Tết',
  'de-vang': 'quà từ mùng 1 đến mùng 7 Tết Đinh Mùi 2027',
};

const createCursorEffectError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

/**
 * Lấy danh sách tất cả hiệu ứng (public — không cần auth)
 * @returns {Promise<Array>}
 */
const getAllEffects = async () => {
  return CursorEffect.find({ isActive: true }).sort({ sortOrder: 1 }).lean();
};

// Production adds new effects to the list when it starts. A local run must not write to the shared
// database, so there they are only shown, not stored.
const withUnreleased = (stored) => {
  if (process.env.NODE_ENV === 'production') return stored;
  const known = new Set(stored.map(({ effectId }) => effectId));
  return [...stored, ...SEED_EFFECTS.filter(({ effectId }) => !known.has(effectId))];
};

/**
 * Lấy danh sách hiệu ứng kèm trạng thái owned của user
 * @param {string} userId
 * @returns {Promise<Array>}
 */
const getEffectsWithOwnership = async (userId) => {
  const [stored, user] = await Promise.all([
    CursorEffect.find({ isActive: true }).sort({ sortOrder: 1 }).lean(),
    userId ? User.findById(userId) : null,
  ]);
  const effects = withUnreleased(stored);

  await syncUserCursorEffectAccess(user, { effects });

  const isPremium = user ? isPremiumActive(user) : false;

  return effects.map((effect) => {
    const isOwned = checkOwnership(effect, user, isPremium);
    const isEquipped = Boolean(user && isOwned && user.cursorEffectId === effect.effectId);

    return {
      ...effect,
      isOwned,
      isEquipped,
      canEquip: isOwned,
      canBuy: !isOwned && canBuy(effect, user, isPremium),
    };
  });
};

/**
 * Kiểm tra user có sở hữu effect không
 */
const checkOwnership = (effect, user, isPremium) => {
  // Base: không hiệu ứng luôn owned
  if (effect.effectId === 'none') return true;
  if (!user) return false;

  // Premium users sở hữu mặc định các effect premium
  if (effect.unlockType === 'premium' && isPremium) return true;

  // Shop items: kiểm tra ownedEffectIds
  if (user.ownedCursorEffects && user.ownedCursorEffects.includes(effect.effectId)) {
    return true;
  }

  return false;
};

/**
 * Kiểm tra user có thể mua effect không
 */
const canBuy = (effect, user, isPremium) => {
  if (!user) return false;
  if (effect.effectId === 'none') return false;
  if (effect.unlockType === 'premium') return isPremium;
  if (effect.unlockType === 'event') return false; // event-based, không mua được
  return true;
};

/**
 * Đảm bảo effect đang trang bị vẫn hợp lệ với quyền hiện tại của user.
 * Premium hết hạn hoặc effect bị vô hiệu hóa thì trả về "none".
 * @param {Object|null} user
 * @param {Object} [options]
 * @param {Array<Object>} [options.effects]
 * @returns {Promise<Object|null>}
 */
const syncUserCursorEffectAccess = async (user, options = {}) => {
  if (!user) return null;

  const currentEffectId = user.cursorEffectId || 'none';
  if (currentEffectId === 'none') return user;

  const effect =
    options.effects?.find((item) => item.effectId === currentEffectId) ||
    (await CursorEffect.findOne({ effectId: currentEffectId, isActive: true }).lean());

  const isPremium = isPremiumActive(user);
  if (effect && checkOwnership(effect, user, isPremium)) {
    return user;
  }

  user.cursorEffectId = 'none';

  if (typeof user.save === 'function') {
    await user.save();
  } else if (user._id) {
    await User.updateOne({ _id: user._id }, { $set: { cursorEffectId: 'none' } });
  }

  return user;
};

/**
 * Mua hiệu ứng bằng coin
 * @param {string} userId
 * @param {string} effectId
 * @returns {Promise<Object>}
 */
const purchaseEffect = async (userId, effectId) => {
  const effect = await CursorEffect.findOne({ effectId, isActive: true }).lean();
  if (!effect) {
    throw createCursorEffectError('Hiệu ứng không tồn tại', 404);
  }

  const user = await User.findById(userId);
  if (!user) {
    throw createCursorEffectError('User not found', 404);
  }

  const isPremium = isPremiumActive(user);

  if (!canBuy(effect, user, isPremium)) {
    if (effect.unlockType === 'event') {
      throw createCursorEffectError(
        'Hiệu ứng này không thể mua. Hãy hoàn thành điều kiện sự kiện để mở khóa.',
        400
      );
    }
    throw createCursorEffectError('Bạn không thể mua hiệu ứng này', 400);
  }

  // Kiểm tra đã sở hữu chưa
  if (checkOwnership(effect, user, isPremium)) {
    throw createCursorEffectError('Bạn đã sở hữu hiệu ứng này', 409);
  }

  // Kiểm tra coin
  if (user.coin < effect.price) {
    throw createCursorEffectError(
      `Không đủ coin. Cần ${effect.price} coin, bạn có ${user.coin} coin`,
      400
    );
  }

  // Trừ coin và thêm vào owned
  const coinChange = await coinLedgerService.applyCoinChange({
    userId,
    delta: -effect.price,
    reason: 'cursor_purchase',
    sourceType: 'cursor_effect',
    sourceId: effect.effectId,
    note: `Mua hiệu ứng con trỏ ${effect.nameVi || effect.name}`,
    metadata: {
      effectId: effect.effectId,
      effectName: effect.nameVi || effect.name,
      price: effect.price,
    },
  });

  user.coin = coinChange.balanceAfter;
  user.ownedCursorEffects = user.ownedCursorEffects || [];
  user.ownedCursorEffects.push(effectId);
  await user.save();

  return {
    message: `Đã mua thành công hiệu ứng "${effect.nameVi}"`,
    remainingCoins: coinChange.balanceAfter,
    effectId,
  };
};

/**
 * Trang bị hiệu ứng cho user
 * @param {string} userId
 * @param {string} effectId
 * @returns {Promise<Object>}
 */
const equipEffect = async (userId, effectId) => {
  const effect = await CursorEffect.findOne({ effectId, isActive: true }).lean();
  if (!effect) {
    throw createCursorEffectError('Hiệu ứng không tồn tại', 404);
  }

  const user = await User.findById(userId);
  if (!user) {
    throw createCursorEffectError('User not found', 404);
  }

  const isPremium = isPremiumActive(user);

  if (!checkOwnership(effect, user, isPremium)) {
    throw createCursorEffectError('Bạn chưa sở hữu hiệu ứng này', 400);
  }

  user.cursorEffectId = effectId;
  await user.save();

  return {
    message: `Đã trang bị hiệu ứng "${effect.nameVi}"`,
    cursorEffectId: effectId,
  };
};

/**
 * Tặng hiệu ứng Halloween khi user tìm đủ bí ngô ẩn (gọi lại nhiều lần vẫn an toàn).
 * ponytail: tiến độ săn bí ngô do client gửi lên (lưu ở localStorage), sửa localStorage là nhận được.
 * Chấp nhận vì đây chỉ là phần thưởng trang trí; muốn chống gian thì ghi từng lượt tìm lên server.
 * @param {string} userId
 * @param {Array<string>} spots
 * @returns {Promise<Object>}
 */
const claimHalloweenHunt = async (userId, spots) => {
  const found = new Set(Array.isArray(spots) ? spots : []);
  if (HALLOWEEN_HUNT_SPOTS.filter((spot) => found.has(spot)).length < HALLOWEEN_HUNT_TOTAL) {
    throw createCursorEffectError('Bạn chưa tìm đủ bí ngô ẩn', 400);
  }

  const effect = await CursorEffect.findOne({ effectId: HALLOWEEN_EFFECT_ID, isActive: true }).lean();
  if (!effect) {
    throw createCursorEffectError('Hiệu ứng không tồn tại', 404);
  }

  const result = await User.updateOne(
    { _id: userId },
    { $addToSet: { ownedCursorEffects: HALLOWEEN_EFFECT_ID } }
  );
  if (!result.matchedCount) {
    throw createCursorEffectError('User not found', 404);
  }

  return {
    effectId: HALLOWEEN_EFFECT_ID,
    effectName: effect.nameVi,
    newlyUnlocked: result.modifiedCount > 0,
  };
};

const SEED_EFFECTS = [
  {
    effectId: 'none',
    name: 'No Effect',
    nameVi: 'Không hiệu ứng',
    description: 'Tắt hoàn toàn hiệu ứng con trỏ chuột',
    descriptionVi: 'Tắt hoàn toàn hiệu ứng con trỏ chuột',
    price: 0,
    requiredRole: 'user',
    unlockType: 'shop',
    sortOrder: 0,
  },
  {
    effectId: 'glitter',
    name: 'Glitter Trail',
    nameVi: 'Kim Tuyến Lấp Lánh',
    description: 'Hạt cát vàng/cam lấp lánh theo con trỏ chuột',
    descriptionVi: 'Hạt cát vàng/cam lấp lánh theo con trỏ chuột. Hiệu ứng độc quyền dành cho Premium.',
    price: 0,
    requiredRole: 'premium',
    unlockType: 'premium',
    sortOrder: 1,
  },
  {
    effectId: 'galaxy',
    name: 'Galaxy Trail',
    nameVi: 'Dải Ngân Hà',
    description: 'Hạt tím/xanh hồng với đuôi sao băng dài',
    descriptionVi: 'Hạt tím xanh dương pha chút hồng, vẽ ra những vệt sáng dài như đuôi sao băng vũ trụ.',
    price: 500,
    requiredRole: 'user',
    unlockType: 'shop',
    sortOrder: 10,
  },
  {
    effectId: 'firefly',
    name: 'Firefly Trail',
    nameVi: 'Đom Đóm Bay',
    description: 'Chấm xanh vàng nhỏ bay lên cao rồi tắt từ từ',
    descriptionVi: 'Những chấm xanh vàng nhỏ như đom đóm, bay nhẹ nhàng lên cao rồi tắt dần.',
    price: 300,
    requiredRole: 'user',
    unlockType: 'shop',
    sortOrder: 11,
  },
  {
    effectId: 'crystal',
    name: 'Snowflake',
    nameVi: 'Bông Tuyết',
    description: 'Bông tuyết 6 cánh với nhánh phụ phức tạp, phát sáng lạnh lung linh',
    descriptionVi: 'Bông tuyết 6 cánh chân thật với nhánh phụ tỏa sáng, xoay nhẹ nhàng theo con trỏ chuột.',
    price: 400,
    requiredRole: 'user',
    unlockType: 'shop',
    sortOrder: 12,
  },
  {
    effectId: 'sakura',
    name: 'Sakura Petals',
    nameVi: 'Cánh Hoa Anh Đào',
    description: 'Cánh hoa hồng rơi chậm lệch hướng',
    descriptionVi: 'Những cánh hoa anh đào hồng nhạt rơi chậm rãi theo con trỏ chuột.',
    price: 450,
    requiredRole: 'user',
    unlockType: 'shop',
    sortOrder: 13,
  },
  {
    effectId: HALLOWEEN_EFFECT_ID,
    name: 'Pumpkin Night',
    nameVi: 'Đêm Hội Bí Ngô',
    description: 'Tàn lửa cam tím, bí ngô phát sáng và dơi nhỏ theo con trỏ chuột',
    descriptionVi: 'Tàn lửa cam tím bay lên, bí ngô phát sáng nảy ra và những chú dơi nhỏ vỗ cánh theo con trỏ chuột.',
    price: 0,
    requiredRole: 'user',
    unlockType: 'event',
    unlockCondition: 'Find all 5 hidden pumpkins in the Halloween event',
    unlockConditionVi: 'Tìm đủ 5 bí ngô ẩn mùa Halloween',
    sortOrder: 20,
  },
  {
    effectId: 'christmas',
    name: 'Twinkling Snow',
    nameVi: 'Tuyết Lấp Lánh',
    description: 'Crystal snowflakes, golden twinkles and tiny gifts follow the cursor',
    descriptionVi: 'Bông tuyết pha lê, sao vàng lấp lánh và những hộp quà nhỏ bật ra theo từng cú lướt chuột.',
    price: 0,
    requiredRole: 'user',
    unlockType: 'event',
    unlockCondition: 'Open 7 doors of the Christmas Advent calendar',
    unlockConditionVi: 'Mở 7 ô Lịch Mùa Vọng mùa Giáng Sinh',
    sortOrder: 21,
  },
  {
    effectId: 'loc-xuan',
    name: 'Spring Fortune',
    nameVi: 'Lộc Xuân',
    description: 'Golden apricot petals, lucky coins and red envelopes follow the cursor; a click sets off fireworks',
    descriptionVi: 'Cánh mai vàng bay theo chuột, thỉnh thoảng rơi ra đồng xu và bao lì xì. Mỗi cú bấm nổ một chùm pháo hoa nhỏ.',
    price: 0,
    requiredRole: 'user',
    unlockType: 'event',
    unlockCondition: 'Catch the Tet lucky rain on 7 days',
    unlockConditionVi: 'Hứng mưa lì xì đủ 7 ngày mùa Tết',
    sortOrder: 22,
  },
  {
    effectId: 'de-vang',
    name: 'Golden Goat',
    nameVi: 'Dê Vàng Đinh Mùi',
    description: 'A little golden goat trots after the cursor, leaves golden hoofprints and naps when left alone',
    descriptionVi: 'Chú dê vàng lon ton chạy theo chuột, để lại dấu chân vàng. Bấm chuột thì dê nhảy lên rơi xu, để yên thì gặm cỏ rồi ngủ.',
    price: 0,
    requiredRole: 'user',
    unlockType: 'event',
    unlockCondition: 'Keepsake of Tet 2027, the Year of the Goat',
    unlockConditionVi: 'Kỷ niệm Tết Đinh Mùi 2027',
    sortOrder: 23,
  },
];

/**
 * Tạo seed data cho cursor effects
 * @returns {Promise<void>}
 */
const seedEffects = async () => {
  // Local runs may share the live database, so a new effect is only added there by production (or to an empty list).
  const upsert = process.env.NODE_ENV === 'production' || !(await CursorEffect.exists({}));
  await Promise.all(
    SEED_EFFECTS.map((e) =>
      CursorEffect.updateOne({ effectId: e.effectId }, { $set: e }, { upsert })
    )
  );
};

module.exports = {
  getAllEffects,
  getEffectsWithOwnership,
  purchaseEffect,
  equipEffect,
  claimHalloweenHunt,
  seedEffects,
  checkOwnership,
  syncUserCursorEffectAccess,
  EFFECT_SOURCES,
};
