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

async function findTitle(args, context) {
  const title = String(args.movie_name || '').trim().slice(0, 120);
  if (!title) return { directReply: 'Bạn muốn xem phim nào?' };
  const query = fold(title);
  const { data = [] } = await movieService.search(title, { limit: 6 });
  const recent = Array.isArray(context.recent_ids) ? context.recent_ids.slice(0, 8) : [];
  const candidates = data.filter(m => !m.isHidden).map(m => {
    const card = toMovieCard(m);
    const names = [card.title, card.englishTitle, m.originalName, m.otherName, ...(Array.isArray(m.aliases) ? m.aliases : [])];
    const score = Math.max(...names.filter(Boolean).map(name => similarity(query, fold(String(name)))));
    const bonus = recent.includes(card.id) || context.movie_id === card.id ? 0.05 : 0;
    const payload = { id: card.id };
    if (Number.isInteger(args.episode_number) && args.episode_number > 0) payload.ep = args.episode_number;
    if (['vietsub', 'long-tieng', 'thuyet-minh'].includes(args.audio_type)) payload.audio = args.audio_type;
    return { title: card.title, year: card.year, payload, score, rank: score + bonus };
  }).sort((a, b) => b.rank - a.rank);
  const exact = candidates.filter(c => c.score === 1);
  if (exact.length === 1) {
    const movie = exact[0];
    return { directReply: 'Em mở phim ' + movie.title + '.', command: { action: 'VOICE_CMD_NAVIGATE_TO_WATCH', payload: movie.payload } };
  }
  const options = candidates.filter(c => c.score >= 0.48).slice(0, 3);
  if (!options.length) {
    return { directReply: 'Bạn chọn phim trong kết quả tìm kiếm nhé.', command: {
      action: 'VOICE_CMD_NAVIGATE', payload: { destination: 'SEARCH', search_query: title },
    } };
  }
  const label = c => c.title + (c.year ? ' ' + c.year : '');
  return {
    directReply: options.length === 1 ? 'Bạn muốn xem ' + label(options[0]) + ' đúng không?'
      : 'Bạn chọn phim thứ mấy trong danh sách ' + options.map(label).join(', ') + '?',
    command: { action: 'VOICE_CMD_CHOOSE', payload: { choices: options.map(c => c.payload) } },
  };
}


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
  const add = /^(?:them|luu|bo sung) .*xem sau(?: nhe| di)?$/.test(normalized) &&
    !/\b(?:khong|dung|hay la)\b/.test(normalized) && !text.trim().endsWith('?');
  if (!add && !context.chat_followup && !/\b(goi y|de xuat|tu van|chon giup|hop gu|dien vien|dao dien|the loai|xem gi|phim gi|lich su xem|danh sach xem sau|phim yeu thich|nap xu|cinephine|khac di|phim tuong tu|thong tin phim|phim nao|tim cho|tim giup|lam sao|huong dan)\b/.test(normalized)
    && !/^(?:tim |cho .* )?phim .*\b(hai|han quoc|tinh cam|hanh dong|phut|kinh di|nam nay|moi)\b/.test(normalized)) return null;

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
  const answer = result.answer.replace(/[*#_]/g, '').slice(0, 420);
  const listing = movies.length && !add && !/\b(thong tin|dien vien|noi dung|dao dien)\b/.test(normalized);
  const reply = listing ? 'Em gợi ý ' + movies.map(m => m.title).join(', ') + '. Bạn chọn phim thứ mấy?' : answer;
  return { ...voiceReply(reply), chat: true, movies };
}

module.exports = { findTitle, conversation, preferredAudio };
