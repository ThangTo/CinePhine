// What Timi may do on the word of the small decision model: things on the page that are easily undone, and looking up numbers.
// Anything that spends, posts, saves or deletes, and anything that needs words or numbers from the sentence, is for the LLM.
const { decide } = require('../llm/decide');
const { readScreen } = require('./screen');

// Measured on 63 Vietnamese sentences: right choices were at 0.87 and above, nearly all wrong ones below 0.77.
const MIN_CONFIDENCE = 0.8;
const MAX_CHARS = 200;

const group = (tool, rows) => Object.fromEntries(rows.map(([key, args, means]) => [key, { tool, args, means }]));
const player = (rows) => group('control_player', rows.map(([action, means]) => [action, { action }, means]));
const pages = (rows) => group('navigate', rows.map(([destination, means]) => ['GO_' + destination, { destination }, means]));

const ACTIONS = {
  ...player([
    ['PLAY', 'Phát tiếp phim đang mở'], ['PAUSE', 'Tạm dừng phim, kể cả khi người dùng bận việc hay đi đâu một lát'],
    ['NEXT_EPISODE', 'Qua tập kế tiếp'], ['PREV_EPISODE', 'Về tập trước'], ['MUTE', 'Tắt hẳn tiếng phim'], ['UNMUTE', 'Mở tiếng lại'],
    ['VOLUME_UP', 'Cho tiếng lớn hơn, không nói mức'], ['VOLUME_DOWN', 'Cho tiếng nhỏ hơn, không nói mức'], ['MAX_VOLUME', 'Tiếng lớn hết mức'],
    ['FULLSCREEN', 'Phóng to phim ra toàn màn hình, không còn thấy trang web'], ['EXIT_FULLSCREEN', 'Thoát toàn màn hình'], ['SKIP_INTRO', 'Bỏ qua đoạn giới thiệu, nhạc mở đầu'],
  ]),
  ...group('seek_video', [
    ['SEEK_BEGINNING', { position: 'BEGINNING' }, 'Xem lại phim từ đầu'], ['SEEK_MIDDLE', { position: 'MIDDLE' }, 'Tua tới giữa phim'],
    ['SEEK_END', { position: 'END' }, 'Tua tới gần cuối phim'],
  ]),
  ...pages([
    ['HOME', 'Về trang chủ'], ['PROFILE', 'Mở trang hồ sơ, tài khoản'], ['FAVORITES', 'Mở trang phim yêu thích'], ['WATCHLIST', 'Mở trang danh sách xem sau'],
    ['CONTINUE', 'Mở trang liệt kê các phim đang xem dở, lịch sử xem'], ['NOTIFICATIONS', 'Mở trang thông báo'], ['QUESTS', 'Mở trang nhiệm vụ'],
    ['STREAK', 'Mở trang chuỗi ngày xem'], ['EFFECTS', 'Mở trang hiệu ứng con trỏ'], ['COINS', 'Mở trang lịch sử xu'], ['PREMIUM', 'Mở trang Premium'],
    ['RECHARGE', 'Mở trang nạp xu'], ['FILTER', 'Mở trang bộ lọc phim'], ['BACK', 'Quay lại trang vừa xem trước đó'],
  ]),
  ...group('scroll_page', [
    ['SCROLL_TOP', { to: 'TOP' }, 'Cuộn lên đầu trang'], ['SCROLL_BOTTOM', { to: 'BOTTOM' }, 'Cuộn xuống tận cuối trang'],
    ['SCROLL_COMMENTS', { to: 'COMMENTS' }, 'Cuộn tới phần bình luận, không phải chỗ đánh giá hay chấm sao'], ['SCROLL_EPISODES', { to: 'EPISODES' }, 'Cuộn tới danh sách tập'],
    ['SCROLL_PLAYER', { to: 'PLAYER' }, 'Cuộn hoặc chỉnh trang để khung phim nằm vừa, gọn, ngay ngắn, chính giữa màn hình, hoặc về lại chỗ đang chiếu phim'], ['SCROLL_UP', { direction: 'UP' }, 'Cuộn trang lên một đoạn'],
    ['SCROLL_DOWN', { direction: 'DOWN' }, 'Cuộn trang xuống một đoạn'], ['SCROLL_UP_A_BIT', { direction: 'UP', amount: 'SMALL' }, 'Cuộn trang lên một chút'],
    ['SCROLL_DOWN_A_BIT', { direction: 'DOWN', amount: 'SMALL' }, 'Cuộn trang xuống một chút'],
  ]),
  ...group('get_my_account', [
    ['MY_COINS', { about: 'COINS' }, 'Chỉ hỏi mình đang có bao nhiêu xu'], ['MY_STREAK', { about: 'STREAK' }, 'Chỉ hỏi chuỗi của mình được mấy ngày'],
    ['MY_QUESTS', { about: 'QUESTS' }, 'Chỉ hỏi hôm nay mình còn nhiệm vụ nào'], ['MY_NOTIFICATIONS', { about: 'NOTIFICATIONS' }, 'Chỉ hỏi mình có thông báo mới không'],
    ['MY_PREMIUM', { about: 'PREMIUM' }, 'Chỉ hỏi Premium của mình còn không, tới ngày nào'],
  ]),
  ...group('get_my_library', [
    ['MY_HISTORY', { list: 'history', next: 'list', intro: 'Phim bạn xem gần đây là' }, 'Hỏi gần đây mình đã xem những phim nào'],
    ['MY_FAVORITES', { list: 'favorites', next: 'list', intro: 'Phim yêu thích của bạn có' }, 'Hỏi trong danh sách yêu thích có phim nào'],
    ['MY_WATCHLIST', { list: 'watchlist', next: 'list', intro: 'Danh sách xem sau của bạn có' }, 'Hỏi trong danh sách xem sau có phim nào'],
  ]),
};

const QUESTION = {
  instructions: 'Người dùng đang nhờ trợ lý làm đúng một việc nào? Câu đến từ micro nên có thể sai chính tả.',
  criteria: {
    ...Object.fromEntries(Object.entries(ACTIONS).map(([key, { means }]) => [key, means])),
    OTHER: 'Mọi trường hợp khác: có hai việc trở lên; bảo ĐỪNG làm; nêu con số cụ thể (tập mấy, phút mấy, bao nhiêu phần trăm); có tên phim; tìm hoặc gợi ý phim; mở lại một phim đã xem; '
      + 'bấm nút, gõ chữ; tới một mục phim trên trang; thêm, xóa, mua, đổi, nhận thưởng; hỏi cách làm, hỏi về phim, so sánh, tính toán; trò chuyện; không rõ.',
  },
};

// The tool call the LLM would have made, in the same shape, so everything after it checks it the same way. Null: ask the LLM.
async function pickAction(transcript, context = {}, choose = decide) {
  if (transcript.length > MAX_CHARS || context.done?.length) return null;
  const film = (context.has_video ?? context.is_video_playing) ? 'đang mở một phim' : 'không mở phim nào';
  const picked = await choose('Người dùng ' + film + ' trên web xem phim và nói: "' + transcript.replace(/["\s]+/g, ' ') + '"', QUESTION);
  const action = picked?.confidence >= MIN_CONFIDENCE && ACTIONS[picked.choice];
  return action ? { content: '', toolCalls: [{ id: 'decided', type: 'function', function: { name: action.tool, arguments: JSON.stringify(action.args) } }] } : null;
}

const SAY = {
  COINS: ({ coins }) => Number.isFinite(coins) && 'Bạn đang có ' + coins + ' xu.',
  STREAK: ({ currentStreak, countedToday }) => Number.isFinite(currentStreak)
    && 'Chuỗi xem của bạn đang là ' + currentStreak + ' ngày, hôm nay ' + (countedToday ? 'đã được tính.' : 'chưa được tính.'),
  QUESTS({ daily }) {
    if (!daily?.quests?.length) return null;
    const left = daily.quests.filter((q) => !q.done);
    const unclaimed = daily.quests.filter((q) => q.done && !q.claimed).length;
    return (left.length ? 'Hôm nay bạn còn ' + left.length + ' nhiệm vụ: ' + left.map((q) => q.title).join(', ') + '.' : 'Bạn đã làm xong hết nhiệm vụ hôm nay.')
      + (unclaimed ? ' Có ' + unclaimed + ' nhiệm vụ đã xong mà bạn chưa nhận xu.' : '');
  },
  NOTIFICATIONS: ({ unread, latest }) => Number.isFinite(unread) && (unread
    ? 'Bạn có ' + unread + ' thông báo chưa đọc.' + (latest?.[0]?.title ? ' Mới nhất là: ' + latest[0].title + '.' : '') : 'Bạn không có thông báo nào chưa đọc.'),
  PREMIUM: ({ active, until }) => typeof active === 'boolean' && (!active ? 'Bạn chưa có Premium.'
    : 'Bạn đang có Premium' + (until ? ', dùng tới ngày ' + new Date(until).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '') + '.'),
};

// A plain question about a number needs no LLM to answer it. Null when the number is not there.
const sayAccount = (about, result) => SAY[about]?.(result || {}) || null;

module.exports = { ACTIONS, pickAction, sayAccount };
