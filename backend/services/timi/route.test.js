const test = require('node:test');
const assert = require('node:assert/strict');
const { ACTIONS, pickAction, sayAccount } = require('./route');
const { TOOLS } = require('./agent');

const picks = (choice, confidence = 0.9) => async () => ({ choice, confidence });
const callOf = (reply) => { const { name, arguments: args } = reply.toolCalls[0].function; return [name, JSON.parse(args)]; };

test('a sure choice becomes the tool call the LLM would have made', async () => {
  assert.deepEqual(callOf(await pickAction('ồn quá', {}, picks('VOLUME_DOWN'))), ['control_player', { action: 'VOLUME_DOWN' }]);
  assert.deepEqual(callOf(await pickAction('cho về trang chủ', {}, picks('GO_HOME'))), ['navigate', { destination: 'HOME' }]);
});

test('anything else is left to the LLM', async () => {
  for (const choose of [picks('OTHER'), picks('PAUSE', 0.7), async () => null]) assert.equal(await pickAction('x', {}, choose), null);
  const never = async () => assert.fail('asked');
  // Timi is in the middle of a job on the page.
  assert.equal(await pickAction('x', { done: ['Tìm kiếm'] }, never), null);
  assert.equal(await pickAction('a'.repeat(201), {}, never), null);
});

test('every action is a valid call of a real tool, and none spends, posts or deletes', () => {
  const free = new Set(['control_player', 'seek_video', 'navigate', 'scroll_page', 'get_my_account', 'get_my_library']);
  for (const [key, { tool, args, means }] of Object.entries(ACTIONS)) {
    assert.ok(free.has(tool) && means, key);
    const { properties } = TOOLS.find((t) => t.function.name === tool).function.parameters;
    for (const [name, value] of Object.entries(args)) assert.ok(properties[name] && (!properties[name].enum || properties[name].enum.includes(value)), key + '.' + name);
  }
});

test('account numbers are said without the LLM', () => {
  assert.equal(sayAccount('COINS', { coins: 120 }), 'Bạn đang có 120 xu.');
  assert.match(sayAccount('STREAK', { currentStreak: 5, countedToday: false }), /5 ngày.*chưa/);
  const quest = (title, done, claimed = false) => ({ title, done, claimed });
  assert.match(sayAccount('QUESTS', { daily: { quests: [quest('Xem 30 phút', false), quest('Bình luận', true)] } }), /còn 1 nhiệm vụ: Xem 30 phút\. .*1 nhiệm vụ đã xong/);
  assert.match(sayAccount('QUESTS', { daily: { quests: [quest('Bình luận', true, true)] } }), /làm xong hết/);
  assert.match(sayAccount('NOTIFICATIONS', { unread: 2, latest: [{ title: 'Tập mới' }] }), /2 thông báo.*Tập mới/);
  assert.match(sayAccount('NOTIFICATIONS', { unread: 0, latest: [] }), /không có/);
  assert.match(sayAccount('PREMIUM', { active: true, until: '2027-03-05T05:00:00Z' }), /5\/3\/2027/);
  assert.match(sayAccount('PREMIUM', { active: false }), /chưa có/);
  // Numbers that are missing are not made up.
  for (const about of ['COINS', 'STREAK', 'QUESTS', 'NOTIFICATIONS', 'PREMIUM', 'EFFECTS']) assert.equal(sayAccount(about, {}), null);
});
