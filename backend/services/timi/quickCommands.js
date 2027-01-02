// Fixed phrases Timi understands without an LLM.
function normalizeVoiceText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function getVoiceTokens(transcript) {
  const originalTokens = String(transcript || '').trim().split(/\s+/).filter(Boolean);
  const normalizedTokens = originalTokens.map((token) =>
    normalizeVoiceText(token).replace(/^[^\w-]+|[^\w-]+$/g, ''),
  );

  const leadingFillers = new Set(['timi', 'hey', 'oi', 'lam', 'on', 'giup', 'minh', 'hay', 'cho', 'toi', 'em', 'muon']);
  let startIndex = 0;
  while (startIndex < normalizedTokens.length && leadingFillers.has(normalizedTokens[startIndex])) {
    startIndex += 1;
  }

  return {
    originalTokens: originalTokens.slice(startIndex),
    normalizedTokens: normalizedTokens.slice(startIndex),
  };
}

function startsWithTokens(tokens, pattern) {
  if (tokens.length < pattern.length) return false;
  return pattern.every((token, index) => tokens[index] === token);
}

function findPhraseIndex(tokens, pattern, startIndex = 0) {
  if (!pattern || pattern.length === 0 || tokens.length < pattern.length) return -1;

  for (let index = startIndex; index <= tokens.length - pattern.length; index += 1) {
    if (pattern.every((token, offset) => tokens[index + offset] === token)) {
      return index;
    }
  }

  return -1;
}

function hasPhrase(tokens, pattern) {
  return findPhraseIndex(tokens, pattern) !== -1;
}

function hasAnyPhrase(tokens, patterns) {
  return patterns.some((pattern) => hasPhrase(tokens, pattern));
}

function createControlToolCall(action, payload = {}) {
  return createDeterministicToolCall('control_player', { action, ...payload });
}

function cleanMovieQueryFromTokens(tokens) {
  let end = tokens.length;
  const trailingFillers = new Set(['di', 'nhe', 'nha', 'voi', 'a']);

  while (end > 0) {
    const normalized = normalizeVoiceText(tokens[end - 1]).replace(/^[^\w-]+|[^\w-]+$/g, '');
    if (!trailingFillers.has(normalized)) break;
    end -= 1;
  }

  return tokens
    .slice(0, end)
    .join(' ')
    .replace(/ (?:giúp|giùm|dùm)(?: (?:tôi|mình|em|anh))?$/iu, '')
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .replace(/[.!?]+$/g, '')
    .trim()
    .slice(0, 120);
}

function createDeterministicToolCall(name, args) {
  return {
    type: 'function',
    function: {
      name,
      arguments: JSON.stringify(args),
    },
  };
}

function parseAudioHint(tokens, index) {
  if (tokens[index] === 'long' && tokens[index + 1] === 'tieng') {
    return { audioType: 'long-tieng', nextIndex: index + 2 };
  }

  if (tokens[index] === 'thuyet' && tokens[index + 1] === 'minh') {
    return { audioType: 'thuyet-minh', nextIndex: index + 2 };
  }

  if (tokens[index] === 'vietsub') {
    return { audioType: 'vietsub', nextIndex: index + 1 };
  }

  if (tokens[index] === 'phu' && tokens[index + 1] === 'de') {
    return { audioType: 'vietsub', nextIndex: index + 2 };
  }

  return { audioType: null, nextIndex: index };
}

function findAudioHint(tokens) {
  for (let index = 0; index < tokens.length; index += 1) {
    const audioHint = parseAudioHint(tokens, index);
    if (audioHint.audioType) return audioHint.audioType;
  }

  return null;
}

function parseOpenMovieCommand(originalTokens, normalizedTokens, startIndex) {
  const args = {};
  const words = originalTokens.slice(startIndex);
  const tokens = normalizedTokens.slice(startIndex);
  const strip = (i, count) => {
    words.splice(i, count);
    tokens.splice(i, count);
  };
  const episode = tokens.indexOf('tap');
  const count = episode === -1 ? null : parseCount(tokens, episode + 1);
  if (count) {
    args.episode_number = count.value;
    strip(episode, count.length + 1);
  }
  for (let i = 0; i < tokens.length; i++) {
    const hint = parseAudioHint(tokens, i);
    if (hint.audioType && (i === 0 || hint.nextIndex === tokens.length)) {
      args.audio_type = hint.audioType;
      const from = tokens[i - 1] === 'ban' ? i - 1 : i;
      strip(from, hint.nextIndex - from);
      break;
    }
  }
  if (tokens[0] === 'phim') strip(0, 1);
  const movieName = cleanMovieQueryFromTokens(words);
  if (!movieName) return null;

  const normalizedMovieName = normalizeVoiceText(movieName);
  if (['tiep', 'len', 'di', 'nhe', 'nha', 'tieng', 'video'].includes(normalizedMovieName)) return null;
  // The film on screen, not a title.
  if (/^(?:cai )?(?:bo )?(?:phim |video )?(?:hien tai|nay|dang (?:xem|mo|chieu|phat))(?: (?:len|lai|tiep))?$/.test(normalizedMovieName)) return null;

  return { movie_name: movieName, ...args };
}

function findCommandStart(normalizedTokens, patterns) {
  for (const pattern of patterns) {
    if (startsWithTokens(normalizedTokens, pattern)) {
      return pattern.length;
    }
  }
  return -1;
}

const DIGITS = { mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, sau: 6, bay: 7, tam: 8, chin: 9 };

// Read one number, including spoken tens such as "hai muoi lam". "lam" only counts
// after "muoi", so the verb in "Tap Lam Nguoi Xau" is not an episode number.
function parseCount(tokens, index) {
  const token = tokens[index];
  if (/^\d+$/.test(token || '')) return Number(token) ? { value: Number(token), length: 1 } : null;
  const tensLength = token === 'muoi' ? 1 : DIGITS[token] && tokens[index + 1] === 'muoi' ? 2 : 0;
  if (!tensLength) return DIGITS[token] ? { value: DIGITS[token], length: 1 } : null;
  const last = tokens[index + tensLength];
  const ones = last === 'lam' ? 5 : DIGITS[last] || 0;
  return { value: (tensLength === 2 ? DIGITS[token] : 1) * 10 + ones, length: tensLength + (ones ? 1 : 0) };
}

function findEpisodeNumber(tokens) {
  for (let index = 0; index < tokens.length - 1; index += 1) {
    const count = tokens[index] === 'tap' && parseCount(tokens, index + 1);
    if (count) return count.value;
  }

  return null;
}

const UNIT_SECONDS = { tieng: 3600, gio: 3600, phut: 60, minute: 60, minutes: 60, giay: 1, second: 1, seconds: 1 };

// Return null when a number cannot be tied to a unit, so the caller asks again.
function parseDurationSeconds(tokens) {
  let total = 0;
  let lastUnit = null;

  for (let index = 0; index < tokens.length; index += 1) {
    if (tokens[index] === 'nua' && UNIT_SECONDS[tokens[index + 1]]) {
      total += UNIT_SECONDS[tokens[index + 1]] / 2;
      index += 1;
      continue;
    }
    const count = parseCount(tokens, index);
    if (!count) continue;

    index += count.length;
    const unit = UNIT_SECONDS[tokens[index]];
    if (unit) {
      total += count.value * unit;
      lastUnit = unit;
      if (tokens[index + 1] === 'ruoi') total += unit / 2;
    } else if (lastUnit > 1) {
      // "1 tieng 20" and "1 phut 30" leave out the smaller unit.
      total += count.value * lastUnit / 60;
      lastUnit = null;
    } else if (!tokens.some((token) => UNIT_SECONDS[token])) {
      return count.value;
    } else {
      return null;
    }
  }

  return total > 0 ? total : null;
}

// "phut 30" is a mark on the timeline, "30 phut" is a duration.
function parseMinuteMark(tokens) {
  const start = tokens.indexOf('phut');
  if (start === -1 || tokens.slice(0, start).some((_, index) => parseCount(tokens, index))) return null;
  const rest = tokens.slice(start + 1).filter((token) => token !== 'thu');
  const minutes = parseCount(rest, 0);
  if (!minutes) return null;
  const tail = rest.slice(minutes.length);
  const seconds = parseCount(tail, tail[0] === 'giay' ? 1 : 0);
  return minutes.value * 60 + (tail.includes('giay') && seconds ? seconds.value : 0);
}

function buildSeekToolCall(normalizedTokens) {
  const hasSeekIntent = hasAnyPhrase(normalizedTokens, [
    ['tua'],
    ['lui'],
    ['quay', 'lai'],
    ['ve', 'dau'],
    ['den', 'giua'],
    ['toi', 'giua'],
    ['den', 'cuoi'],
    ['toi', 'cuoi'],
  ]);

  if (!hasSeekIntent) return null;

  if (hasPhrase(normalizedTokens, ['giua', 'phim']) || hasPhrase(normalizedTokens, ['toi', 'giua']) || hasPhrase(normalizedTokens, ['den', 'giua'])) {
    return createDeterministicToolCall('seek_video', { position: 'MIDDLE' });
  }

  if (hasPhrase(normalizedTokens, ['cuoi', 'phim']) || hasPhrase(normalizedTokens, ['toi', 'cuoi']) || hasPhrase(normalizedTokens, ['den', 'cuoi'])) {
    return createDeterministicToolCall('seek_video', { position: 'END' });
  }

  if (hasPhrase(normalizedTokens, ['dau', 'phim']) || hasPhrase(normalizedTokens, ['ve', 'dau']) || hasPhrase(normalizedTokens, ['tu', 'dau'])) {
    return createDeterministicToolCall('seek_video', { position: 'BEGINNING' });
  }

  const time = parseMinuteMark(normalizedTokens);
  if (time !== null) return createDeterministicToolCall('seek_video', { time });

  // "den 30 phut" can mean a mark or a duration.
  const durationSeconds = hasPhrase(normalizedTokens, ['den']) ? null : parseDurationSeconds(normalizedTokens);
  if (!durationSeconds) return null;

  const isBackward = hasAnyPhrase(normalizedTokens, [
    ['lui'],
    ['quay', 'lai'],
    ['tua', 'lai'],
    ['nguoc'],
  ]);

  return createDeterministicToolCall('seek_video', {
    seconds: isBackward ? -durationSeconds : durationSeconds,
  });
}

// A title follows "mở/xem/tìm ... phim", so a negative word there is a name, not a refusal.
function isRefusal(transcript) {
  const command = transcript.trim().replace(/^((?:(?:hey|timi|ơi|hãy|cho|giúp|anh|em|tôi|mình)[\s,]+)*(?:mở|bật|xem|coi|phát|tìm)\s(?:.*?\s)?phim\s).*/iu, '$1');
  return /^(?:dung co|khong|thoi dung)\b/.test(normalizeVoiceText(command)) || /(?:^|\s)đừng(?:\s|$)/iu.test(command);
}

const COMMENT_START = /^(?:(?:dang|viet|gui|de lai) (?:(?:giup|gium|dum|ho|cho|toi|minh|em|1|mot|cai|cau|them) )*)?(?:binh luan|comment)(?= |$)/;
// Accents matter here: "hộ" asks for help, "họ" starts a comment.
const ASKING = [
  /^(?:(?:giúp|giùm|dùm|hộ)(?: cho)?(?: (?:tôi|mình|em|anh|chị))?|cho tôi(?! (?:xin|hỏi|biết)(?: |$))|vào (?:bộ )?phim này)(?=[\s,:]|$)[\s,:]*/iu,
  /^(?:(?:cho|vào|về) (?:bộ )?phim này )?(?:cho (?:tôi|mình|em) )?(?:(?:với )?nội dung )?(?:là|rằng)(?: là)?(?=[\s,:]|$)[\s,:]*/iu,
  /^(?:đi|nhé|nha|với|ạ|[\s.,:!])+$/iu,
];

function interactionIntent({ originalTokens, normalizedTokens }) {
  const start = normalizedTokens.join(' ').match(COMMENT_START)?.[0].split(' ').length;
  if (start) {
    const spoken = originalTokens.slice(start).join(' ').normalize('NFC').replace(/^[\s,:]+/, '');
    const content = ASKING.reduce((text, words) => text.replace(words, ''), spoken);
    return { action: 'COMMENT', ...(content ? { comment_text: content } : {}) };
  }
  if (/^(?:(?:yeu )?thich phim|luu phim|them (?:phim (?:nay )?)?(?:vao )?(?:danh sach )?yeu thich)(?: nay| vao tu| di| nhe)*$/.test(normalizedTokens.join(' '))) {
    return { action: 'FAVORITE' };
  }
  if (/^(?:bo|huy|xoa|go) (?:(?:yeu )?thich(?: phim)?|(?:phim (?:nay )?)?(?:khoi )(?:danh sach )?(?:phim )?yeu thich)(?: nay| di| nhe)*$/.test(normalizedTokens.join(' '))) {
    return { action: 'UNFAVORITE' };
  }
}

// The fixed rules below look for a few words anywhere. These words mean the request
// holds more than such a rule can carry, so the LLM should read the whole sentence.
const BROWSE = /^(?:mo|xem|vao|bat|coi|phat) (?:trang|muc|tab|the loai|quoc gia|lich su|danh sach|binh luan)\b/;
const DETAILED = /\b(?:trang|web|phan tram|toc do|chat luong|phan giai|gioi thieu|intro|binh luan|cuoi cung|duoi cung|tren cung)\b|%|\b(?:am luong|tieng|loa) (?:len|xuong|con|them|bot|o|ve|muc|toi(?! da)|den)\b/;

function buildDeterministicVoiceToolCalls(transcript) {
  const { originalTokens, normalizedTokens } = getVoiceTokens(transcript);
  if (normalizedTokens.length === 0) return [];

  const interaction = interactionIntent({ originalTokens, normalizedTokens });
  if (interaction) return [createDeterministicToolCall('interact_current_movie', interaction)];

  const searchStart = findCommandStart(normalizedTokens, [
    ['tim', 'kiem', 'phim'],
    ['tim', 'phim'],
    ['tim', 'kiem'],
    ['search', 'phim'],
    ['search'],
    ['tim'],
  ]);

  if (searchStart !== -1) {
    const searchQuery = cleanMovieQueryFromTokens(originalTokens.slice(searchStart));
    if (!searchQuery) return [];
    return [createDeterministicToolCall('navigate', {
      destination: 'SEARCH',
      search_query: searchQuery,
    })];
  }

  const page = normalizedTokens.join(' ').replace(/^(?:mo|ve|vao|quay lai) /, '').replace(/ (?:di|nhe|nha)$/, '');
  if (['trang chu', 'nha', 'home'].includes(page)) {
    return [createDeterministicToolCall('navigate', { destination: 'HOME' })];
  }
  if (['tai khoan', 'profile', 'ho so', 'trang ca nhan', 'ca nhan'].includes(page)) {
    return [createDeterministicToolCall('navigate', { destination: 'PROFILE' })];
  }
  if (['trang tim kiem', 'tim kiem'].includes(page)) {
    return [createDeterministicToolCall('navigate', { destination: 'SEARCH', search_query: '' })];
  }

  const said = normalizedTokens.join(' ');
  if (BROWSE.test(said)) return [];

  const openStart = findCommandStart(normalizedTokens, [
    ['mo', 'phim'],
    ['phat', 'phim'],
    ['xem', 'phim'],
    ['coi', 'phim'],
    ['bat', 'phim'],
    ['mo'],
    ['phat'],
    ['xem'],
    ['coi'],
    ['bat'],
  ]);

  if (openStart !== -1) {
    const args = parseOpenMovieCommand(originalTokens, normalizedTokens, openStart);
    if (args) {
      return [createDeterministicToolCall('play_specific_movie', args)];
    }
  }

  if (DETAILED.test(said)) return [];
  // "Cuon toi cuoi" is about the page, "keo toi phut 30" is about the film.
  if (/^(?:cuon|luot|truot|keo|scroll)\b/.test(said) && !/\b(?:phut|giay|tap)\b/.test(said)) {
    const way = said.match(/^\S+ (?:(xuong|down)|(?:len|up))$/);
    return way ? [createDeterministicToolCall('scroll_page', { direction: way[1] ? 'DOWN' : 'UP' })] : [];
  }

  if (hasAnyPhrase(normalizedTokens, [
    ['tap', 'tiep'],
    ['tap', 'sau'],
    ['tap', 'ke'],
    ['tap', 'ke', 'tiep'],
    ['next', 'tap'],
    ['qua', 'tap'],
  ])) {
    return [createControlToolCall('NEXT_EPISODE')];
  }

  if (hasAnyPhrase(normalizedTokens, [
    ['tap', 'truoc'],
    ['previous', 'tap'],
    ['prev', 'tap'],
    ['quay', 'lai', 'tap'],
  ])) {
    return [createControlToolCall('PREV_EPISODE')];
  }

  const episodeNumber = findEpisodeNumber(normalizedTokens);
  if (episodeNumber) {
    return [createControlToolCall('CHANGE_EPISODE', { episode_number: episodeNumber })];
  }

  const audioType = findAudioHint(normalizedTokens);
  if (audioType && hasAnyPhrase(normalizedTokens, [
    ['doi'],
    ['chuyen'],
    ['sang'],
    ['bat'],
    ['mo'],
  ])) {
    return [createControlToolCall('CHANGE_AUDIO', { audio_type: audioType })];
  }

  const seekToolCall = buildSeekToolCall(normalizedTokens);
  if (seekToolCall) return [seekToolCall];

  if (hasAnyPhrase(normalizedTokens, [
    ['cuon', 'xuong'],
    ['luot', 'xuong'],
    ['truot', 'xuong'],
    ['keo', 'xuong'],
    ['scroll', 'down'],
    ['xuong', 'duoi'],
  ])) {
    return [createDeterministicToolCall('scroll_page', { direction: 'DOWN' })];
  }

  if (hasAnyPhrase(normalizedTokens, [
    ['cuon', 'len'],
    ['luot', 'len'],
    ['truot', 'len'],
    ['keo', 'len'],
    ['scroll', 'up'],
    ['len', 'tren'],
  ])) {
    return [createDeterministicToolCall('scroll_page', { direction: 'UP' })];
  }

  if (hasAnyPhrase(normalizedTokens, [
    ['tat', 'tieng'],
    ['mute'],
    ['im', 'lang'],
  ])) {
    return [createControlToolCall('MUTE')];
  }

  if (hasAnyPhrase(normalizedTokens, [
    ['bat', 'tieng'],
    ['mo', 'tieng'],
    ['unmute'],
  ])) {
    return [createControlToolCall('UNMUTE')];
  }

  if (hasAnyPhrase(normalizedTokens, [
    ['am', 'luong', 'toi', 'da'],
    ['max', 'volume'],
    ['het', 'co'],
    ['to', 'nhat'],
  ])) {
    return [createControlToolCall('MAX_VOLUME')];
  }

  if (hasAnyPhrase(normalizedTokens, [
    ['tang', 'am', 'luong'],
    ['tang', 'tieng'],
    ['to', 'len'],
    ['volume', 'up'],
  ])) {
    return [createControlToolCall('VOLUME_UP')];
  }

  if (hasAnyPhrase(normalizedTokens, [
    ['giam', 'am', 'luong'],
    ['giam', 'tieng'],
    ['nho', 'lai'],
    ['volume', 'down'],
  ])) {
    return [createControlToolCall('VOLUME_DOWN')];
  }

  if (hasAnyPhrase(normalizedTokens, [['toan', 'man', 'hinh'], ['fullscreen']])
    && hasAnyPhrase(normalizedTokens, [['tat'], ['thoat'], ['dong'], ['bo']])) {
    return [createControlToolCall('EXIT_FULLSCREEN')];
  }

  if (hasAnyPhrase(normalizedTokens, [
    ['toan', 'man', 'hinh'],
    ['full', 'man', 'hinh'],
    ['fullscreen'],
    ['phong', 'to'],
  ])) {
    return [createControlToolCall('FULLSCREEN')];
  }

  if (hasAnyPhrase(normalizedTokens, [
    ['tam', 'dung'],
    ['dung', 'phim'],
    ['dung', 'lai'],
    ['ngung'],
    ['pause'],
    ['tat', 'phim'],
  ])) {
    return [createControlToolCall('PAUSE')];
  }

  if (hasAnyPhrase(normalizedTokens, [
    ['phat', 'tiep'],
    ['tiep', 'tuc'],
    ['chay', 'tiep'],
    ['play'],
    ['bat', 'phim'],
    ['mo', 'video'],
  ])) {
    return [createControlToolCall('PLAY')];
  }

  return [];
}

module.exports = {
  normalizeVoiceText, getVoiceTokens, isRefusal, interactionIntent, buildSeekToolCall, buildDeterministicVoiceToolCalls,
};
