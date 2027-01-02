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
const HOME = { current_path: '/' };
const WATCH = { current_path: '/watch/' + FILM, movie_id: FILM, has_video: true, is_video_playing: true, video_duration: 6000,
  current_time: 1200, volume: 80, current_episode: 2, total_episodes: 16, audio_type: 'vietsub', available_audio: ['vietsub', 'long-tieng'] };

const cmd = (action, test = () => true) => (r) => (r.commands || []).some((c) => c.action === 'VOICE_CMD_' + action && test(c.payload || {}));
const has = (value, text) => fold(JSON.stringify(value ?? '')).includes(fold(text));
// Films are offered either as a spoken list or as a choice the page waits on.
const filmsOf = (r) => [...(r.movies || []), ...(r.commands || []).flatMap((c) => c.payload?.choices || [])];
const films = (r) => filmsOf(r).length > 0;
const opens = (r) => cmd('NAVIGATE_TO_WATCH')(r);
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
  ['đăng xuất cho tôi', HOME, quiet],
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
  ['tôi muốn đổi hiệu ứng con trỏ chuột', HOME, cmd('NAVIGATE', (p) => p.destination === 'EFFECTS')],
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
