const test = require('node:test');
const assert = require('node:assert/strict');
const movieService = require('../movie.service');
const { findTitle } = require('./titles');
const { buildDeterministicVoiceToolCalls } = require('./quickCommands');
const { processVoiceCommand } = require('../../controllers/ai.controller');

const films = [
  ['a', 'Harry Potter và Hoàng Tử Lai', 2009], ['b', 'Harry Potter và Chiếc Cốc Lửa', 2005],
  ['c', 'Harry Potter và Hòn Đá Phù Thủy', 2001], ['d', 'Harry Potter và Bảo Bối Tử Thần: Phần 2', 2011],
  ['e', 'Harry Potter và Hòn Đá Phù Thủy', 2026], ['f', 'Kết Duyên Cho Harry', 2026], ['g', '2012', 2009],
].map(([id, name, year]) => ({ id, name, year }));

const find = async (t, movie_name, data = films) => {
  t.mock.method(movieService, 'search', async () => ({ data }));
  return findTitle({ movie_name }, {});
};

test('a year in the request picks the film of that year', async (t) => {
  for (const name of ['Harry Potter 2011', 'Harry Potter năm 2011', 'Harry Potter năm hai nghìn không trăm mười một',
    'Harry Potter năm hai không mười một', 'Harry Potter mới nhất năm 2011']) {
    const { command } = await find(t, name);
    assert.deepEqual(command, { action: 'VOICE_CMD_NAVIGATE_TO_WATCH', payload: { id: 'd' } }, name);
  }
});

test('the newest film of a series opens directly', async (t) => {
  for (const name of ['Harry Potter mới nhất', 'Harry Potter phần mới nhất', 'Harry Potter mới nhất thôi', 'bộ Harry Potter mới nhất',
    'Harry Potter mới nhất năm 2026', 'Harry Potter mới nhất năm 2026 thôi', 'Harry Potter năm hai nghìn không trăm hai mươi sáu',
    'Harry Potter năm hai không hai sáu', 'Harry Potter bộ mới nhất ấy']) {
    assert.equal((await find(t, name)).command.payload.id, 'e', name);
  }
});

test('"this year" means the current year', async (t) => {
  const year = new Date().getFullYear();
  const data = [{ id: 'old', name: 'Conan 1', year: year - 1 }, { id: 'now', name: 'Conan 2', year }];
  assert.equal((await find(t, 'Conan mới nhất năm nay', data)).command.payload.id, 'now');
});

test('a spoken year is not taken for a refusal', async (t) => {
  t.mock.method(movieService, 'search', async () => ({ data: films }));
  for (const transcript of ['Mở phim Harry Potter năm hai nghìn không trăm hai mươi sáu', 'Mở phim Harry Potter năm hai không hai sáu']) {
    let body;
    const res = { json: (data) => { body = data; }, status() { return this; } };
    await processVoiceCommand({ body: { transcript, context: {} } }, res);
    assert.equal(body.commands[0]?.payload.id, 'e', transcript);
  }
});

test('a long series is searched past the first results', async (t) => {
  const many = [...Array.from({ length: 30 }, (_, i) => ({ id: 'old' + i, name: 'Doraemon ' + i + ' cũ', year: 1990 })),
    { id: 'new', name: 'Doraemon và Lâu Đài', year: 2026 }];
  t.mock.method(movieService, 'search', async (q, { limit }) => ({ data: many.slice(0, limit) }));
  assert.equal((await findTitle({ movie_name: 'Doraemon mới nhất' }, {})).command.payload.id, 'new');
});

test('punctuation after the series name does not hide a film', async (t) => {
  const data = [{ id: 'old', name: 'Thám Tử Conan 28', year: 2025 }, { id: 'new', name: 'Thám Tử Conan: Thiên Thần', year: 2026 }];
  assert.equal((await find(t, 'Conan mới nhất', data)).command.payload.id, 'new');
});

test('a year without a film is said plainly and the newest one is offered', async (t) => {
  const { directReply, command } = await find(t, 'Harry Potter mới nhất năm 2016');
  assert.match(directReply, /không có Harry Potter năm 2016/i);
  assert.match(directReply, /2026/);
  assert.equal(command.action, 'VOICE_CMD_CHOOSE');
  assert.deepEqual(command.payload.choices.map((c) => c.id), ['e']);
});

test('a title that looks like a year still opens by its name', async (t) => {
  assert.equal((await find(t, '2012')).command.payload.id, 'g');
});

test('a list says how many films there are and keeps the rest for later', async (t) => {
  const { directReply, command } = await find(t, 'Harry Potter');
  assert.match(directReply, /5 phim/);
  assert.equal(command.payload.query, 'Harry Potter');
  assert.equal(command.payload.choices.length, 3);
  assert.equal(command.payload.more.length, 2);
  assert.ok([...command.payload.choices, ...command.payload.more].every((c) => c.id && /Harry Potter/.test(c.title)));
});

test('"I want to open" is an open command', () => {
  for (const text of ['Tôi muốn mở phim Harry Potter mới nhất', 'Mình muốn xem phim Harry Potter mới nhất']) {
    const [call] = buildDeterministicVoiceToolCalls(text);
    assert.equal(call?.function.name, 'play_specific_movie', text);
    assert.equal(JSON.parse(call.function.arguments).movie_name, 'Harry Potter mới nhất');
  }
});

test('asking for the top film opens it, or lists the top three when only asking', async (t) => {
  const ranked = (prefix) => async () => ({ data: [1, 2, 3, 4].map((n) => ({ id: prefix + n, title: prefix + ' ' + n })) });
  t.mock.method(movieService, 'getMostViewed', ranked('views'));
  t.mock.method(movieService, 'getTopRated', ranked('rated'));
  t.mock.method(movieService, 'getTrending', ranked('hot'));
  t.mock.method(movieService, 'getNewReleases', ranked('new'));
  const say = (transcript) => processVoiceCommand({ body: { transcript, context: { current_path: '/' } } }, { json: (x) => x });
  for (const [transcript, id] of [
    ['Mở cho tôi cái phim nào mà nhiều lượt xem nhất trong cái web này', 'views1'], ['Mở phim nhiều lượt xem nhất', 'views1'],
    ['Xem phim có lượt xem cao nhất đi', 'views1'], ['Mở phim nhiều người xem nhất', 'views1'], ['Bật phim được xem nhiều nhất', 'views1'],
    ['Mở phim được đánh giá cao nhất', 'rated1'], ['Mở phim hay nhất trên CinePhine', 'rated1'], ['Tôi muốn xem phim đang hot nhất', 'hot1'],
    ['Mở phim mới nhất', 'new1'],
  ]) {
    assert.deepEqual((await say(transcript)).commands, [{ action: 'VOICE_CMD_NAVIGATE_TO_WATCH', payload: { id } }], transcript);
  }
  for (const transcript of ['Phim nào nhiều lượt xem nhất', 'Mở mấy phim nhiều lượt xem nhất', 'Top phim xem nhiều nhất', 'Tìm phim nhiều lượt xem nhất']) {
    const { commands, reply, movies } = await say(transcript);
    assert.deepEqual([commands, movies.map((m) => m.id)], [[], ['views1', 'views2', 'views3']], transcript);
    assert.match(reply, /nhiều lượt xem nhất.*views 1.*\?$/i);
  }
  await say('Mở phim bộ nhiều lượt xem nhất');
  assert.deepEqual(movieService.getMostViewed.mock.calls.at(-1).arguments[1], { type: 'series' });
});

test('words like "hot" or "mới nhất" inside a request for a title do not open the top film', async (t) => {
  t.mock.method(movieService, 'search', async () => ({ data: films }));
  for (const text of ['Mở phim Hot Girl', 'Mở phim Harry Potter mới nhất', 'Mở phim Top Gun']) {
    const call = buildDeterministicVoiceToolCalls(text)[0];
    assert.equal(call.function.name, 'play_specific_movie', text);
    const body = await processVoiceCommand({ body: { transcript: text, context: {} } }, { json: (x) => x });
    assert.ok(!body.movies, text);
  }
});

test('a film is found by words of its title with others in between', async (t) => {
  const data = [{ id: 'a', name: 'Doraemon: Nobita và Binh Đoàn Người Sắt', year: 1986 }, { id: 'b', name: 'Doraemon: Nobita và Binh Đoàn Người Sắt', year: 2011 },
    { id: 'c', name: 'Doraemon: Nobita và Người Khổng Lồ Xanh', year: 2008 }];
  t.mock.method(movieService, 'search', async () => ({ data }));
  for (const movie_name of ['Doraemon binh đoàn người sắt 2011', 'Doraemon mà có binh đoàn người sắt năm 2011']) {
    assert.equal((await findTitle({ movie_name }, {})).command.payload.id, 'b', movie_name);
  }
  // Without a year both are offered, and not the film that only looks alike.
  const { command } = await findTitle({ movie_name: 'Doraemon mà có binh đoàn người sắt' }, {});
  assert.deepEqual([...command.payload.choices, ...command.payload.more].map((c) => c.id), ['a', 'b']);
});

test('the LLM may only pick a number that is in the list', async () => {
  const { pickFromList } = require('./index');
  const choices = [{ title: 'Doraemon 1986' }, { title: 'Doraemon 2011' }];
  const answer = (args) => async (request) => {
    assert.match(request.messages[0].content, /2\. Doraemon 2011/);
    return { toolCalls: args && [{ function: { name: 'choose_film', arguments: args } }] };
  };
  assert.equal(await pickFromList('bộ sau', choices, answer('{"number":2}')), 2);
  for (const bad of ['{"number":3}', '{"number":0}', '{"number":"x"}', '{', null]) assert.equal(await pickFromList('gì đó', choices, answer(bad)), null);
  assert.equal(await pickFromList('gì đó', [{}, null], answer('{"number":1}')), null);
  const never = async () => assert.fail('the LLM was asked');
  const picks = (choice, confidence = 0.9) => async () => ({ choice, confidence });
  assert.equal(await pickFromList('bộ sau', choices, never, picks('FILM_2')), 2);
  for (const unsure of [picks('NONE'), picks('FILM_2', 0.2)]) assert.equal(await pickFromList('gì đó', choices, never, unsure), null);
  assert.equal(await pickFromList('bộ sau', choices, answer('{"number":2}'), async () => null), 2);
});
