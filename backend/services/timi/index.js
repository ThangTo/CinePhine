// One spoken sentence in, a reply and page commands out.
const { complete } = require('../llm');
const { runAgent } = require('../chat');
const userService = require('../user.service');
const movieService = require('../movie.service');
const { fold, toMovieCard, executeTool } = require('../agent/movieTools');
const { normalizeVoiceText, getVoiceTokens, isRefusal, interactionIntent, buildSeekToolCall } = require('./quickCommands');
const { TOOLS, executeToolCalls, executeDeterministicVoiceFallback } = require('./controlTools');
const { getSystemPrompt } = require('./prompt');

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

async function handleSentence({ transcript, context, history, user }) {
  // "Tìm giúp tôi phim X" is the same request as "Tìm phim X".
  transcript = transcript.trim().replace(/((?:^|\s)tìm(?: kiếm)?) (?:giúp|cho) (?:tôi|mình|em|anh) (?=(?:bộ )?phim )/iu, '$1 ');
  context._transcript = transcript;
  const normalized = normalizeVoiceText(transcript);
  const tokens = getVoiceTokens(transcript);
  const interaction = interactionIntent(tokens);
  if (interaction?.action !== 'COMMENT' && isRefusal(transcript)) {
    return { success: false, commands: [], reply: 'Dạ, em giữ nguyên.' };
  }
  if (Array.isArray(context.choices) && context.choices.length) {
    return { success: true, commands: [], choice: await pickFromList(transcript, context.choices) };
  }
  const safeHistory = Array.isArray(history) ? history.slice(-6).map(msg => ({
    role: msg?.role === 'assistant' ? 'assistant' : 'user',
    content: String(msg?.content || '').slice(0, 200),
  })) : [];
  const respond = (data) => ({ preferredAudio: preferredAudio(user), ...data });
  const savesFilm = /^(?:(?:hay|giup|cho|toi|minh|em|anh|muon) )*(?:them|luu|bo|xoa|go|dua|cho)\b.*\byeu thich\b/.test(normalized);
  if (!interaction && !savesFilm) {
    const answer = await conversation(transcript.trim(), context, safeHistory, user);
    if (answer) return respond(answer);
  }
  const simple = /^(?:(?:hey )?timi (?:oi )?)?(?:hay )?(?:mo|xem|tim|bat|dung|tua|chuyen|doi|cuon|tat|thoat|tang|giam|ve|phat|tap|thich|binh luan)\b/.test(normalized.replace(/^(?:(?:toi|minh|em|anh) )?muon /, ''))
    // "khong" inside a spoken year ("hai nghin khong tram...") is a zero, not a refusal.
    && !/\b(?:roi|va|sau do|hay la|khong|goi y)\b|[?]/.test(normalized.replace(/\bhai (?:(?:nghin|ngan) )?khong\b/g, ''));
  if (simple || interaction) {
    const matched = await executeDeterministicVoiceFallback(transcript, user, context);
    if (matched) return respond({ success: true, commands: matched.commands, reply: matched.directReply || 'Dạ được ạ!' });
  }

  if (tokens.normalizedTokens[0] === 'tua' && !buildSeekToolCall(tokens.normalizedTokens)) {
    return respond({ success: false, commands: [], reply: 'Bạn nói "tua đến phút 30" hoặc "tua thêm 30 phút" giúp em nhé.' });
  }

  // Xây dựng messages[] có conversation history
  const messages = [
    { role: 'system', content: getSystemPrompt(context, user) },
  ];
  messages.push(...safeHistory);
  messages.push({ role: 'user', content: transcript.trim() });

  const result = await complete({
    scope: 'TIMI',
    messages,
    tools: TOOLS,
    tool_choice: 'auto',
    max_tokens: 150,
    temperature: 0.3,
  });
  
  const { commands, directReply } = await executeToolCalls(result.toolCalls || [], user, context);
  const reply = directReply || result.content || (commands.length ? 'Dạ được ạ!' : 'Mình không hiểu ý bạn!');
  return respond({ success: commands.length > 0 || !!directReply, commands, reply });
}

module.exports = { handleSentence, pickFromList, conversation, preferredAudio };
