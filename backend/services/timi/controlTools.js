// Tools that act on the page and the player, and the checks every call passes before the page runs it.
const Movie = require('../../models/movie.model');
const UserFavorite = require('../../models/user_favorite.model');
const movieService = require('../movie.service');
const { findTitle } = require('./titles');
const { onlyWhenSaid } = require('./early');
const { normalizeVoiceText, getVoiceTokens, interactionIntent, buildDeterministicVoiceToolCalls } = require('./quickCommands');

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
      description: 'Cuộn TRANG WEB (không phải tua phim). Dùng to khi người dùng nêu đích đến: cuối trang=BOTTOM, đầu trang=TOP, khung đang chiếu phim nằm vừa vặn giữa màn hình=PLAYER. Dùng section khi họ nêu tên một mục trên trang (vd "chỗ phim mới cập nhật"). Dùng direction khi chỉ cuộn một đoạn.',
      parameters: {
        type: 'object',
        properties: {
          to: { type: 'string', enum: ['TOP', 'MIDDLE', 'BOTTOM', 'COMMENTS', 'EPISODES', 'PLAYER'] },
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
        
        if (args.action !== 'COMMENT') onlyWhenSaid(context);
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

module.exports = { TOOLS, executeToolCalls, executeDeterministicVoiceFallback };
