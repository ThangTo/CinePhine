const test = require('node:test');
const assert = require('node:assert/strict');

const movieService = require('../services/movie.service');
const { buildDeterministicVoiceToolCalls } = require('../services/timi/quickCommands');
const { executeDeterministicVoiceFallback } = require('../services/timi/controlTools');

function getToolArguments(toolCall) {
  return JSON.parse(toolCall.function.arguments);
}

test('buildDeterministicVoiceToolCalls handles opening a named movie', () => {
  const toolCalls = buildDeterministicVoiceToolCalls('Timi hãy mở phim Doraemon');

  assert.equal(toolCalls.length, 1);
  assert.equal(toolCalls[0].function.name, 'play_specific_movie');
  assert.deepEqual(getToolArguments(toolCalls[0]), {
    movie_name: 'Doraemon',
  });
});

test('buildDeterministicVoiceToolCalls handles movie search commands', () => {
  const toolCalls = buildDeterministicVoiceToolCalls('Tìm kiếm phim Doraemon');

  assert.equal(toolCalls.length, 1);
  assert.equal(toolCalls[0].function.name, 'navigate');
  assert.deepEqual(getToolArguments(toolCalls[0]), {
    destination: 'SEARCH',
    search_query: 'Doraemon',
  });
});

test('buildDeterministicVoiceToolCalls keeps episode and audio hints for movie open commands', () => {
  const toolCalls = buildDeterministicVoiceToolCalls('Mo tap 10 long tieng phim Doraemon');

  assert.equal(toolCalls.length, 1);
  assert.equal(toolCalls[0].function.name, 'play_specific_movie');
  assert.deepEqual(getToolArguments(toolCalls[0]), {
    movie_name: 'Doraemon',
    episode_number: 10,
    audio_type: 'long-tieng',
  });
});

test('executeDeterministicVoiceFallback opens a matched movie without LLM tool calls', async (t) => {
  const originalSearch = movieService.search;
  movieService.search = async () => ({
    data: [{ id: 'movie-1', name: 'Doraemon' }],
  });

  t.after(() => {
    movieService.search = originalSearch;
  });

  const result = await executeDeterministicVoiceFallback(
    'Mở phim Doraemon',
    { id: 'user-1' },
    { current_path: '/', is_video_playing: false },
  );

  assert.equal(result.commands.length, 1);
  assert.deepEqual(result.commands[0], {
    action: 'VOICE_CMD_NAVIGATE_TO_WATCH',
    payload: { id: 'movie-1' },
  });
  assert.match(result.directReply, /Doraemon/);
});

test('buildDeterministicVoiceToolCalls covers player controls', () => {
  const cases = [
    ['Dừng phim', 'control_player', { action: 'PAUSE' }],
    ['Phát tiếp', 'control_player', { action: 'PLAY' }],
    ['Tập tiếp theo', 'control_player', { action: 'NEXT_EPISODE' }],
    ['Quay lại tập trước', 'control_player', { action: 'PREV_EPISODE' }],
    ['Chuyển tập 10', 'control_player', { action: 'CHANGE_EPISODE', episode_number: 10 }],
    ['Đổi sang lồng tiếng', 'control_player', { action: 'CHANGE_AUDIO', audio_type: 'long-tieng' }],
    ['Tăng âm lượng', 'control_player', { action: 'VOLUME_UP' }],
    ['Giảm âm lượng', 'control_player', { action: 'VOLUME_DOWN' }],
    ['Âm lượng tối đa', 'control_player', { action: 'MAX_VOLUME' }],
    ['Tắt tiếng', 'control_player', { action: 'MUTE' }],
    ['Bật tiếng', 'control_player', { action: 'UNMUTE' }],
    ['Toàn màn hình', 'control_player', { action: 'FULLSCREEN' }],
  ];

  for (const [transcript, toolName, expectedArgs] of cases) {
    const toolCalls = buildDeterministicVoiceToolCalls(transcript);
    assert.equal(toolCalls.length, 1, transcript);
    assert.equal(toolCalls[0].function.name, toolName, transcript);
    assert.deepEqual(getToolArguments(toolCalls[0]), expectedArgs, transcript);
  }
});

test('buildDeterministicVoiceToolCalls covers seek commands', () => {
  const cases = [
    ['Tua tới giữa phim', { position: 'MIDDLE' }],
    ['Tua đến cuối phim', { position: 'END' }],
    ['Về đầu phim', { position: 'BEGINNING' }],
    ['Tua lùi 30 giây', { seconds: -30 }],
    ['Tua tới 2 phút', { seconds: 120 }],
  ];

  for (const [transcript, expectedArgs] of cases) {
    const toolCalls = buildDeterministicVoiceToolCalls(transcript);
    assert.equal(toolCalls.length, 1, transcript);
    assert.equal(toolCalls[0].function.name, 'seek_video', transcript);
    assert.deepEqual(getToolArguments(toolCalls[0]), expectedArgs, transcript);
  }
});

test('buildDeterministicVoiceToolCalls covers navigation and scroll commands', () => {
  const cases = [
    ['Về trang chủ', 'navigate', { destination: 'HOME' }],
    ['Mở tài khoản', 'navigate', { destination: 'PROFILE' }],
    ['Mở trang tìm kiếm', 'navigate', { destination: 'SEARCH', search_query: '' }],
    ['Cuộn xuống', 'scroll_page', { direction: 'DOWN' }],
    ['Cuộn lên', 'scroll_page', { direction: 'UP' }],
  ];

  for (const [transcript, toolName, expectedArgs] of cases) {
    const toolCalls = buildDeterministicVoiceToolCalls(transcript);
    assert.equal(toolCalls.length, 1, transcript);
    assert.equal(toolCalls[0].function.name, toolName, transcript);
    assert.deepEqual(getToolArguments(toolCalls[0]), expectedArgs, transcript);
  }
});

test('the LLM decides what to do with the film on screen', async t => {
  const { executeToolCalls } = require('../services/timi/controlTools');
  const favorites = require('../models/user_favorite.model');
  const id = '65abcdef0123456789abcdef';
  t.mock.method(require('../models/movie.model'), 'findById', () => ({ lean: async () => ({ _id: id }) }));
  t.mock.method(require('../services/movie.service'), 'invalidateForYou', async () => {});
  t.mock.method(favorites, 'findOne', async () => null);
  const create = t.mock.method(favorites, 'create', async () => ({}));
  const remove = t.mock.method(favorites, 'deleteOne', async () => ({ deletedCount: 1 }));
  const act = (said, args) => executeToolCalls([{ function: { name: 'interact_current_movie', arguments: JSON.stringify(args) } }],
    { id: 'u' }, { current_path: '/watch/' + id, movie_name: 'Harry Potter và Hòn Đá Phù Thủy', _transcript: said });

  assert.match((await act('Thêm phim vô danh sách yêu thích', { action: 'FAVORITE' })).directReply, /Đã lưu/);
  assert.match((await act('Thả tim cho Harry Potter đi', { action: 'FAVORITE', movie_name: 'Harry Potter' })).directReply, /Đã lưu/);
  assert.equal(create.mock.callCount(), 2);
  assert.match((await act('Gỡ nó ra khỏi mục ưa thích', { action: 'UNFAVORITE' })).directReply, /Đã bỏ/);
  assert.equal(remove.mock.callCount(), 1);

  // Another film was named, so the one on screen must stay as it is.
  assert.match((await act('Thêm Avatar vào yêu thích', { action: 'FAVORITE', movie_name: 'Avatar' })).directReply, /Avatar/);
  assert.match((await act('Làm gì đó', { action: 'DELETE' })).directReply || '', /^$/);
  assert.equal(create.mock.callCount(), 2);

  // A comment is a draft in the user's own words only.
  const draft = await act('Viết giùm là phim hay quá', { action: 'COMMENT', comment_text: 'phim hay quá' });
  assert.deepEqual(draft.commands, [{ action: 'VOICE_CMD_DRAFT', payload: { movieId: id, content: 'phim hay quá' } }]);
});

test('the film on screen is never looked up as a title', () => {
  const titles = text => buildDeterministicVoiceToolCalls(text).filter(c => c.function.name === 'play_specific_movie')
    .map(c => getToolArguments(c).movie_name);
  for (const text of ['Phát cái phim hiện tại', 'Mở phim này', 'Xem bộ phim đang xem', 'Bật phim hiện tại lên']) assert.deepEqual(titles(text), [], text);
  for (const title of ['Cuộc Sống Hiện Tại', 'Này Em Ơi']) assert.deepEqual(titles('Mở phim ' + title), [title]);
});

test('scrolling to a named section is not just one step down', () => {
  assert.deepEqual(buildDeterministicVoiceToolCalls('Cuộn xuống chỗ phim mới cập nhật'), []);
});

test('buildDeterministicVoiceToolCalls covers current movie interactions', () => {
  const favoriteToolCalls = buildDeterministicVoiceToolCalls('Thích phim');
  assert.equal(favoriteToolCalls.length, 1);
  assert.equal(favoriteToolCalls[0].function.name, 'interact_current_movie');
  assert.deepEqual(getToolArguments(favoriteToolCalls[0]), { action: 'FAVORITE' });

  const commentToolCalls = buildDeterministicVoiceToolCalls('Bình luận phim hay quá');
  assert.equal(commentToolCalls.length, 1);
  assert.equal(commentToolCalls[0].function.name, 'interact_current_movie');
  assert.deepEqual(getToolArguments(commentToolCalls[0]), {
    action: 'COMMENT',
    comment_text: 'phim hay quá',
  });
});

test('basic command bypasses LLM and speech synthesis', async () => {
  const { processVoiceCommand } = require('./ai.controller');
  const body = { transcript: 'Tua 30 giây', context: { is_video_playing: true } };
  const result = await processVoiceCommand({ body }, { json: x => x });
  assert.equal(result.commands[0].payload.seconds, 30);
  assert.equal(result.audioUrl, undefined);
});

test('voice title parsing keeps episode and audio at either end', () => {
  for (const text of ['Mở phim Trục Ngọc tập hai mươi mốt bản lồng tiếng.', 'Mở tập 21 Trục Ngọc lồng tiếng']) {
    assert.deepEqual(getToolArguments(buildDeterministicVoiceToolCalls(text)[0]),
      { movie_name: 'Trục Ngọc', episode_number: 21, audio_type: 'long-tieng' });
  }
});

test('ambiguous voice titles ask instead of opening the first result', async t => {
  t.mock.method(movieService, 'search', async () => ({ data: [
    { id: '1', title: 'Dune', year: 1984 }, { id: '2', title: 'Dune', year: 2021 },
  ] }));
  const result = await executeDeterministicVoiceFallback('Mở phim Dune', null, {});
  assert.equal(result.commands[0].action, 'VOICE_CMD_CHOOSE');
  assert.equal(result.commands[0].payload.choices.length, 2);
});

test('comment tool only drafts, even with an authenticated user', async t => {
  const id = '65abcdef0123456789abcdef';
  t.mock.method(require('../models/movie.model'), 'findById', () => ({ lean: async () => ({ _id: id }) }));
  const result = await executeDeterministicVoiceFallback('Bình luận Hay quá nhé!', { id }, { current_path: '/watch/' + id });
  assert.deepEqual(result.commands, [{ action: 'VOICE_CMD_DRAFT', payload: { movieId: id, content: 'Hay quá nhé!' } }]);
});

test('resume respects the owner, episode, audio and progress and handles empty history', async t => {
  const { shortcut } = require('../services/timi');
  const users = require('../services/user.service');
  const get = t.mock.method(users, 'getContinueWatching', async id => ({
    data: id === 'a' ? [{ movieId: { id: 'film', title: 'Dune' }, episodeId: { episodeId: 4, audioType: 'vietsub' }, watchTime: 97 }] : [],
  }));
  const say = user => shortcut('Mở tiếp bộ phim đang xem dở', user);
  assert.match((await say(null)).reply, /đăng nhập/);
  assert.equal(get.mock.callCount(), 0);
  assert.deepEqual((await say({ id: 'a' })).commands[0].payload, { id: 'film', ep: 4, audio: 'vietsub', resume: 97 });
  assert.equal((await say({ id: 'b' })).commands.length, 0);
});

test('latest explicit audio memory wins', () => {
  const { preferredAudio } = require('../services/timi');
  assert.equal(preferredAudio({ chatMemory: ['Ưu tiên âm thanh: Vietsub', 'Ưu tiên âm thanh: lồng tiếng'] }), 'long-tieng');
  assert.equal(preferredAudio(null), undefined);
});

test('comment dictation takes precedence over words inside the draft', async t => {
  const { processVoiceCommand } = require('./ai.controller');
  const { executeToolCalls } = require('../services/timi/controlTools');
  const id = '65abcdef0123456789abcdef';
  const user = { id };
  const context = { current_path: '/watch/' + id };
  t.mock.method(require('../models/movie.model'), 'findById', () => ({ lean: async () => ({ _id: id }) }));
  const say = transcript => processVoiceCommand({ body: { transcript, context }, user }, { json: x => x });
  const content = 'Tôi thích phim này và đừng về trang chủ!';
  const result = await say('Timi ơi bình luận ' + content);
  assert.deepEqual(result.commands, [{ action: 'VOICE_CMD_DRAFT', payload: { movieId: id, content } }]);
  assert.deepEqual((await say('Bình luận ' + 'a'.repeat(501))).commands, []);
  const fake = [{ function: { name: 'interact_current_movie', arguments: JSON.stringify({ action: 'COMMENT', comment_text: 'Phim dở tệ' }) } }];
  const rejected = await executeToolCalls(fake, user, { ...context, _transcript: 'Dừng phim' });
  assert.match(rejected.directReply, /nói rõ/);
});

test('the words that ask Timi to post are not part of the comment', () => {
  const { interactionIntent, getVoiceTokens } = require('../services/timi/quickCommands');
  const draft = (text) => interactionIntent(getVoiceTokens(text));
  for (const [text, content] of [
    ['Đăng bình luận giúp tôi là phim hay quá', 'phim hay quá'],
    ['Đăng bình luận giúp tôi phim hay quá', 'phim hay quá'],
    ['Timi ơi, đăng giúp tôi một bình luận là Phim hay quá!', 'Phim hay quá!'],
    ['Bình luận giúp mình: phim hay quá', 'phim hay quá'],
    ['Viết bình luận cho phim này là diễn viên đóng đỉnh', 'diễn viên đóng đỉnh'],
    ['Để lại bình luận với nội dung là nhạc phim hay', 'nhạc phim hay'],
    ['Bình luận hộ tôi rằng là phim hay', 'phim hay'],
    ['Đăng bình luận cho tôi phim hay quá', 'phim hay quá'],
    // These words belong to the comment itself.
    ['Bình luận cho mình xin tên nhạc phim', 'cho mình xin tên nhạc phim'],
    ['Bình luận mình là fan của Trấn Thành', 'mình là fan của Trấn Thành'],
    ['Bình luận họ diễn hay quá', 'họ diễn hay quá'],
    ['Bình luận lạ quá', 'lạ quá'],
    ['Bình luận nội dung phim hay quá', 'nội dung phim hay quá'],
    ['Bình luận cho phim này 10 điểm', 'cho phim này 10 điểm'],
  ]) assert.deepEqual([text, draft(text)], [text, { action: 'COMMENT', comment_text: content }]);
  assert.deepEqual(draft('Đăng bình luận giúp tôi'), { action: 'COMMENT' });
  assert.notEqual(draft('Đăng ký premium')?.action, 'COMMENT');
});

test('a corrupted seek transcript never guesses a duration', async () => {
  const { processVoiceCommand } = require('./ai.controller');
  const result = await processVoiceCommand({ body: { transcript: 'Tua, đường dây', context: { has_video: true } } }, { json: x => x });
  assert.equal(result.success, false);
  assert.deepEqual(result.commands, []);
});

test('a movie title containing yesterday does not trigger resume', async () => {
  const { shortcut } = require('../services/timi');
  assert.equal(await shortcut('Mở phim Ngày hôm qua', null), null);
  assert.match((await shortcut('Mở lại phim tôi xem hôm qua', null)).reply, /đăng nhập/);
});

test('new audio preference applies immediately and only the signed-in user can save it', async t => {
  const { processVoiceCommand } = require('./ai.controller');
  const write = t.mock.method(require('../models/user.model'), 'updateOne', async () => ({}));
  const say = user => processVoiceCommand({ body: { transcript: 'Ưu tiên bản lồng tiếng' }, user }, { json: x => x });
  assert.match((await say(null)).reply, /đăng nhập/);
  assert.equal(write.mock.callCount(), 0);
  const result = await say({ id: 'A', chatMemory: ['Ưu tiên âm thanh: Vietsub'] });
  assert.equal(result.preferredAudio, 'long-tieng');
  assert.equal(write.mock.callCount(), 1);
  assert.deepEqual(write.mock.calls[0].arguments[0], { _id: 'A' });
});

test('navigation keywords inside movie titles do not change the destination', () => {
  for (const title of ['Home Alone', 'Về Nhà Đi Con', 'Hồ Sơ Trinh Sát']) {
    const [call] = buildDeterministicVoiceToolCalls('Mở phim ' + title);
    assert.equal(call.function.name, 'play_specific_movie');
    assert.equal(getToolArguments(call).movie_name, title);
  }
});

test('a negative word inside a movie title does not cancel the request', async t => {
  const { processVoiceCommand } = require('./ai.controller');
  t.mock.method(movieService, 'search', async title => ({ data: [{ id: 'film', title }] }));
  const say = transcript => processVoiceCommand({ body: { transcript, context: { has_video: true } } }, { json: x => x });
  for (const text of ['Mở phim Đừng Đốt', 'Timi ơi xem phim Đừng Đốt']) {
    assert.deepEqual((await say(text)).commands, [{ action: 'VOICE_CMD_NAVIGATE_TO_WATCH', payload: { id: 'film' } }], text);
  }
  assert.equal((await say('Tìm phim Đừng Đốt')).commands[0].payload.search_query, 'Đừng Đốt');
  for (const text of ['Đừng mở phim Mai', 'Timi đừng dừng phim', 'Thôi đừng tua']) {
    const result = await say(text);
    assert.deepEqual([result.success, result.commands], [false, []], text);
  }
});

test('seek rules keep the spoken unit and tell a mark from a duration', () => {
  const cases = [
    ['Tua đến phút 30', { time: 1800 }],
    ['Tua tới phút thứ bốn mươi lăm', { time: 2700 }],
    ['Quay lại phút 10 giây 30', { time: 630 }],
    ['Tua 1 tiếng', { seconds: 3600 }],
    ['Tua một phút rưỡi', { seconds: 90 }],
    ['Tua lùi 1 giờ rưỡi', { seconds: -5400 }],
    ['Tua nửa tiếng', { seconds: 1800 }],
    ['Tua hai mươi lăm phút', { seconds: 1500 }],
    ['Tua 1 tiếng 20 phút', { seconds: 4800 }],
    ['Tua 1 tiếng 20', { seconds: 4800 }],
    ['Tua 1 phút 30', { seconds: 90 }],
    ['Tua 30', { seconds: 30 }],
  ];
  for (const [text, expected] of cases) {
    const [call] = buildDeterministicVoiceToolCalls(text);
    assert.deepEqual(call && getToolArguments(call), expected, text);
  }
});

test('an ambiguous seek asks again instead of moving the video', async () => {
  const { processVoiceCommand } = require('./ai.controller');
  const say = transcript => processVoiceCommand({ body: { transcript, context: { has_video: true } } }, { json: x => x });
  for (const text of ['Tua đến 30 phút', 'Tua đến giây 90']) {
    const result = await say(text);
    assert.deepEqual([result.success, result.commands], [false, []], text);
    assert.match(result.reply, /phút 30/);
  }
  assert.deepEqual((await say('Tua đến phút 30')).commands, [{ action: 'VOICE_CMD_SEEK_TO', payload: { time: 1800 } }]);
});

test('episode numbers read compound words and leave titles alone', () => {
  const parse = text => getToolArguments(buildDeterministicVoiceToolCalls(text)[0]);
  assert.deepEqual(parse('Xem tập mười hai'), { action: 'CHANGE_EPISODE', episode_number: 12 });
  assert.deepEqual(parse('Xem tập hai mươi lăm'), { action: 'CHANGE_EPISODE', episode_number: 25 });
  assert.deepEqual(parse('Mở tập mười lăm phim Mai'), { movie_name: 'Mai', episode_number: 15 });
  assert.deepEqual(parse('Mở phim Mai tập mười'), { movie_name: 'Mai', episode_number: 10 });
  assert.deepEqual(parse('Xem phim Tập Làm Người Xấu'), { movie_name: 'Tập Làm Người Xấu' });
});

test('leaving fullscreen is a separate command from entering it', () => {
  const action = text => getToolArguments(buildDeterministicVoiceToolCalls(text)[0]).action;
  for (const text of ['Tắt toàn màn hình', 'Thoát toàn màn hình', 'Thoát khỏi chế độ toàn màn hình']) assert.equal(action(text), 'EXIT_FULLSCREEN', text);
  assert.equal(action('Phóng to toàn màn hình'), 'FULLSCREEN');
});

test('a request with more detail than a fixed command is left to the LLM', () => {
  for (const text of ['Cuộn xuống tới cuối trang dùm cái', 'Đi tới cuối trang', 'Cuộn tới cuối', 'Tăng âm lượng lên 50%', 'Tăng âm lượng lên năm mươi',
    'Tăng tốc độ phát lên chút', 'Mở danh sách phim đã thích', 'Mở mục thông báo mới']) {
    assert.deepEqual(buildDeterministicVoiceToolCalls(text), [], text);
  }
  for (const title of ['Trang Quỳnh', 'Tốc Độ', 'Cuối Trang']) {
    assert.equal(getToolArguments(buildDeterministicVoiceToolCalls('Mở phim ' + title)[0]).movie_name, title);
  }
});

test('page and player tools become commands the page understands', async () => {
  const { executeToolCalls } = require('../services/timi/controlTools');
  const call = (name, args) => ({ function: { name, arguments: JSON.stringify(args) } });
  const { commands } = await executeToolCalls([
    call('scroll_page', { to: 'BOTTOM' }), call('scroll_page', { to: 'NOWHERE' }),
    call('scroll_page', { section: ' phim mới cập nhật ' }), call('scroll_page', { section: {} }),
    call('navigate', { destination: 'CATEGORY', category: 'Hành động' }), call('navigate', { destination: 'ADMIN' }),
    call('control_player', { action: 'SET_VOLUME', value: 50 }), call('control_player', { action: 'SET_QUALITY', quality: '720p' }),
  ], null, { has_video: true });
  assert.deepEqual(commands, [
    { action: 'VOICE_CMD_SCROLL', payload: { to: 'BOTTOM' } },
    { action: 'VOICE_CMD_SCROLL', payload: { section: 'phim mới cập nhật' } },
    { action: 'VOICE_CMD_NAVIGATE', payload: { destination: 'CATEGORY', search_query: '', category: 'Hành động' } },
    { action: 'VOICE_CMD_SET_VOLUME', payload: { action: 'SET_VOLUME', value: 50 } },
    { action: 'VOICE_CMD_SET_QUALITY', payload: { action: 'SET_QUALITY', value: '720p' } },
  ]);
});

test('a favourite can be removed by its owner only', async t => {
  const remove = t.mock.method(require('../models/user_favorite.model'), 'deleteOne', async () => ({ deletedCount: 1 }));
  t.mock.method(movieService, 'invalidateForYou', async () => {});
  t.mock.method(require('../models/movie.model'), 'findById', () => ({ lean: async () => ({ _id: 'film' }) }));
  const { processVoiceCommand } = require('./ai.controller');
  const context = { current_path: '/watch/' + 'a'.repeat(24) };
  const say = (transcript, user) => processVoiceCommand({ body: { transcript, context }, user }, { json: x => x });
  assert.match((await say('Bỏ thích phim này', null)).reply, /đăng nhập/);
  assert.equal(remove.mock.callCount(), 0);
  for (const text of ['Bỏ thích phim này', 'Xóa phim này khỏi yêu thích', 'Bỏ yêu thích']) assert.match((await say(text, { id: 'A' })).reply, /bỏ/i, text);
  assert.deepEqual(remove.mock.calls[0].arguments[0], { userId: 'A', movieId: 'film' });
});

test('looking for a film by name uses the search page, with only the name in it', async () => {
  const { processVoiceCommand } = require('./ai.controller');
  for (const [transcript, query] of [
    ['Tìm phim Hai Phượng', 'Hai Phượng'], ['Tìm kiếm phim Doraemon giúp tôi', 'Doraemon'], ['Tìm cho tôi phim Harry Potter', 'Harry Potter'],
    ['Tìm giúp mình phim Mai nhé', 'Mai'], ['Timi ơi tìm phim Mười Phút Cuối', 'Mười Phút Cuối'], ['Tôi muốn tìm phim Nàng Dâu Mới', 'Nàng Dâu Mới'],
  ]) {
    const { commands } = await processVoiceCommand({ body: { transcript, context: { current_path: '/' } } }, { json: x => x });
    assert.deepEqual(commands, [{ action: 'VOICE_CMD_NAVIGATE', payload: { destination: 'SEARCH', search_query: query } }], transcript);
  }
});

test('a real response takes the waiting line, the first sentence and the whole answer', async (t) => {
  const timi = require('../services/timi');
  const { processVoiceCommand } = require('./ai.controller');
  t.mock.method(timi, 'handleSentence', async ({ onWait, onSentence }) => {
    onWait('Đợi em xíu.');
    onSentence('Câu đầu.');
    return { success: true, commands: [], reply: 'Câu đầu. Câu sau.' };
  });
  const app = require('express')();
  app.post('/', require('express').json(), processVoiceCommand);
  const server = app.listen(0);
  t.after(() => server.close());
  const res = await fetch('http://127.0.0.1:' + server.address().port, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ transcript: 'tóm tắt phim', stream: true }),
  });
  const lines = (await res.text()).trim().split('\n').map((line) => JSON.parse(line));
  assert.deepEqual(lines.map((line) => line.wait || line.say || line.reply), ['Đợi em xíu.', 'Câu đầu.', 'Câu đầu. Câu sau.']);
});
