const movieService = require('./movie.service');
const { fold, toMovieCard } = require('./chat/tools');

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

module.exports = { findTitle };
