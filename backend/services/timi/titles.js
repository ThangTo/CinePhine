const movieService = require('../movie.service');
const { fold, toMovieCard } = require('../agent/movieTools');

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

module.exports = { findTitle };
