const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');

// Answer AI requests instantly, without an LLM, speech provider or database.
const controllerPath = require.resolve('./controllers/ai.controller');
const ok = (req, res) => res.json({});
require.cache[controllerPath] = {
  id: controllerPath,
  filename: controllerPath,
  loaded: true,
  exports: { processVoiceCommand: ok, generateVoiceAudio: ok, streamVoiceAudio: ok, TOOLS: [] },
};
for (const key of ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY']) process.env[key] ||= 'test-placeholder';
// Keep a developer's real .env from connecting this test to Redis queues.
process.env.REDIS_URL = '';
process.env.RATE_LIMIT_MAX_TIMI = '2';
process.env.RATE_LIMIT_MAX_TTS = '3';
const app = require('./app');

test('voice commands and speech have separate per-minute limits', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const post = (path) =>
    fetch(`http://127.0.0.1:${server.address().port}/api/v1/ai/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    }).then((res) => res.status);

  const send = async (path, times) => {
    const statuses = [];
    for (let i = 0; i < times; i += 1) statuses.push(await post(path));
    return statuses;
  };
  assert.deepEqual(await send('command', 3), [200, 200, 429]);
  assert.deepEqual(await send('tts', 4), [200, 200, 200, 429]);
  const listen = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/ai/tts?text=a`);
  assert.equal(listen.status, 429);
});
