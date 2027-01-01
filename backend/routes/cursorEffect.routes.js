const express = require('express');
const router = express.Router();
const cursorEffectService = require('../services/cursorEffect.service');
const halloweenFortuneService = require('../services/halloweenFortune.service');
const christmasAdventService = require('../services/christmasAdvent.service');
const luckyRainService = require('../services/luckyRain.service');
const { claimGoat } = require('../services/goatGift.service');
const authMiddleware = require('../middleware/auth.middleware');

const getUserId = (req) => {
  if (req.user && req.user._id) return req.user._id;
  throw new Error('User ID required');
};

// GET /api/v1/cursor-effects — Danh sách hiệu ứng kèm trạng thái (cần auth)
router.get('/', authMiddleware, async (req, res) => {
  try {
    const userId = getUserId(req);
    const effects = await cursorEffectService.getEffectsWithOwnership(userId);
    res.status(200).json({ data: effects });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
});

// POST /api/v1/cursor-effects/purchase — Mua hiệu ứng bằng coin
router.post('/purchase', authMiddleware, async (req, res) => {
  try {
    const userId = getUserId(req);
    const { effectId } = req.body;
    if (!effectId) return res.status(400).json({ message: 'effectId là bắt buộc' });

    const result = await cursorEffectService.purchaseEffect(userId, effectId);
    res.status(200).json({ success: true, ...result });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
});

// POST /api/v1/cursor-effects/equip — Trang bị hiệu ứng
router.post('/equip', authMiddleware, async (req, res) => {
  try {
    const userId = getUserId(req);
    const { effectId } = req.body;
    if (!effectId) return res.status(400).json({ message: 'effectId là bắt buộc' });

    const result = await cursorEffectService.equipEffect(userId, effectId);
    res.status(200).json({ success: true, ...result });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
});

// POST /api/v1/cursor-effects/halloween-hunt/claim — Nhận hiệu ứng khi tìm đủ bí ngô ẩn
router.post('/halloween-hunt/claim', authMiddleware, async (req, res) => {
  try {
    const userId = getUserId(req);
    const result = await cursorEffectService.claimHalloweenHunt(userId, req.body?.spots);
    res.status(200).json({ success: true, ...result });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
});

// POST /api/v1/cursor-effects/halloween-fortune — Bốc Kẹo Tiên Tri (1 lần/ngày, có thưởng xu)
// ponytail: lives with the Halloween hunt route, move to its own router if more event endpoints appear.
router.post('/halloween-fortune', authMiddleware, async (req, res) => {
  try {
    const userId = getUserId(req);
    const result = await halloweenFortuneService.drawHalloweenFortune(userId);
    res.status(200).json({ success: true, ...result });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
});

// GET /api/v1/cursor-effects/christmas-advent — Trạng thái Lịch Mùa Vọng
router.get('/christmas-advent', authMiddleware, async (req, res) => {
  try {
    const userId = getUserId(req);
    res.status(200).json(await christmasAdventService.getAdventState(userId));
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
});

// POST /api/v1/cursor-effects/christmas-advent/open — Mở ô quà hôm nay (1 ô/ngày, 1-25/12)
router.post('/christmas-advent/open', authMiddleware, async (req, res) => {
  try {
    const userId = getUserId(req);
    res.status(200).json(await christmasAdventService.openAdventDoor(userId));
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
});

// Mưa lì xì Tết: ping đếm thời gian ở lại, start phát bao, claim cộng xu (1 lần/ngày)
const luckyRainRoute = (path, run) =>
  router.post(`/lucky-rain/${path}`, authMiddleware, async (req, res) => {
    try {
      res.status(200).json(await run(getUserId(req), req.body));
    } catch (error) {
      res.status(error.statusCode || 500).json({ message: error.message });
    }
  });
luckyRainRoute('ping', (userId) => luckyRainService.pingLuckyRain(userId));
luckyRainRoute('start', (userId) => luckyRainService.startLuckyRain(userId));
luckyRainRoute('claim', (userId, body) => luckyRainService.claimLuckyRain(userId, body?.caught));
// Quà Dê Vàng: mùng 1 đến mùng 7 Tết Đinh Mùi 2027
luckyRainRoute('goat', (userId) => claimGoat(userId));

module.exports = router;
