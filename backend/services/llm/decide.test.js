const test = require('node:test');
const assert = require('node:assert/strict');
const { decide } = require('./decide');

const QUESTION = { instructions: 'Đồng ý không?', criteria: { YES: 'có', NO: 'không' } };
const ENV = { DECISION_LLM_MODEL: 'typesafe/jev-1.16.0', LLM_MODEL: 'big', LLM_FALLBACK_MODELS: 'other' };
const says = (answer) => async () => ({ content: JSON.stringify({ answer }) });

test('it asks only the decision model, with a short limit', async () => {
  let sent;
  const ask = async (request) => { sent = request; return says({ type: 'choice', choice: 'YES', confidence: 0.9 })(); };
  assert.deepEqual(await decide('chốt', QUESTION, { ask, env: ENV }), { choice: 'YES', confidence: 0.9 });
  // `models` keeps the fallback models out: they do not know this kind of question.
  assert.equal(sent.models, 'typesafe/jev-1.16.0');
  assert.equal(sent.timeoutMs, 1000);
  assert.deepEqual(sent.messages, [{ role: 'user', content: 'chốt' }]);
  assert.deepEqual(sent.response_format, { type: 'questions', questions: { answer: { type: 'choice', ...QUESTION } } });
  await decide('chốt', QUESTION, { ask, env: { ...ENV, DECISION_LLM_TIMEOUT_MS: '700' } });
  assert.equal(sent.timeoutMs, 700);
});

test('without a decision model nothing is asked', async () => {
  const ask = async () => assert.fail('asked');
  assert.equal(await decide('chốt', QUESTION, { ask, env: { LLM_MODEL: 'big' } }), null);
});

test('a failure or an answer outside the choices is no decision', async () => {
  const answers = [says({ choice: 'MAYBE', confidence: 1 }), says({ type: 'refusal' }), says({ choice: 'toString', confidence: 1 }), says({ choice: 'YES' }),
    async () => ({ content: '{' }), async () => ({}), async () => { throw new Error('timeout'); }];
  for (const ask of answers) assert.equal(await decide('chốt', QUESTION, { ask, env: ENV }), null);
});
