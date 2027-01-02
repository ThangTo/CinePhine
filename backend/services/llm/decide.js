// One question with fixed answers, for a small model that only picks: far faster than an LLM that writes.
const { complete } = require('./index');

const TIMEOUT_MS = 1000;

/**
 * @param question { instructions, criteria: { KEY: what it means } }
 * @returns { choice, confidence 0..1 }, or null when it is switched off, slow or broken: the caller then asks its LLM.
 */
async function decide(text, question, { ask = complete, env = process.env } = {}) {
  const model = env.DECISION_LLM_MODEL;
  if (!model) return null;
  try {
    const { content } = await ask({
      scope: 'DECISION',
      models: model,
      timeoutMs: Number(env.DECISION_LLM_TIMEOUT_MS) || TIMEOUT_MS,
      messages: [{ role: 'user', content: text }],
      response_format: { type: 'questions', questions: { answer: { type: 'choice', ...question } } },
    });
    const { choice, confidence } = JSON.parse(content).answer;
    return Object.hasOwn(question.criteria, choice) && Number.isFinite(confidence) ? { choice, confidence } : null;
  } catch (error) {
    console.warn('[decide]', error.message);
    return null;
  }
}

module.exports = { decide };
