const test = require('node:test');
const assert = require('node:assert/strict');
const { runTimiAgent } = require('./agent');

const call = (name, args) => ({ id: name, function: { name, arguments: JSON.stringify(args) } });
const film = (id, title) => ({ id, title });
const KOREAN = [film('a'.repeat(24), 'Phim A'), film('b'.repeat(24), 'Phim B'), film('c'.repeat(24), 'Phim C'), film('d'.repeat(24), 'Phim D')];

// An LLM that gives the next prepared turn, and remembers what it was asked.
function script(...turns) {
  const asked = [];
  const ask = async (request) => {
    asked.push(request);
    const turn = turns[asked.length - 1];
    assert.ok(turn, 'asked the LLM once too often');
    return typeof turn === 'string' ? { content: turn, toolCalls: [] } : { content: '', toolCalls: turn };
  };
  return { ask, asked };
}
const run = (ask, { transcript = 'câu nói', films = KOREAN, context = {}, user = null, tool } = {}) => runTimiAgent({
  transcript, context: { has_video: true, ...context }, history: [], user, ask,
  filmTool: tool || (async () => ({ result: { count: films.length }, movies: films })), loadProfile: async () => null,
});

test('a list of films is read out after one LLM call', async () => {
  const { ask, asked } = script([call('search_movies', { genre: 'hài', next: 'list' })]);
  const out = await run(ask);
  assert.equal(asked.length, 1);
  assert.match(out.reply, /Phim A, Phim B, Phim C\. Bạn chọn phim thứ mấy\?/);
  assert.deepEqual(out.movies.map((m) => m.title), ['Phim A', 'Phim B', 'Phim C']);
});

test('one film is offered as a yes or no choice', async () => {
  const { ask } = script([call('search_movies', { query: 'A' })]);
  const out = await run(ask, { films: KOREAN.slice(0, 1) });
  assert.deepEqual(out.commands, [{ action: 'VOICE_CMD_CHOOSE', payload: { choices: [KOREAN[0]] } }]);
});

test('a film found in one round can be opened in the next', async () => {
  const { ask, asked } = script(
    [call('search_movies', { genre: 'hài', next: 'continue' })],
    [call('play_specific_movie', { movie_name: 'Phim A', movie_id: KOREAN[0].id })],
  );
  const out = await run(ask);
  assert.equal(asked.length, 2);
  assert.ok(asked[1].messages.some((m) => m.role === 'tool' && m.content.includes('count')));
  assert.deepEqual(out.commands, [{ action: 'VOICE_CMD_NAVIGATE_TO_WATCH', payload: { id: KOREAN[0].id } }]);
  assert.match(out.reply, /Phim A/);
});

test('a search without films lets the LLM try another way', async () => {
  let n = 0;
  const { ask, asked } = script([call('search_movies', { genre: 'x' })], [call('search_movies', { genre: 'y' })]);
  const out = await run(ask, { tool: async () => (n++ ? { result: {}, movies: KOREAN } : { result: { count: 0 }, movies: [] }) });
  assert.equal(asked.length, 2);
  assert.equal(out.movies.length, 3);
});

test('details are answered in words, and the third round has no tools left', async () => {
  const { ask, asked } = script(
    [call('search_movies', { query: 'A', next: 'continue' })],
    [call('get_movie_details', { title: 'Phim A' })],
    'Phim kể về **ông Ba Sang**.',
  );
  const out = await run(ask);
  assert.equal(asked[2].tools, undefined);
  assert.equal(out.reply, 'Phim kể về ông Ba Sang.');
  assert.deepEqual(out.commands, []);
});

test('player commands run together after one LLM call', async () => {
  const { ask, asked } = script([call('control_player', { action: 'MUTE' }), call('control_player', { action: 'FULLSCREEN' })]);
  const out = await run(ask);
  assert.equal(asked.length, 1);
  assert.deepEqual(out.commands.map((c) => c.action), ['VOICE_CMD_MUTE', 'VOICE_CMD_FULLSCREEN']);
});

test('only an id found in this turn opens directly, and unknown tools do nothing', async (t) => {
  const search = t.mock.method(require('../movie.service'), 'search', async () => ({ data: [] }));
  const { ask } = script([call('play_specific_movie', { movie_name: 'Phim Lạ', movie_id: 'e'.repeat(24) })]);
  const out = await run(ask);
  assert.ok(search.mock.callCount() > 0);
  assert.ok(!out.commands.some((c) => c.action === 'VOICE_CMD_NAVIGATE_TO_WATCH'));

  const used = [];
  const odd = script([call('update_memory', { action: 'clear' })], 'Em chưa làm được.');
  const refused = await run(odd.ask, { tool: async (name) => { used.push(name); return { result: {} }; } });
  assert.deepEqual([used, refused.commands, refused.reply], [[], [], 'Em chưa làm được.']);
});

test('a film is saved only when the sentence asks for it', async () => {
  const save = () => script([call('add_to_watchlist', { title: 'Phim A' })], 'Em đã lưu.');
  for (const [transcript, saved] of [['Gợi ý phim hài', 0], ['Đừng lưu vào xem sau', 0], ['Phim này có trong xem sau không?', 0], ['Lưu phim A vào xem sau', 1]]) {
    const used = [];
    await run(save().ask, { transcript, tool: async (name) => { used.push(name); return { result: { ok: true } }; } });
    assert.equal(used.length, saved, transcript);
  }
});
