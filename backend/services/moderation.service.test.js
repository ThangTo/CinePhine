const test = require('node:test');
const assert = require('node:assert/strict');
const { checkComment } = require('./moderation.service');

const never = async () => assert.fail('the LLM was asked');
const llm = (flag) => async () => ({ content: JSON.stringify({ flag, reason: 'Lý do' }) });
const picks = (choice, confidence = 0.9) => async () => ({ choice, confidence });

test('a sure decision needs no LLM and gives the admin a reason', async () => {
  assert.deepEqual(await checkComment('Phim hay', { ask: never, choose: picks('safe') }), { flag: null, reason: null });
  const spam = await checkComment('Vào link này', { ask: never, choose: picks('spam') });
  assert.equal(spam.flag, 'spam');
  assert.ok(spam.reason);
});

test('without a decision, or with a doubtful one, the LLM judges as before', async () => {
  for (const choose of [async () => null, picks('safe', 0.3)]) {
    assert.deepEqual(await checkComment('đồ ngu', { ask: llm('toxic'), choose }), { flag: 'toxic', reason: 'Lý do' });
    assert.deepEqual(await checkComment('Phim hay', { ask: llm('safe'), choose }), { flag: null, reason: null });
  }
});
