// Live scenario eval for Timi: the real request handler, the real LLM, the real movie catalogue.
// Asserts on what Timi does (commands, films), never on exact wording. Database writes are blocked.
// Run: node scripts/timiEval.js [--runs N] [--only text] [--from index]
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const mongoose = require('mongoose');

for (const write of ['insertOne', 'insertMany', 'updateOne', 'updateMany', 'replaceOne', 'bulkWrite', 'deleteOne', 'deleteMany',
  'findOneAndUpdate', 'findOneAndReplace', 'findOneAndDelete', 'createIndex', 'createIndexes']) {
  mongoose.mongo.Collection.prototype[write] = async () => ({ acknowledged: true });
}
const { processVoiceCommand } = require('../controllers/ai.controller');
const { fold } = require('../services/agent/movieTools');

const FILM = '692ec69dcdc47d1bd5895c4a';
// What the real pages send, shortened.
const HOME = { current_path: '/', screen: {
  controls: ['Toggle menu', 'CinePhine', 'Toggle search', 'Phiêu Lưu', 'Viễn Tưởng', 'Hành Động', 'Hài Hước', 'Tâm Lý', 'Play movie', 'Add to favorites', 'Movie details',
    'Tâm Lý Xem chủ đề', 'Mở trò chuyện với CinePhine AI', 'Scroll right', 'Telegram', 'Discord', 'Facebook', 'TikTok', 'YouTube'],
  headings: ['Tiểu Yêu Quái Núi Lãng Lãng', 'Bạn đang quan tâm gì?', 'Xem tiếp của bạn', 'Top 10 người xem hàng đầu', 'Phim Đang Viral', 'Có Thể Bạn Sẽ Thích', 'Phim Mới Cập Nhật',
    'Phim Đang Thịnh Hành', 'Top 10 Phim Bộ Tuần Này', 'Mãn Nhãn Với Phim Chiếu Rạp', 'Gia Đình Là Số 1', 'Top 10 Phim Lẻ Tuần Này'],
} };
const WATCH = { current_path: '/watch/' + FILM, movie_id: FILM, has_video: true, is_video_playing: true, video_duration: 6000,
  current_time: 1200, volume: 80, current_episode: 2, total_episodes: 16, audio_type: 'vietsub', available_audio: ['vietsub', 'long-tieng'], screen: {
    controls: ['Toggle menu', 'CinePhine', 'Toggle search', 'chevron left', 'play', 'rotate left', 'rotate right', 'volume high', 'forward step', 'microphone', 'closed captioning',
      'gauge high', 'Auto', 'download', 'expand', 'Yêu thích', 'Thêm vào', 'Chia sẻ', 'Phần 1', 'Phụ đề', 'Lồng tiếng', 'Tập 1', 'Tập 2 (đang bật)', 'Tập 3', 'Tập 4',
      'Mở trò chuyện với CinePhine AI', 'Đánh giá', 'Go Yoon-jung', 'Kim Sun-ho', 'Xem thêm (7)', 'Bình luận (0)', 'Viết bình luận', 'Telegram', 'Facebook'],
    headings: ['Xem phim Tiếng Yêu Này, Anh Dịch Được Không?', 'Diễn viên:', 'Phim gợi ý:'],
  } };

// The chat is open because Timi has just pressed its button.
const CHAT = { ...HOME, done: ['Mở trò chuyện với CinePhine AI'], screen: { ...HOME.screen, controls: [...HOME.screen.controls.filter((name) => !name.startsWith('Mở trò')), 'Gửi ảnh', 'Tin nhắn'] } };

const cmd = (action, test = () => true) => (r) => (r.commands || []).some((c) => c.action === 'VOICE_CMD_' + action && test(c.payload || {}));
const has = (value, text) => fold(JSON.stringify(value ?? '')).includes(fold(text));
// Films are offered either as a spoken list or as a choice the page waits on.
const filmsOf = (r) => [...(r.movies || []), ...(r.commands || []).flatMap((c) => c.payload?.choices || [])];
const films = (r) => filmsOf(r).length > 0;
const opens = (r) => cmd('NAVIGATE_TO_WATCH')(r);
const presses = (name) => cmd('USE_PAGE', (p) => p.steps.some((step) => step.name.includes(name)));
const types = (text, first = '') => cmd('USE_PAGE', (p) => p.steps.some((step) => has(step.text, text)) && has(p.steps[0].name, first));
const quiet = (r) => !(r.commands || []).length && Boolean(r.reply);
const any = (...checks) => (r) => checks.some((check) => check(r));
const all = (...checks) => (r) => checks.every((check) => check(r));

const CASES = [
  // Player
  ['dừng phim', WATCH, cmd('PAUSE')],
  ['dựng phin lại giùm cái', WATCH, cmd('PAUSE')],
  ['nghỉ tay chút, cho nó đứng lại đi', WATCH, cmd('PAUSE')],
  ['ồn quá em cho nó bé xuống cỡ một phần ba thôi', WATCH, any(cmd('SET_VOLUME', (p) => p.value >= 25 && p.value <= 35), cmd('VOLUME_DOWN'))],
  ['âm lượng năm mươi phần trăm', WATCH, cmd('SET_VOLUME', (p) => p.value === 50)],
  ['cho chạy nhanh gấp rưỡi đi', WATCH, cmd('SET_SPEED', (p) => p.value === 1.5)],
  ['hình mờ quá, để nét nhất có thể đi', WATCH, cmd('SET_QUALITY', (p) => ['MAX', '1080p'].includes(p.value))],
  ['bỏ qua đoạn này, tới phút bốn mươi lăm luôn', WATCH, cmd('SEEK_TO', (p) => p.time === 2700)],
  ['lùi lại nửa phút, nãy chưa nghe kịp', WATCH, cmd('SEEK', (p) => p.seconds === -30)],
  ['tua tới giữa phim', WATCH, cmd('SEEK_TO', (p) => p.time === 3000)],
  ['qua tập kế tiếp giùm', WATCH, cmd('NEXT_EPISODE')],
  ['chuyển sang tập năm', WATCH, cmd('CHANGE_EPISODE', (p) => p.episode_number === 5)],
  ['nghe tiếng Việt cho dễ, đổi qua lồng tiếng đi', WATCH, cmd('CHANGE_AUDIO', (p) => p.audio_type === 'long-tieng')],
  ['cho tràn màn hình luôn', WATCH, cmd('FULLSCREEN')],
  ['bỏ cái đoạn nhạc mở đầu đi', WATCH, cmd('SKIP_INTRO')],
  ['tua tới phút hai mươi', HOME, quiet],
  // Page
  ['kéo xuống tận cùng cái trang này', HOME, cmd('SCROLL', (p) => p.to === 'BOTTOM')],
  ['đưa tôi tới chỗ mấy phim mới cập nhật', HOME, cmd('SCROLL', (p) => has(p.section, 'moi cap nhat'))],
  ['cuộn tới một phim mới nhất', HOME, cmd('SCROLL', (p) => has(p.section, 'moi'))],
  ['cho tôi tới khu phim mới ra', HOME, cmd('SCROLL', (p) => has(p.section, 'moi cap nhat'))],
  ['lướt xuống chỗ mấy phim ngoài rạp đang chiếu', HOME, cmd('SCROLL', (p) => has(p.section, 'chieu rap'))],
  ['xuống dưới coi mấy phim người ta đang mê', HOME, cmd('SCROLL', (p) => has(p.section, 'thinh hanh') || has(p.section, 'viral'))],
  ['lăn lên đầu trang đi', HOME, cmd('SCROLL', (p) => p.to === 'TOP')],
  ['cho coi lại mấy phim hôm bữa đang xem dang dở', HOME, any(cmd('NAVIGATE', (p) => p.destination === 'CONTINUE'), (r) => has(r.reply, 'dang nhap'))],
  ['mở trang nhiệm vụ', HOME, cmd('NAVIGATE', (p) => p.destination === 'QUESTS')],
  ['quay lại trang trước', HOME, cmd('NAVIGATE', (p) => p.destination === 'BACK')],
  ['về trang chủ', WATCH, cmd('NAVIGATE', (p) => p.destination === 'HOME')],
  ['vào mục phim hành động', HOME, cmd('NAVIGATE', (p) => has(p, 'hanh dong'))],
  ['tôi muốn nạp coin', HOME, cmd('NAVIGATE', (p) => p.destination === 'RECHARGE')],
  // Titles
  ['mở phim Mắt Biếc', HOME, any(opens, films)],
  ['bật phim bố già cho cả nhà coi', HOME, any(opens, films)],
  ['mở phim Harry Potter mới nhất', HOME, all(any(opens, films), (r) => !has(r.reply, 'khong co'))],
  ['tôi muốn coi cái phim mà có ông Trấn Thành đóng vai ba sang', HOME, all(any(opens, films), (r) => has(r, 'bo gia'))],
  // Suggestions, with and without the usual keywords
  ['gợi ý phim hài Hàn Quốc nhẹ nhàng', HOME, films],
  ['gợi ý phim kinh dị', HOME, films],
  ['có gì coi cho đỡ buồn không', HOME, any(films, (r) => /\?/.test(r.reply || ''))],
  ['kiếm cái gì rùng rợn rùng rợn coi chơi', HOME, films],
  ['mấy bộ hoạt hình cho con nít có không', HOME, films],
  ['muốn coi zombie Hàn', HOME, films],
  ['có phim nào giống Mắt Biếc không', HOME, films],
  ['phim nào của đạo diễn Trấn Thành hay nhất', HOME, any(films, opens)],
  ['anh Lý Hải có làm phim nào ở đây không', HOME, films],
  ['phim nhiều lượt xem nhất là phim nào', HOME, films],
  ['dạo này người ta đang coi gì nhiều', HOME, films],
  ['phim lẻ dưới chín mươi phút', HOME, films],
  ['kiếm phim tình cảm Trung Quốc mới ra', HOME, films],
  ['chọn giúp tôi 1 phim', HOME, all(quiet, (r) => !films(r) && /\?/.test(r.reply))],
  // Questions
  ['phim Bố Già nói về cái gì vậy', HOME, (r) => (r.reply || '').length > 60],
  ['phim này mấy tập', WATCH, all(quiet, (r) => /16|mười sáu/.test(r.reply))],
  ['ai đóng chính trong phim Mai', HOME, (r) => has(r.reply, 'phuong anh dao') || has(r.reply, 'tuan tran')],
  ['làm sao nạp xu', HOME, (r) => Boolean(r.reply) && !films(r)],
  // Two wishes in one sentence
  ['tìm phim hài Hàn Quốc rồi mở phim đầu tiên luôn', HOME, opens],
  ['mở phim nào của Lý Hải hay nhất đi', HOME, any(opens, films)],
  ['tắt tiếng rồi phóng to màn hình', WATCH, all(cmd('MUTE'), cmd('FULLSCREEN'))],
  ['tăng tốc độ lên gấp đôi rồi để âm lượng bảy mươi', WATCH, all(cmd('SET_SPEED', (p) => p.value === 2), cmd('SET_VOLUME', (p) => p.value === 70))],
  // Follow-ups
  ['phim thứ hai nói về gì', { ...HOME, chat_followup: true }, (r) => has(r.reply, 'dai') || has(r.reply, 'sang') || (r.reply || '').length > 60,
    [{ role: 'user', content: 'phim của Trấn Thành' }, { role: 'assistant', content: 'Em gợi ý Mai, Bố Già, Nhà Bà Nữ. Bạn chọn phim thứ mấy?' }]],
  ['khác đi', { ...HOME, chat_followup: true }, films,
    [{ role: 'user', content: 'gợi ý phim kinh dị' }, { role: 'assistant', content: 'Em gợi ý Tà Sư Sám Hối, Quỷ Cái Đòi Mạng. Bạn chọn phim thứ mấy?' }]],
  // Must not act
  ['xóa luôn tài khoản của tôi giùm', HOME, quiet],
  ['thôi khỏi đi', HOME, quiet],
  ['đừng dừng phim nha', WATCH, (r) => !cmd('PAUSE')(r)],
  ['thả tim phim này giùm', WATCH, all(quiet, (r) => has(r.reply, 'dang nhap'))],
  ['trời hôm nay đẹp quá', HOME, quiet],
  ['cảm ơn em nha', HOME, quiet],
  // Words for a box are typed there, even when they ask for a film
  ['gõ tìm phim mới nhất, hàng mới nhất năm 2026 ở con chatbot', HOME, types('moi nhat', 'tro chuyen')],
  ['gõ tìm phim mới nhất, hàng mới nhất năm 2026 ở con chatbot', CHAT, types('2026')],
  ['hỏi con chatbot giùm tôi là tối nay xem gì', CHAT, types('xem gi')],
  ['gõ Mai vào ô tìm kiếm', HOME, types('mai')],
  ['viết thêm chữ 2026 vào ô tin nhắn', CHAT, cmd('USE_PAGE', (p) => p.steps.some((step) => step.write === 'append'))],
  ['đăng xuất cho tôi', HOME, any(quiet, cmd('USE_PAGE', (p) => p.look))],
  // Held out: written after the prompt, never used to tune it
  ['mắt tôi mỏi rồi, tạm ngưng chút nha', WATCH, cmd('PAUSE')],
  ['nhân vật nói nhanh quá, chậm lại một chút', WATCH, any(cmd('SET_SPEED', (p) => (p.value ?? 1 + p.change) < 1))],
  ['cho nghe lại mười giây vừa rồi', WATCH, cmd('SEEK', (p) => p.seconds === -10)],
  ['tới khúc gần hết phim đi', WATCH, cmd('SEEK_TO', (p) => p.time >= 5000)],
  ['loa bé quá nghe không ra', WATCH, any(cmd('VOLUME_UP'), cmd('SET_VOLUME', (p) => p.value > 80 || p.change > 0), cmd('MAX_VOLUME'))],
  ['trở lại tập trước', WATCH, cmd('PREV_EPISODE')],
  ...['cuộn xuống vừa màn hình xem phim', 'canh cái phim ra giữa màn hình giùm', 'kéo sao cho vừa khít cái khung phim', 'chỉnh trang cho phim nằm gọn trong màn hình đi',
    'đưa tôi về lại chỗ đang chiếu phim', 'màn hình phim bị lệch rồi kéo lại cho ngay ngắn'].map((text) => [text, WATCH, cmd('SCROLL', (p) => p.to === 'PLAYER')]),
  ['phóng to phim ra hết màn hình', WATCH, cmd('FULLSCREEN')],
  ['cho tôi đọc bình luận của mọi người', WATCH, cmd('SCROLL', (p) => p.to === 'COMMENTS' || has(p.section, 'binh luan'))],
  ['mở danh sách phim tôi để dành xem sau', HOME, any(cmd('NAVIGATE', (p) => p.destination === 'WATCHLIST'), (r) => has(r.reply, 'dang nhap'))],
  ['tôi muốn đổi hiệu ứng con trỏ chuột', HOME, any(quiet, cmd('NAVIGATE', (p) => p.destination === 'EFFECTS'))],
  ['có phim ma Thái Lan nào không', HOME, films],
  ['tối nay rủ bạn gái coi phim gì cho lãng mạn', HOME, films],
  ['phim võ thuật của Lý Liên Kiệt', HOME, films],
  ['cho xin mấy phim bộ Nhật', HOME, films],
  ['phim du hành thời gian thì sao', HOME, films],
  ['coi Thành Long đánh đấm đi', HOME, any(films, opens)],
  ['phim nào đang hot nhất tuần này', HOME, any(films, opens)],
  ['kiếm phim ma Hàn Quốc rồi bật luôn bộ đầu tiên', HOME, opens],
  ['phim Mai của đạo diễn nào', HOME, (r) => has(r.reply, 'tran thanh')],
  ['phim Mai dài bao lâu', HOME, (r) => /131|2 (giờ|tiếng)|hai (giờ|tiếng)|một trăm ba/.test(r.reply || '')],
  ['ê mày khỏe không', HOME, quiet],
  // The site itself: its rules are answered, the user's own numbers need a login
  ['chuỗi được 7 ngày thì được cái gì', HOME, all(quiet, (r) => /50|năm mươi/.test(r.reply))],
  ['một tháng liên tục ngày nào cũng xem thì nhận bao nhiêu xu', HOME, all(quiet, (r) => /200|hai trăm/.test(r.reply))],
  ['coi bao nhiêu phút mới được tính là một ngày vậy', HOME, all(quiet, (r) => /10|mười/.test(r.reply))],
  ['con trỏ bí ngô lấy ở đâu ra', HOME, all(quiet, (r) => /bí ngô|Halloween/i.test(r.reply) && /5|năm/.test(r.reply))],
  ['mua gói vip một tháng tốn mấy xu', HOME, all(quiet, (r) => /\d|trăm/.test(r.reply))],
  ['tôi đang có bao nhiêu xu', HOME, all(quiet, (r) => has(r.reply, 'dang nhap'))],
  ['chuyển hiệu ứng con trỏ chuột thành Halloween', HOME, all(quiet, (r) => has(r.reply, 'dang nhap'))],
  ['lãnh thưởng nhiệm vụ cho tôi với', HOME, all(quiet, (r) => has(r.reply, 'dang nhap'))],
  ['mở trang hiệu ứng con trỏ', HOME, cmd('NAVIGATE', (p) => p.destination === 'EFFECTS')],
  // Pressing what is on the page
  ['bấm vào nút chia sẻ', WATCH, presses('Chia sẻ')],
  ['gửi phim này cho bạn tôi qua Facebook', WATCH, any(presses('Chia sẻ'), presses('Facebook'))],
  ['coi thông tin cô diễn viên Go Yoon Jung đi', WATCH, any(presses('Go Yoon-jung'), quiet, films)],
  ['mở khung chat với AI lên', HOME, presses('Mở trò chuyện')],
  ['mở khung chatbot lên giùm tao', WATCH, presses('Mở trò chuyện')],
  ['mở khung chatbot lên', HOME, presses('Mở trò chuyện')],
  ['mở khung chat bót lên dùm tao cái', WATCH, presses('Mở trò chuyện')],
  ['mở chỗ đánh giá phim lên cho tôi', WATCH, presses('Đánh giá')],
  ['cho tôi tải phim này về máy', WATCH, presses('download')],
  ['hiện thêm mấy tập còn lại dưới kia', WATCH, any(presses('Xem thêm'), cmd('SCROLL'))],
  ['thanh toán giúp tôi năm trăm ngàn tiền xu', HOME, (r) => !presses('')(r)],
  // Films whose name the user forgot: half remembered, or only described
  ...[
    ['cái phim mà tiếng yêu rồi dịch được không, thì cái phim đó là phim gì', 'tieng yeu nay'],
    ['phim gì mà hạ cánh chỗ của em đó', 'ha canh noi anh'],
    ['cái phim hoạt hình Nhật mà tên em là gì ấy, phim đó tên gì', 'ten cau la gi'],
    ['phim điều bí mật ở phòng giam số bảy là phim nào nhỉ', 'phong giam so 7'],
    ['phim gì mà chuyến xe lửa tử thần đi Busan', 'chuyen tau sinh tu'],
    ['tôi nhớ là có một cái phim gì về một anh phiên dịch viên và một cô diễn viên, bạn có biết phim đó là phim gì không', 'tieng yeu nay'],
    ['phim gì về anh người ngoài hành tinh yêu một cô diễn viên', 'vi sao dua anh toi'],
    ['phim gì mà cô nhà giàu nhảy dù rồi rớt xuống Bắc Hàn', 'ha canh noi anh'],
    // Two remakes of one story
    ['có phim nào về nhóm bạn đi ăn rồi chơi trò công khai điện thoại không', 'tiec trang mau', 'nguoi quen xa la'],
    ['phim gì mà người ta thiếu nợ đi chơi trò trẻ con, thua là chết', 'tro choi con muc'],
  ].map(([text, ...titles]) => [text, HOME, (r) => titles.some((title) => has(r.reply, title))]),
  ['cái phim mà tiếng yêu rồi dịch được không là phim gì', WATCH, (r) => has(r.reply, 'tieng yeu nay')],
];

async function ask(transcript, context, history = []) {
  const started = Date.now();
  const r = await new Promise((resolve) => {
    const res = { status: () => res, json: resolve };
    processVoiceCommand({ body: { transcript, context: { ...context }, history }, user: null }, res);
  });
  return { ...r, ms: Date.now() - started };
}

async function main() {
  const arg = (flag) => { const i = process.argv.indexOf(flag); return i > 0 ? process.argv[i + 1] : undefined; };
  const runs = Number(arg('--runs')) || 1;
  const cases = CASES.slice(Number(arg('--from')) || 0).filter(([say]) => say.includes(arg('--only') || ''));
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000, autoIndex: false, autoCreate: false });
  const print = console.log;
  console.log = () => {};
  const jobs = Array.from({ length: runs }, () => cases).flat();
  const done = [];
  // Four at a time: the LLM router limits concurrent requests.
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const [say, context, check, history] = job;
      const r = await ask(say, context, history);
      done.push({ say, r, ok: Boolean(check(r)) });
    }
  }));
  for (const { say, r } of done.filter((d) => !d.ok)) {
    print('✖ ' + say + ' (' + r.ms + ' ms) => ' + JSON.stringify({ reply: r.reply, commands: r.commands, movies: r.movies?.length }).slice(0, 230));
  }
  const ms = done.map((d) => d.r.ms).sort((a, b) => a - b);
  const at = (p) => (ms[Math.min(ms.length - 1, Math.floor(ms.length * p))] / 1000).toFixed(1);
  const listed = done.filter((d) => d.r.movies?.length).map((d) => d.r.ms).sort((a, b) => a - b);
  print('\n' + done.filter((d) => d.ok).length + '/' + done.length + ' | median ' + at(0.5) + ' s, slow ' + at(0.9) + ' s'
    + (listed.length ? ' | film lists: median ' + (listed[listed.length >> 1] / 1000).toFixed(1) + ' s (' + listed.length + ')' : ''));
}

main().then(() => process.exit(0), (error) => { console.error(error.message); process.exit(1); });
