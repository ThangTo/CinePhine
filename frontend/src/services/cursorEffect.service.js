import apiRequest from "./utils/apiRequest";

const cursorEffectService = {
  /**
   * Lấy danh sách hiệu ứng kèm trạng thái owned/equipped
   * @returns {Promise<Array>}
   */
  getEffects: () =>
    apiRequest(`/cursor-effects`, {
      requiresAuth: true,
    }),

  /**
   * Mua hiệu ứng bằng coin
   * @param {string} effectId
   * @returns {Promise<Object>}
   */
  purchase: (effectId) =>
    apiRequest(`/cursor-effects/purchase`, {
      method: "POST",
      data: { effectId },
      requiresAuth: true,
    }),

  /**
   * Trang bị hiệu ứng
   * @param {string} effectId
   * @returns {Promise<Object>}
   */
  equip: (effectId) =>
    apiRequest(`/cursor-effects/equip`, {
      method: "POST",
      data: { effectId },
      requiresAuth: true,
    }),

  /**
   * Nhận hiệu ứng Halloween khi đã tìm đủ bí ngô ẩn
   * @param {Array<string>} spots
   * @returns {Promise<Object>}
   */
  claimHalloweenHunt: (spots) =>
    apiRequest(`/cursor-effects/halloween-hunt/claim`, {
      method: "POST",
      data: { spots },
      requiresAuth: true,
    }),

  /**
   * Bốc Kẹo Tiên Tri hôm nay (gọi lại trong ngày trả về quẻ cũ)
   * @returns {Promise<Object>}
   */
  drawHalloweenFortune: () =>
    apiRequest(`/cursor-effects/halloween-fortune`, {
      method: "POST",
      requiresAuth: true,
    }),

  /**
   * Trạng thái Lịch Mùa Vọng (mùa, ngày VN, các ô đã mở)
   * @returns {Promise<Object>}
   */
  getChristmasAdvent: () =>
    apiRequest(`/cursor-effects/christmas-advent`, {
      requiresAuth: true,
    }),

  /**
   * Mở ô quà hôm nay của Lịch Mùa Vọng (gọi lại trong ngày trả về ô cũ)
   * @returns {Promise<Object>}
   */
  openChristmasAdvent: () =>
    apiRequest(`/cursor-effects/christmas-advent/open`, {
      method: "POST",
      requiresAuth: true,
    }),

  /**
   * Báo đang ở lại web (mỗi phút một lần); máy chủ tự tính thời gian cho mưa lì xì
   * @returns {Promise<Object>}
   */
  pingLuckyRain: () => apiRequest(`/cursor-effects/lucky-rain/ping`, { method: "POST", requiresAuth: true }),

  /**
   * Bắt đầu mưa lì xì hôm nay, trả về danh sách bao
   * @returns {Promise<Object>}
   */
  startLuckyRain: () => apiRequest(`/cursor-effects/lucky-rain/start`, { method: "POST", requiresAuth: true }),

  /**
   * Nhận lộc từ các bao đã bắt (1 lần/ngày)
   * @param {Array<number>} caught
   * @returns {Promise<Object>}
   */
  claimLuckyRain: (caught) =>
    apiRequest(`/cursor-effects/lucky-rain/claim`, { method: "POST", data: { caught }, requiresAuth: true }),

  /**
   * Nhận Dê Vàng (mùng 1 đến mùng 7 Tết Đinh Mùi 2027)
   * @returns {Promise<Object>}
   */
  claimGoat: () => apiRequest(`/cursor-effects/lucky-rain/goat`, { method: "POST", requiresAuth: true }),
};

export default cursorEffectService;
