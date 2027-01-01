const User = require('../models/user.model');

// Keepsake of Tết Đinh Mùi: given from the first to the seventh day of that year (Vietnam time), never again.
const GOAT_EFFECT_ID = 'de-vang';
const OPENS = Date.parse('2027-02-06T00:00:00+07:00');
const CLOSES = Date.parse('2027-02-13T00:00:00+07:00');

const isOpen = (now) => now >= OPENS && now < CLOSES;

/** Whether the lucky envelope holds the goat for this user right now. */
const isGoatReady = (user, now) => isOpen(now) && !(user.ownedCursorEffects || []).includes(GOAT_EFFECT_ID);

/**
 * Give the goat; asking again is harmless.
 * @param {string} userId
 * @param {Date} [now]
 * @returns {Promise<{success: boolean, newlyUnlocked: boolean}>}
 */
const claimGoat = async (userId, now = new Date()) => {
  if (!isOpen(now)) {
    const error = new Error('Dê Vàng chỉ ghé chơi từ mùng 1 đến mùng 7 Tết Đinh Mùi');
    error.statusCode = 400;
    throw error;
  }
  const { modifiedCount } = await User.updateOne(
    { _id: userId, ownedCursorEffects: { $ne: GOAT_EFFECT_ID } },
    { $addToSet: { ownedCursorEffects: GOAT_EFFECT_ID } },
  );
  return { success: true, newlyUnlocked: modifiedCount > 0 };
};

module.exports = { isGoatReady, claimGoat };
