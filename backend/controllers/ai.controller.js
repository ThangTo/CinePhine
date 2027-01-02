const { complete } = require('../services/llm');
const Movie = require('../models/movie.model');
const UserFavorite = require('../models/user_favorite.model');
const { findTitle, pickFromList, conversation, preferredAudio } = require('../services/timi.service');
const { generateTtsAudio, openTtsAudio } = require('../utils/ttsUtils');
const movieService = require('../services/movie.service');

// ====================================================================
// TOOLS DEFINITION
// ====================================================================
const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'control_player',
      description: 'Điều khiển trình phát: phát/dừng, tập, âm lượng, tốc độ phát, chất lượng hình, bỏ qua giới thiệu, toàn màn hình, tiếng.',
          parameters: {
            type: 'object',
            properties: {
              action: {
                type: 'string',
                description: 'Hành động điều khiển: Mở phim/Tạm dừng/Phát lại/Qua tập...',
                enum: ['PLAY', 'PAUSE', 'NEXT_EPISODE', 'PREV_EPISODE', 'MUTE', 'UNMUTE', 'VOLUME_UP', 'VOLUME_DOWN', 'MAX_VOLUME', 'FULLSCREEN', 'EXIT_FULLSCREEN', 'CHANGE_EPISODE', 'CHANGE_AUDIO',
                  'SET_VOLUME', 'SET_SPEED', 'SET_QUALITY', 'SKIP_INTRO']
              },
              value: {
                type: 'number',
                description: 'Mức cần đặt. SET_VOLUME: phần trăm 0-120. SET_SPEED: tốc độ 0.5-2, bình thường là 1.'
              },
              change: {
                type: 'number',
                description: 'Mức tăng (+) hoặc giảm (-) so với hiện tại, dùng thay value. SET_VOLUME: phần trăm. SET_SPEED: ví dụ 0.25.'
              },
              quality: {
                type: 'string',
                description: 'Bắt buộc nếu action là SET_QUALITY. MAX = cao nhất, MIN = thấp nhất.',
                enum: ['Auto', 'MAX', 'MIN', '1080p', '720p', '480p', '360p']
              },
              episode_number: {
                type: 'number',
                description: 'Bắt buộc nếu action là CHANGE_EPISODE. Chọn tập phim mà người dùng muốn chuyển đến (vd: 3)'
              },
              audio_type: {
                type: 'string',
                description: 'Bắt buộc nếu action là CHANGE_AUDIO. Chọn kiểu âm thanh: vietsub, thuyet-minh, long-tieng',
                enum: ['vietsub', 'thuyet-minh', 'long-tieng']
              }
            },
            required: ['action']
          },
    },
  },
  {
    type: 'function',
    function: {
      name: 'seek_video',
      description: 'Tua video tiến/lùi theo số giây, HOẶC nhảy tới vị trí cụ thể (giữa phim, cuối phim, đầu phim). Nếu người dùng nói "tua tới giữa phim" thì dùng position=MIDDLE, "cuối phim" thì position=END.',
      parameters: {
        type: 'object',
        properties: {
          seconds: { type: 'number', description: 'Số giây tua tiến (+) hoặc lùi (-). Bỏ qua nếu dùng position.' },
          time: { type: 'number', description: 'Mốc thời gian tuyệt đối tính bằng giây, dùng khi người dùng nói "đến phút 30" (time=1800).' },
          position: { type: 'string', enum: ['BEGINNING', 'MIDDLE', 'END'], description: 'Vị trí nhảy tới. BEGINNING=đầu phim, MIDDLE=giữa phim, END=gần cuối phim (90%).' }
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'navigate',
      description: 'Chuyển trang. FAVORITES=phim yêu thích, WATCHLIST=danh sách xem sau, CONTINUE=đang xem dở/lịch sử xem, COINS=lịch sử coin, RECHARGE=nạp coin, FILTER=bộ lọc phim, BACK=quay lại trang trước, CATEGORY=duyệt theo thể loại/quốc gia/phim lẻ/phim bộ (điền category).',
      parameters: {
        type: 'object',
        properties: {
          destination: { type: 'string', enum: ['HOME', 'SEARCH', 'PROFILE', 'FAVORITES', 'WATCHLIST', 'CONTINUE',
            'NOTIFICATIONS', 'QUESTS', 'STREAK', 'EFFECTS', 'COINS', 'PREMIUM', 'RECHARGE', 'FILTER', 'BACK', 'CATEGORY'] },
          search_query: { type: 'string' },
          category: { type: 'string', description: 'Tên thể loại hoặc quốc gia, ví dụ "Hành Động", "Hàn Quốc", "phim bộ".' },
        },
        required: ['destination'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'scroll_page',
      description: 'Cuộn TRANG WEB (không phải tua phim). Dùng to khi người dùng nêu đích đến: cuối trang=BOTTOM, đầu trang=TOP. Dùng section khi họ nêu tên một mục trên trang (vd "chỗ phim mới cập nhật"). Dùng direction khi chỉ cuộn một đoạn.',
      parameters: {
        type: 'object',
        properties: {
          to: { type: 'string', enum: ['TOP', 'MIDDLE', 'BOTTOM', 'COMMENTS', 'EPISODES'] },
          section: { type: 'string', description: 'Tên mục đúng như người dùng nói, vd: "phim mới cập nhật", "top 10 phim lẻ".' },
          direction: { type: 'string', enum: ['UP', 'DOWN'] },
          amount: { type: 'string', enum: ['SMALL', 'LARGE'], description: 'SMALL=một chút, LARGE=nhiều. Bỏ qua nếu không nói.' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'play_specific_movie',
      description: 'Mở/Phát một bộ phim CỤ THỂ theo tên. Có thể kèm tập và kiểu âm thanh nếu người dùng yêu cầu (vd: "mở tập 10 lồng tiếng phim Trục Ngọc").',
      parameters: {
        type: 'object',
        properties: {
          movie_name: { type: 'string', description: 'Tên bộ phim người dùng muốn xem' },
          episode_number: { type: 'number', description: 'Số tập muốn xem (optional, mặc định tập 1)' },
          audio_type: { type: 'string', enum: ['vietsub', 'thuyet-minh', 'long-tieng'], description: 'Kiểu âm thanh (optional)' }
        },
        required: ['movie_name'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'interact_current_movie',
      description: 'Tương tác với phim ĐANG XEM (FAVORITE=thêm vào danh sách yêu thích/thích/lưu/thả tim, UNFAVORITE=bỏ khỏi yêu thích, COMMENT=viết bình luận). CHỈ GỌI KHI ĐANG MỞ PHIM (is_video_playing hoặc URL là trang xem phim).',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['FAVORITE', 'UNFAVORITE', 'COMMENT'] },
          comment_text: { type: 'string', description: 'Nội dung bình luận nếu action là COMMENT, đúng nguyên văn lời người dùng' },
          movie_name: { type: 'string', description: 'CHỈ điền khi người dùng nêu tên một phim cụ thể. Bỏ trống khi họ nói "phim này", "phim hiện tại" hoặc không nêu tên.' },
        },
        required: ['action'],
      },
    },
  },
];

const getSystemPrompt = (context, user) => `
Bạn là Timi, trợ lý giọng nói của CinePhine. Trả lời cực ngắn gọn (dưới 15 chữ), vui vẻ.
LUÔN GỌI TOOL để thao tác. Có thể gọi NỀU context phù hợp.

[CONTEXT HIỆN TẠI TỪ GIAO DIỆN NGƯỜI DÙNG]
- URL hiện tại: ${context?.current_path || 'Không rõ'}
- Đang phát video/Có phim trên màn hình: ${(context?.has_video ?? context?.is_video_playing) ? 'CÓ' : 'KHÔNG'}
- Thời lượng video hiện tại (giây): ${context?.video_duration || 'Không rõ'}
- Phim và trình phát: ${JSON.stringify({ phim: context?.movie_name, tap: context?.current_episode, tong: context?.total_episodes, tieng: context?.audio_type, ban: context?.available_audio, giay: context?.current_time, dangPhat: context?.is_video_playing, dangTai: context?.is_buffering, amLuong: context?.volume, tatTieng: context?.is_muted, toanManHinh: context?.is_fullscreen }).slice(0, 600)}
- Trạng thái đăng nhập: ${user ? `ĐÃ ĐĂNG NHẬP (ID: ${user.id})` : 'CHƯA ĐĂNG NHẬP'}

[QUY TẮC CỨNG]
1. NẾU người dùng yêu cầu Tua (seek), Bật/Tắt (control_player) nhưng [CONTEXT] báo KHÔNG có video -> KHÔNG GỌI TOOL ĐÓ, chỉ nói "Bạn đang không xem phim nào!".
2. NẾU người dùng yêu cầu Bình luận hoặc Thích phim (interact_current_movie) nhưng CHƯA ĐĂNG NHẬP -> KHÔNG GỌI TOOL, chỉ nói "Bạn cần đăng nhập trước nhé!".
3. NẾU người dùng yêu cầu Thích/Bình luận mà KHÔNG PHẢI trang xem phim -> chỉ nói "Bạn cần mở một bộ phim để tương tác!".
4. LỖI NHẬN DIỆN GIỌNG NÓI: Đầu vào của người dùng là từ micro chuyển thành văn bản, nên THƯỜNG XUYÊN CÓ lỗi chính tả âm thanh/sai dấu. Ví dụ: "Dựng phim" hay "Dừng phin" = "Dừng phim" (PAUSE), "Bặc" hay "Bậc" = "Bật" (PLAY). Nếu chưa rõ ý định, tên phim, thời gian hoặc số tập, hãy hỏi lại và không gọi tool.
5. BẮT BUỘC: KHÔNG BAO GIỜ được để trống câu trả lời. Luôn phải trả lời một câu ngắn gọn thân thiện như người thật. NÓI RÕ RÀNG bạn sắp làm gì.
6. Bình luận chỉ là bản nháp. Giữ nguyên lời người dùng để họ xác nhận trước khi đăng.
7. KHI MỞ PHIM KÈM TẬP: Nếu người dùng nói "mở tập 10 lồng tiếng phim X", gọi play_specific_movie với movie_name, episode_number=10, audio_type="long-tieng".
8. CUỘN TRANG khác TUA PHIM: "cuối trang", "đầu trang", "xuống dưới cùng" là scroll_page; "cuối phim", "đầu phim", "phút 30" là seek_video.
9. Làm đúng mức người dùng nêu: "âm lượng 50%" là SET_VOLUME value=50, "nhỏ lại chút" là VOLUME_DOWN, "nhanh gấp rưỡi" là SET_SPEED value=1.5.
10. Việc không có tool (thanh toán, đăng xuất, xóa tài khoản...) -> nói thật là chưa làm được, không giả vờ đã làm.
`;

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

function interactionIntent({ originalTokens, normalizedTokens }) {
  const start = findCommandStart(normalizedTokens, [['binh', 'luan'], ['comment']]);
  if (start !== -1) {
    const content = originalTokens.slice(start).join(' ');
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

async function executeDeterministicVoiceFallback(transcript, user, context) {
  const toolCalls = buildDeterministicVoiceToolCalls(transcript);
  if (toolCalls.length === 0) return null;

  const result = await executeToolCalls(toolCalls, user, { ...context, _transcript: transcript });
  const firstCall = toolCalls[0];
  const firstArgs = JSON.parse(firstCall.function.arguments || '{}');

  if (!result.directReply && result.commands.length > 0 && firstCall.function.name === 'navigate' && firstArgs.destination === 'SEARCH') {
    result.directReply = firstArgs.search_query
      ? `Dạ em tìm ${firstArgs.search_query} ngay đây!`
      : 'Dạ em mở tìm kiếm ngay đây!';
  }

  if (result.commands.length === 0 && !result.directReply) return null;
  return result;
}

// ====================================================================
// MAP & EXECUTE tool_calls
// ====================================================================
const plain = (text) => String(text || '').normalize('NFC').toLowerCase().trim();
const allowed = (tool, field, args) => TOOLS.find((t) => t.function.name === tool)
  .function.parameters.properties[field].enum.includes(args[field]);

async function executeToolCalls(toolCalls, user, context) {
  const commands = [];
  let directReply = null;

  for (const call of toolCalls) {
    const { name, arguments: argsStr } = call.function;
    let args;
    try { args = typeof argsStr === 'string' ? JSON.parse(argsStr) : argsStr; } catch { continue; }

    if (!args || typeof args !== 'object') continue;
    switch (name) {
      case 'control_player':
        if (!(context.has_video ?? context.is_video_playing)) {
          directReply = "Bạn đang không xem phim nào cả, hãy mở một phim trước nhé!";
        } else {
          if (!TOOLS[0].function.parameters.properties.action.enum.includes(args.action)) continue;
          const { quality, ...setting } = args;
          commands.push({ action: `VOICE_CMD_${args.action}`, payload: args.action === 'SET_QUALITY' ? { ...setting, value: quality } : args });
          // Câu trả lời tuỳ chỉnh nâng cao
          if (args.action === 'CHANGE_EPISODE') directReply = `Dạ em chuyển sang tập ${args.episode_number} ngay cho bạn!`;
          else if (args.action === 'CHANGE_AUDIO') {
            const label = args.audio_type === 'vietsub' ? 'Phụ đề' : (args.audio_type === 'thuyet-minh' ? 'Thuyết minh' : 'Lồng tiếng');
            directReply = `Dạ em chuyển sang âm thanh ${label} ngay ạ.`;
          }
          else if (args.action === 'MAX_VOLUME') directReply = "Dạ tăng max âm lượng luôn ạ!";
        }
        break;

      case 'seek_video':
        if (!(context.has_video ?? context.is_video_playing)) {
          directReply = "Không có phim nào đang chiếu để tua bạn ơi!";
        } else {
          let seekSeconds = args.seconds || 0;
          // Smart Seek: tính giây từ position nếu có
          if (args.position && context.video_duration) {
            const dur = Number(context.video_duration);
            if (args.position === 'BEGINNING') seekSeconds = -999999; // Frontend sẽ clamp về 0
            else if (args.position === 'MIDDLE') seekSeconds = Math.floor(dur * 0.5) - 999999; // trick: set absolute
            else if (args.position === 'END') seekSeconds = Math.floor(dur * 0.9) - 999999;
            // Gửi seekTo (tuyệt đối) thay vì seekBy (tương đối)
            commands.push({ action: 'VOICE_CMD_SEEK_TO', payload: {
              time: args.position === 'BEGINNING' ? 0 : args.position === 'MIDDLE' ? Math.floor(dur * 0.5) : Math.floor(dur * 0.9)
            }});
            if (args.position === 'MIDDLE') directReply = 'Dạ tua tới giữa phim ngay!';
            else if (args.position === 'END') directReply = 'Dạ tua gần cuối phim luôn!';
            else directReply = 'Dạ quay lại đầu phim!';
          } else if (Number.isFinite(args.time) && args.time >= 0) {
            commands.push({ action: 'VOICE_CMD_SEEK_TO', payload: { time: args.time } });
          } else {
            commands.push({ action: 'VOICE_CMD_SEEK', payload: { seconds: seekSeconds } });
          }
        }
        break;

      case 'navigate':
        if (!allowed(name, 'destination', args)) continue;
        commands.push({ action: 'VOICE_CMD_NAVIGATE', payload: { destination: args.destination, search_query: args.search_query || '',
          ...(args.category && { category: String(args.category).slice(0, 60) }) } });
        break;

      case 'scroll_page':
        if (typeof args.section === 'string' && args.section.trim()) {
          commands.push({ action: 'VOICE_CMD_SCROLL', payload: { section: args.section.trim().slice(0, 80) } });
          break;
        }
        if (!allowed(name, 'to', args) && !allowed(name, 'direction', args)) continue;
        commands.push({ action: 'VOICE_CMD_SCROLL', payload: args.to ? { to: args.to } : {
          direction: args.direction, ...(allowed(name, 'amount', args) && { amount: args.amount }) } });
        break;

      case 'play_specific_movie': {
        const match = await findTitle(args, context);
        if (match.command) commands.push(match.command);
        directReply = match.directReply;
        break;
      }

      case 'interact_current_movie': {
        // The LLM (or a fixed phrase) has decided what is wanted. Only the words of a comment must be the user's own.
        if (!allowed(name, 'action', args)) continue;
        const spoken = interactionIntent(getVoiceTokens(context._transcript));
        const dictated = spoken?.action === 'COMMENT' ? spoken.comment_text
          : plain(context._transcript).includes(plain(args.comment_text)) ? args.comment_text : undefined;
        if ((args.action === 'COMMENT') !== (spoken?.action === 'COMMENT') && (args.action !== 'COMMENT' || !dictated)) {
          directReply = 'Bạn nói rõ giúp em nội dung muốn bình luận nhé.';
          break;
        }
        const other = normalizeVoiceText(args.movie_name);
        if (other && !normalizeVoiceText(context.movie_name).includes(other)) {
          directReply = 'Em chỉ làm được với phim đang mở. Bạn mở phim ' + String(args.movie_name).slice(0, 80) + ' trước nhé.';
          break;
        }
        if (!user) {
          directReply = "Bạn vui lòng đăng nhập trước nhé!";
          break;
        }
        
        // Fix: route là /watch/:id (ObjectId), không phải /watching/:slug
        let movieId = null;
        const matchId = String(context.current_path || '').match(/\/watch\/([a-fA-F0-9]{24})/);
        if (matchId) movieId = matchId[1];

        if (!movieId) {
          directReply = "Bạn cần mở phim để thực hiện tương tác này!";
          break;
        }

        try {
          const movie = await Movie.findById(movieId).lean();
          if (!movie) { directReply = "Không tìm thấy phim!"; break; }

          if (args.action === 'FAVORITE') {
            const exists = await UserFavorite.findOne({ userId: user.id, movieId: movie._id });
            if (!exists) {
              await UserFavorite.create({ userId: user.id, movieId: movie._id });
              await movieService.invalidateForYou(user.id);
            }
            directReply = "Đã lưu phim vào danh sách yêu thích nha!";
          } else if (args.action === 'UNFAVORITE') {
            const { deletedCount } = await UserFavorite.deleteOne({ userId: user.id, movieId: movie._id });
            if (deletedCount) await movieService.invalidateForYou(user.id);
            directReply = deletedCount ? 'Đã bỏ phim khỏi danh sách yêu thích.' : 'Phim này chưa có trong danh sách yêu thích để bỏ.';
          } else if (args.action === 'COMMENT') {
            const content = dictated;
            if (!content || content.length > 500) {
              directReply = content ? 'Bạn rút ngắn bình luận còn tối đa 500 ký tự nhé.'
                : 'Bạn nói “Bình luận” kèm nội dung muốn đăng nhé.';
              break;
            }
            commands.push({ action: 'VOICE_CMD_DRAFT', payload: { movieId, content } });
            directReply = 'Đăng bình luận “' + content + '” nhé?';
          }
        } catch (e) { console.error('DB Error interact:', e); directReply = "Lỗi khi xử lý dữ liệu ạ."; }
        break;
      }
    }
  }

  return { commands, directReply };
}


// ====================================================================
// CONTROLLER
// ====================================================================
const processVoiceCommand = async (req, res) => {
  try {
    const { context = {}, history = [] } = req.body;
    let { transcript } = req.body;
    const user = req.user || null;

    if (!transcript || typeof transcript !== 'string' || !transcript.trim()) {
      return res.status(400).json({ success: false, commands: [], reply: 'Em không nghe rõ!' });
    }

    if (transcript.length > 1000 || !context || typeof context !== 'object' || Array.isArray(context)) {
      return res.status(400).json({ success: false, commands: [], reply: 'Yêu cầu không hợp lệ.' });
    }
    // "Tìm giúp tôi phim X" is the same request as "Tìm phim X".
    transcript = transcript.trim().replace(/((?:^|\s)tìm(?: kiếm)?) (?:giúp|cho) (?:tôi|mình|em|anh) (?=(?:bộ )?phim )/iu, '$1 ');
    context._transcript = transcript;
    const normalized = normalizeVoiceText(transcript);
    const tokens = getVoiceTokens(transcript);
    const interaction = interactionIntent(tokens);
    if (interaction?.action !== 'COMMENT' && isRefusal(transcript)) {
      return res.json({ success: false, commands: [], reply: 'Dạ, em giữ nguyên.' });
    }
    if (Array.isArray(context.choices) && context.choices.length) {
      return res.json({ success: true, commands: [], choice: await pickFromList(transcript, context.choices) });
    }
    const safeHistory = Array.isArray(history) ? history.slice(-6).map(msg => ({
      role: msg?.role === 'assistant' ? 'assistant' : 'user',
      content: String(msg?.content || '').slice(0, 200),
    })) : [];
    const respond = data => res.json({ preferredAudio: preferredAudio(user), ...data });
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
  } catch (err) {
    if (err.name === 'AbortError') return res.json({ success: false, commands: [], reply: 'Đường truyền đang bị nghẽn ạ.' });
    console.error('[Timi AI] Error:', err.message);
    return res.status(500).json({ success: false, commands: [], reply: 'Xin lỗi, Timi gặp lỗi hệ thống.' });
  }
};

const isSpeakable = (text) => typeof text === 'string' && text.trim() && text.length <= 500;

// For an <audio> element, which can only GET: it starts playing while the sentence is still being spoken.
const streamVoiceAudio = async (req, res) => {
  const { text } = req.query;
  if (!isSpeakable(text)) return res.status(400).json({ success: false, message: 'Missing text parameter' });
  try {
    const clip = await openTtsAudio(text);
    if (!clip) return res.status(503).json({ success: false, message: 'Failed to generate TTS' });
    res.set('Cache-Control', 'public, max-age=86400');
    if (clip.url) return res.redirect(clip.url);
    // X-Accel-Buffering: nginx would otherwise hold the sound back until it has all of it.
    res.set({ 'Content-Type': clip.contentType, 'X-Accel-Buffering': 'no' });
    await clip.pipe(res);
  } catch (err) {
    console.error('[TTS stream] Error:', err.message);
    // A cut connection tells the player (and its cache) that the clip is incomplete.
    if (res.headersSent) return res.destroy();
    res.set('Cache-Control', 'no-store');
    return res.status(500).json({ success: false, message: 'Internal Server Error' });
  }
};

const generateVoiceAudio = async (req, res) => {
  try {
    const { text } = req.body;
    if (!isSpeakable(text)) {
      return res.status(400).json({ success: false, message: 'Missing text parameter' });
    }

    const audioUrl = await generateTtsAudio(text);
    if (!audioUrl) return res.status(500).json({ success: false, message: 'Failed to generate TTS' });

    return res.json({ success: true, audioUrl });
  } catch (err) {
    console.error('[TTS Controller API] Error:', err);
    return res.status(500).json({ success: false, message: 'Internal Server Error' });
  }
};

module.exports = {
  processVoiceCommand,
  generateVoiceAudio,
  streamVoiceAudio,
  // Shared exports for WebSocket service
  executeToolCalls,
  executeDeterministicVoiceFallback,
  buildDeterministicVoiceToolCalls,
  getSystemPrompt,
  TOOLS,
};
