// What both assistants know about the site. The numbers come from the services that apply them, so they cannot drift apart.
const FRESH_MS = 10 * 60 * 1000;

const BASICS = `CINEPHINE: nền tảng xem phim trực tuyến tiếng Việt.
Trang: Trang chủ (/), Chi tiết phim (/movie/:id), Xem phim (/watch/:id), Thể loại (/genre/:slug),
Quốc gia (/country/:slug), Tìm kiếm (/search), Lọc phim (/filter), Tài khoản (/account), Premium (/premium), Nạp xu (/recharge).
Tính năng: xem phim HD, tìm theo tên/thể loại/quốc gia/năm, yêu thích (icon trái tim), xem sau (icon bookmark),
đánh giá 1-5 sao và bình luận ở trang chi tiết, tự lưu tiến độ để xem tiếp (trang chủ hoặc tài khoản),
chuỗi ngày xem (streak), nhiệm vụ ngày/tuần, xu (coin), hiệu ứng con trỏ chuột, gói Premium (tuần/tháng/năm).
Đăng nhập bằng email/mật khẩu hoặc Google; cần đăng nhập để lưu yêu thích, đánh giá, bình luận.`;

function howToGet({ effectId, unlockType, price }, sources) {
  if (unlockType === 'premium') return 'dành cho Premium';
  if (unlockType === 'event') return 'quà sự kiện, không bán: ' + (sources[effectId] || 'nhận khi sự kiện diễn ra');
  return price + ' xu';
}

function buildSiteKnowledge({ rewards = [], minSeconds = 0, effects = [], plans = [], sources = {} } = {}) {
  const forSale = effects.filter(({ effectId }) => effectId !== 'none');
  return [
    BASICS,
    rewards.length && `Chuỗi xem: xem đủ ${Math.round(minSeconds / 60)} phút trong ngày thì ngày đó được tính, nghỉ một ngày là mất chuỗi. `
      + `Mốc thưởng: ${rewards.map(({ days, coins }) => `${days} ngày: ${coins} xu`).join(', ')}; mỗi mốc kèm một huy hiệu, xu chỉ nhận một lần.`,
    'Nhiệm vụ: làm xong thì bấm nhận xu, xong và nhận hết thì có thưởng thêm.',
    plans.length && `Gói Premium: ${plans.map(({ label, days, coins }) => `${label} (${days} ngày) ${coins} xu`).join(', ')}.`,
    forSale.length && `Hiệu ứng con trỏ chuột [mã]: ${forSale.map((e) => `${e.nameVi} [${e.effectId}] ${howToGet(e, sources)}`).join('; ')}.`,
  ].filter(Boolean).join('\n');
}

let cached = { text: '', until: 0 };

// Read by every question, so it is kept for a while. A failed read still leaves the basics.
async function loadSiteKnowledge() {
  if (cached.until > Date.now()) return cached.text;
  const { STREAK_REWARDS, MIN_WATCH_SECONDS } = require('../watchStreak.service');
  const { getAllEffects, EFFECT_SOURCES } = require('../cursorEffect.service');
  const or = (fallback) => (error) => {
    console.error('[agent] site knowledge:', error.message);
    return fallback;
  };
  const [effects, plans] = await Promise.all([getAllEffects().catch(or([])), require('../admin.service').getPremiumPlans().catch(or([]))]);
  const text = buildSiteKnowledge({ rewards: STREAK_REWARDS, minSeconds: MIN_WATCH_SECONDS, effects, plans, sources: EFFECT_SOURCES });
  if (effects.length && plans.length) cached = { text, until: Date.now() + FRESH_MS };
  return text;
}

module.exports = { buildSiteKnowledge, loadSiteKnowledge, howToGet };
