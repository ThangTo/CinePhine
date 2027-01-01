const movieService = require('./movie.service');
const { fold, toMovieCard, executeTool } = require('./chat/tools');

function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  // Dice similarity on adjacent characters tolerates short ASR spelling errors.
  const pairs = new Map();
  for (let i = 1; i < a.length; i++) {
    const key = a.slice(i - 1, i + 1);
    pairs.set(key, (pairs.get(key) || 0) + 1);
  }
  let n = 0;
  for (let i = 1; i < b.length; i++) {
    const key = b.slice(i - 1, i + 1);
    if (pairs.get(key)) {
      n++;
      pairs.set(key, pairs.get(key) - 1);
    }
  }
  return Math.min(0.99, 2 * n / Math.max(1, a.length + b.length - 2));
}

const DIGITS = { khong: 0, mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, lam: 5, sau: 6, bay: 7, tam: 8, chin: 9 };
const digit = '(?:' + Object.keys(DIGITS).join('|') + ')';
// Words people add after a request, such as "mới nhất thôi".
const ENDING = '(?: (?:thoi|ay|do|di|nhe|nha|a))*$';
const YEAR = new RegExp(' (?:(nam nay)|(?:nam )?(?:((?:19|20)\\d\\d)|(hai (?:nghin|ngan)(?: khong tram)?(?: linh| le)?|hai khong|mot chin) '
  + '(?:(' + digit + ') )?(?:(muoi)(?: (' + digit + '))?|(' + digit + '))))' + ENDING);
const NEWEST = new RegExp('(?: (?:ban|phan|bo|phim))? moi nhat' + ENDING);

// Speech to text may write a year as digits or as words, such as "hai nghìn không trăm mười một".
function readYear(match) {
  const [, thisYear, digits, century, tens, ten, unit, single] = match;
  if (thisYear) return new Date().getFullYear();
  if (digits) return Number(digits);
  const decade = ten ? DIGITS[tens] ?? 1 : DIGITS[tens] || 0;
  return (century === 'mot chin' ? 1900 : 2000) + decade * 10 + (DIGITS[unit || single] || 0);
}

// "Harry Potter mới nhất năm 2016" is a title followed by what the user wants of it.
function splitTitle(title) {
  let words = title.split(/\s+/);
  const out = { year: null, newest: false };
  for (;;) {
    const text = fold(words.join(' ')).replace(/[.,!?]+$/, '');
    const year = !out.year && text.match(YEAR);
    const newest = !out.newest && text.match(NEWEST);
    const hit = year || newest;
    if (!hit) {
      // "bộ Harry Potter mới nhất": here "bộ" means "the film", unlike in "Bộ Tứ Siêu Đẳng".
      const name = words.join(' ');
      return { ...out, name: out.year || out.newest ? name.replace(/^bộ (?=\S)/iu, '') : name };
    }
    if (year) out.year = readYear(year);
    else out.newest = true;
    words = words.slice(0, words.length - hit[0].trim().split(' ').length);
  }
}

// Whole words only, so "Conan" matches "Conan: Thiên Thần" but "Mai" does not match "Maika".
const plain = (text) => ' ' + fold(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
// Other words may stand in between: "Doraemon binh đoàn người sắt" is "Doraemon: Nobita và Binh Đoàn Người Sắt".
const inSeries = (title) => {
  const said = plain(title).trim().split(' ');
  return (c) => c.names.some((name) => {
    let found = 0;
    for (const word of plain(name).trim().split(' ')) if (word === said[found]) found++;
    return found === said.length;
  });
};

const labelOf = (c) => c.title + (c.year ? ' ' + c.year : '');
const open = (c) => ({ directReply: 'Em mở phim ' + labelOf(c) + '.',
  command: { action: 'VOICE_CMD_NAVIGATE_TO_WATCH', payload: c.payload } });
const choose = (list, query) => ({ action: 'VOICE_CMD_CHOOSE', payload: {
  query,
  choices: list.slice(0, 3).map((c) => ({ ...c.payload, title: labelOf(c) })),
  more: list.slice(3, 12).map((c) => ({ ...c.payload, title: labelOf(c) })),
} });

async function findTitle(args, context) {
  const title = String(args.movie_name || '').trim().slice(0, 120).replace(/ mà có (?=\S)/iu, ' ');
  if (!title) return { directReply: 'Bạn muốn xem phim nào?' };
  const wanted = splitTitle(title);
  const hinted = wanted.year || wanted.newest;
  const [whole, base] = await Promise.all([
    rankTitles(title, args, context), hinted ? rankTitles(wanted.name, args, context, 100) : null]);
  // A film may really be called "2012" or "Blade Runner 2049".
  if (!hinted || whole.filter((c) => c.score === 1).length === 1) return pickTitle(title, whole);

  const series = base.filter(inSeries(wanted.name));
  if (!series.length) return pickTitle(wanted.name, base);
  const top = Math.max(...series.map((c) => c.year || 0));
  const latest = series.filter((c) => (c.year || 0) === top);
  const inYear = series.filter((c) => c.year === wanted.year);
  if (wanted.year && !inYear.length) {
    return {
      directReply: 'CinePhine không có ' + wanted.name + ' năm ' + wanted.year + '. Mới nhất là ' + labelOf(latest[0]) + ', bạn muốn xem không?',
      command: choose(latest.slice(0, 1), wanted.name),
    };
  }
  const found = wanted.year ? inYear : latest;
  const same = found.filter((c) => c.score === 1);
  if (found.length === 1 || same.length === 1) return open(same[0] || found[0]);
  return listTitles(found, wanted.name);
}

async function rankTitles(title, args, context, limit = 20) {
  const query = fold(title);
  const { data = [] } = await movieService.search(title, { limit });
  const recent = Array.isArray(context.recent_ids) ? context.recent_ids.slice(0, 8) : [];
  return data.filter(m => !m.isHidden).map(m => {
    const card = toMovieCard(m);
    const names = [card.title, card.englishTitle, m.originalName, m.otherName, ...(Array.isArray(m.aliases) ? m.aliases : [])];
    const known = names.filter(Boolean).map(name => fold(String(name)));
    const score = Math.max(...known.map(name => similarity(query, name)));
    const bonus = recent.includes(card.id) || context.movie_id === card.id ? 0.05 : 0;
    const payload = { id: card.id };
    if (Number.isInteger(args.episode_number) && args.episode_number > 0) payload.ep = args.episode_number;
    if (['vietsub', 'long-tieng', 'thuyet-minh'].includes(args.audio_type)) payload.audio = args.audio_type;
    return { title: card.title, year: card.year, payload, names: known, score, rank: score + bonus };
  }).sort((a, b) => b.rank - a.rank);
}

function listTitles(list, title) {
  return {
    directReply: list.length === 1 ? 'Bạn muốn xem ' + labelOf(list[0]) + ' đúng không?'
      : (list.length > 3 ? 'Có ' + list.length + ' phim, vài phim là ' : 'Có ') + list.slice(0, 3).map(labelOf).join(', ')
        + '. Bạn chọn phim thứ mấy?',
    command: choose(list, title),
  };
}

function pickTitle(title, candidates) {
  const exact = candidates.filter(c => c.score === 1);
  if (exact.length === 1) return open(exact[0]);
  const named = inSeries(title);
  // Films that only look alike are for a misheard title, when no film holds its words.
  const holding = candidates.filter(named);
  const options = (holding.length ? holding : candidates.filter(c => c.score >= 0.48)).slice(0, 12);
  if (!options.length) {
    return { directReply: 'Bạn chọn phim trong kết quả tìm kiếm nhé.', command: {
      action: 'VOICE_CMD_NAVIGATE', payload: { destination: 'SEARCH', search_query: title },
    } };
  }
  return listTitles(options, title);
}

const { complete } = require('./llm');
const { runAgent } = require('./chat');
const userService = require('./user.service');
const voices = { 'long tieng': 'long-tieng', 'thuyet minh': 'thuyet-minh', vietsub: 'vietsub', 'phu de': 'vietsub' };
const preferencePrefix = 'Ưu tiên âm thanh: ';

function preferredAudio(user) {
  const note = user?.chatMemory?.slice().reverse().find(item => item.startsWith(preferencePrefix));
  return note && voices[fold(note.slice(preferencePrefix.length))];
}

function voiceReply(reply, commands = []) {
  return { success: true, reply, commands };
}

async function resume(user, yesterday) {
  if (!user?.id) return voiceReply('Bạn cần đăng nhập để xem tiếp phim.');
  const { data } = await userService.getContinueWatching(user.id, { limit: 30 });
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  const target = date.format(Date.now() - 86400000);
  const item = data.find(row => row.movieId?.id && (!yesterday ||
    (row.lastWatchedAt && date.format(new Date(row.lastWatchedAt)) === target)));
  if (!item) return voiceReply('Em chưa tìm thấy phim đang xem dở.');
  return voiceReply('Em mở tiếp ' + item.movieId.title + '.', [{
    action: 'VOICE_CMD_NAVIGATE_TO_WATCH',
    payload: { id: item.movieId.id, ep: item.episodeId?.episodeId || 1,
      audio: item.episodeId?.audioType, resume: item.watchTime || 0 },
  }]);
}

// Accents tell a kind of film ("phim hài") from a title ("Hai Phượng").
const DESCRIBED = /^(?:tìm |cho .* )?phim (?:(?:mới|hay|vui|buồn)(?:\s|$)|.*(?:hài|hàn quốc|tình cảm|hành động|kinh dị|năm nay|mới nhất|\d+ phút)(?:[\s.,!?]|$))/u;

const RANKINGS = [
  { kind: 'views', label: 'Nhiều lượt xem nhất', said: /(?:nhieu|cao) (?:\S+ )?(?:luot xem|luot view|view|nguoi xem)\b.*\bnhat\b|(?:luot xem|view) (?:nhieu|cao) nhat|xem nhieu(?: nhat)?\b|noi tieng nhat/,
    get: (n, filter) => movieService.getMostViewed(n, filter) },
  { kind: 'rated', label: 'Được đánh giá cao nhất', said: /(?:danh gia|diem) (?:\S+ )?cao nhat|\bhay nhat/, get: (n, filter) => movieService.getTopRated(n, filter) },
  { kind: 'hot', label: 'Đang hot nhất', said: /\bhot\b|thinh hanh|\btrending\b/, get: (n, filter) => movieService.getTrending(n, filter) },
  { kind: 'new', label: 'Mới nhất', said: /\bmoi nhat/, get: (n, filter) => movieService.getNewReleases(n, filter) },
];
// Everything a request for a top film may hold besides the ranking. Any other word is a title or a filter.
const PLAIN_WORDS = new Set(('timi oi hey mo xem bat phat coi chieu tim kiem cho toi minh em anh muon giup cai bo phim nao ma co la duoc dang trong tren o cua web '
  + 'trang nay he thong cinephine nguoi hien tai bay gio di nhe nha luon dum voi a top cac nhung may gi the nhat nhieu cao luot view danh gia diem hay '
  + 'hot thinh hanh trending noi tieng moi le').split(' '));
const isOpening = (text) => /^(?:(?:timi|hey|oi|toi|minh|em|anh|muon|hay|giup) )*(?:mo|xem|bat|phat|coi|chieu) /.test(text) && !/\b(?:may|nhung|cac|top|danh sach)\b/.test(text);

async function topFilms(text, ranking) {
  if (text.split(' ').some((word) => !PLAIN_WORDS.has(word))) return null;
  const type = /\bphim bo\b/.test(text) ? 'series' : /\bphim le\b/.test(text) ? 'single' : null;
  const { data } = await ranking.get(6, type ? { type } : {});
  const movies = data.map(toMovieCard).filter(Boolean).slice(0, 3).map(({ id, title }) => ({ id, title }));
  if (!movies.length) return null;
  if (isOpening(text)) {
    return voiceReply('Em mở ' + movies[0].title + ', phim ' + ranking.label.toLowerCase() + '.',
      [{ action: 'VOICE_CMD_NAVIGATE_TO_WATCH', payload: { id: movies[0].id } }]);
  }
  return { ...voiceReply(ranking.label + ' là ' + movies.map((m) => m.title).join(', ') + '. Bạn chọn phim thứ mấy?'), chat: true, movies };
}

async function conversation(text, context, history, user) {
  const normalized = fold(text).replace(/[.,!?]+$/g, '');
  const preference = normalized.match(/^(?:(?:anh|em|toi|minh) )?(?:thich|uu tien|nho|ghi nho|hay nho|tu nay|luon)(?: .*?)? (long tieng|thuyet minh|vietsub|phu de)(?: hon| nhe)?$/);
  if (preference && !/\b(?:khong|dung|bo)\b/.test(normalized)) {
    if (!user?.id) return voiceReply('Bạn đăng nhập để em ghi nhớ sở thích nhé.');
    const label = { 'long-tieng': 'lồng tiếng', 'thuyet-minh': 'thuyết minh', vietsub: 'Vietsub' }[voices[preference[1]]];
    const out = await executeTool('update_memory', { action: 'add', note: preferencePrefix + label }, { userId: user.id });
    return { ...voiceReply(out.result.ok ? 'Em sẽ ưu tiên bản ' + label + '.' : 'Em chưa lưu được sở thích.'),
      preferredAudio: out.result.ok ? voices[preference[1]] : preferredAudio(user) };
  }
  if (/^(?:mo|xem|phat|cho .* xem) (?:tiep (?:bo )?phim|(?:lai |tiep )?(?:bo )?phim (?:.* )?(?:xem do|xem gan nhat|xem hom qua)|(?:lai |tiep )?(?:bo )?phim hom qua)(?: nhe| di)?$/.test(normalized)) {
    return resume(user, normalized.includes('hom qua'));
  }
  const ranking = RANKINGS.find((r) => r.said.test(normalized));
  const top = ranking && await topFilms(normalized, ranking);
  if (top) return top;
  // "Phim Hàn Quốc nhiều lượt xem nhất" needs filters, and "Harry Potter mới nhất" is one series.
  const filtered = ranking && ranking.kind !== 'new' && /nhất/u.test(text.normalize('NFC').toLowerCase());
  const add = /^(?:them|luu|bo sung) .*xem sau(?: nhe| di)?$/.test(normalized) &&
    !/\b(?:khong|dung|hay la)\b/.test(normalized) && !text.trim().endsWith('?');
  if (!add && !filtered && !context.chat_followup && !/\b(goi y|de xuat|tu van|chon giup|hop gu|dien vien|dao dien|the loai|xem gi|phim gi|lich su xem|danh sach xem sau|phim yeu thich|nap xu|cinephine|khac di|phim tuong tu|thong tin phim|phim nao|tim cho|tim giup|lam sao|huong dan)\b/.test(normalized)
    && !DESCRIBED.test(text.normalize('NFC').toLowerCase())) return null;

  // Voice turns share the catalogue tools and profile, but never append to a text chat.
  const session = {
    messages: history,
    shownMovieIds: Array.isArray(context.shown_ids) ? context.shown_ids.filter(id => /^[a-f0-9]{24}$/i.test(id)).slice(-30) : [],
    addMessage() {},
  };
  const result = await runAgent({
    userId: user?.id || null, message: text, metadata: { page: context.current_path, movieId: context.movie_id },
    deps: { chatModel: { findOrCreateSession: async () => session }, voice: true, allowWatchlist: add },
  });
  const movies = result.movies.slice(0, 3).map(({ id, title }) => ({ id, title }));
  const open = result.actions.find(a => a.type === 'navigate' && /^\/(?:watch|movie)\/[a-f0-9]{24}$/i.test(a.path));
  if (/^(?:mo|xem|phat|bat) /.test(normalized) && open && movies.some(m => open.path.endsWith('/' + m.id))) {
    return voiceReply('Em mở phim ngay.', [{ action: 'VOICE_CMD_NAVIGATE_TO_WATCH', payload: { id: open.path.split('/').pop() } }]);
  }
  if (filtered && movies.length && isOpening(normalized)) {
    return voiceReply('Em mở ' + movies[0].title + '.', [{ action: 'VOICE_CMD_NAVIGATE_TO_WATCH', payload: { id: movies[0].id } }]);
  }
  const answer = result.answer.replace(/[*#_]/g, '').slice(0, 420);
  const listing = movies.length && !add && !/\b(thong tin|dien vien|noi dung|dao dien)\b/.test(normalized);
  // One film is a yes or no question, which the page answers through its pending choice.
  if (listing && movies.length === 1) {
    return { ...voiceReply('Em gợi ý ' + movies[0].title + '. Bạn có muốn xem không?',
      [{ action: 'VOICE_CMD_CHOOSE', payload: { choices: movies } }]), chat: true };
  }
  const reply = listing ? 'Em gợi ý ' + movies.map(m => m.title).join(', ') + '. Bạn chọn phim thứ mấy?' : answer;
  return { ...voiceReply(reply), chat: true, movies };
}

const PICK_TOOL = [{ type: 'function', function: {
  name: 'choose_film',
  description: 'Chọn một phim trong danh sách theo lời người dùng.',
  parameters: { type: 'object', properties: { number: { type: 'integer', description: 'Số thứ tự trong danh sách' } }, required: ['number'] },
} }];

// Which film of the list the user means, as its number, or null when it is none of them.
async function pickFromList(text, choices, ask = complete) {
  const titles = choices.slice(0, 12).map((c) => c?.title);
  if (!titles.length || !titles.every((title) => title && typeof title === 'string')) return null;
  const result = await ask({
    scope: 'TIMI',
    messages: [
      { role: 'system', content: 'Trợ lý vừa đọc danh sách phim sau, số ở cuối tên là năm:\n'
        + titles.map((title, i) => (i + 1) + '. ' + title.slice(0, 120)).join('\n')
        + '\nCâu của người dùng đến từ micro nên có thể sai chính tả, và năm có thể đọc bằng chữ. Nếu câu đó chỉ đúng một phim trong danh sách '
        + '(theo năm, một phần tên, cũ nhất, mới nhất, vị trí...) thì gọi choose_film. Nếu không rõ hoặc họ muốn phim khác thì KHÔNG gọi tool.' },
      { role: 'user', content: text },
    ],
    tools: PICK_TOOL,
    tool_choice: 'auto',
    max_tokens: 60,
    temperature: 0,
  });
  try {
    const { number } = JSON.parse(result.toolCalls[0].function.arguments);
    return Number.isInteger(number) && number >= 1 && number <= titles.length ? number : null;
  } catch { return null; }
}

module.exports = { findTitle, pickFromList, conversation, preferredAudio };
