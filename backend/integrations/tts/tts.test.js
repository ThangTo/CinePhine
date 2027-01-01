const test = require('node:test');
const assert = require('node:assert/strict');
const TtsService = require('./TtsService');
const ElevenLabsProvider = require('./elevenlabs.provider');
const { createProviders } = require('./index');

const reply = (status, body = {}) => ({ ok: status === 200, status, text: async () => JSON.stringify(body), arrayBuffer: async () => Buffer.from('mp3') });
const memoryStorage = () => {
  const files = new Map();
  return { files, isConfigured: () => true, exists: async (key) => files.has(key),
    put: async (key, body) => { files.set(key, body); }, publicUrl: (key) => 'https://files/' + key };
};
// Answers per key, and remembers which key and voice each request used.
function eleven(answers, options = {}) {
  const used = [];
  let clock = 0;
  const provider = new ElevenLabsProvider({
    keys: [{ apiKey: 'A', voiceId: 'va' }, { apiKey: 'B', voiceId: 'vb' }], now: () => clock,
    fetch: async (url, { headers }) => {
      const key = headers['xi-api-key'];
      used.push(key + ':' + url.match(/text-to-speech\/(\w+)/)[1]);
      const answer = answers[key];
      if (answer instanceof Error) throw answer;
      return answer;
    }, ...options });
  return { provider, used, wait: (ms) => { clock += ms; } };
}

test('a key out of quota hands over to the next one, which stays in use', async () => {
  for (const answer of [reply(401, { detail: { status: 'quota_exceeded' } }), reply(402, { detail: { type: 'payment_required' } }),
    reply(400, { detail: { status: 'quota_exceeded' } }), reply(401, { detail: { status: 'invalid_api_key' } }), reply(404, { detail: { status: 'voice_not_found' } })]) {
    const { provider, used } = eleven({ A: answer, B: reply(200) });
    assert.equal(String((await provider.synthesize('xin chào')).body), 'mp3');
    await provider.synthesize('xin chào');
    assert.deepEqual(used, ['A:va', 'B:vb', 'B:vb']);
  }
});

test('a rested key is tried again, sooner when it was only busy', async () => {
  const answers = { A: reply(429, { detail: { status: 'too_many_concurrent_requests' } }), B: reply(200) };
  const { provider, used, wait } = eleven(answers);
  await provider.synthesize('a');
  answers.A = reply(401, { detail: { status: 'quota_exceeded' } });
  wait(60 * 1000);
  await provider.synthesize('a');
  wait(60 * 1000);
  await provider.synthesize('a');
  wait(60 * 60 * 1000);
  answers.A = reply(200);
  await provider.synthesize('a');
  assert.deepEqual(used, ['A:va', 'B:vb', 'A:va', 'B:vb', 'B:vb', 'A:va']);
});

test('a bad text or an outage does not burn through the other keys', async () => {
  for (const answer of [reply(422), reply(500), Error('network')]) {
    const { provider, used } = eleven({ A: answer, B: reply(200) });
    await assert.rejects(provider.synthesize('a'));
    assert.deepEqual(used, ['A:va']);
  }
});

test('errors never carry a key', async () => {
  const { provider } = eleven({ A: reply(401, { detail: 'key A-secret' }), B: reply(401) }, { keys: [{ apiKey: 'A-secret', voiceId: 'v' }],
    fetch: async () => reply(401, { detail: { message: 'bad key A-secret' } }) });
  await assert.rejects(provider.synthesize('a'), (e) => !e.message.includes('A-secret'));
});

test('the settings accept one key, many keys, and a voice per key', () => {
  const keys = (env) => ElevenLabsProvider.fromEnv(env).keys.map((k) => [k.apiKey, k.voiceId]);
  assert.deepEqual(keys({ ELEVENLABS_API_KEY: 'A', ELEVENLABS_VOICE_ID: 'v' }), [['A', 'v']]);
  assert.deepEqual(keys({ ELEVENLABS_API_KEY: 'A', ELEVENLABS_API_KEYS: 'A, B:vb ,,C', ELEVENLABS_VOICE_ID: 'v' }), [['A', 'v'], ['B', 'vb'], ['C', 'v']]);
  assert.equal(ElevenLabsProvider.fromEnv({}).isConfigured(), false);
  assert.equal(ElevenLabsProvider.fromEnv({ ELEVENLABS_API_KEY: 'A' }).isConfigured(), false);
});

test('clips made before this change are still found', async () => {
  const storage = memoryStorage();
  storage.files.set('tts-cache/' + require('crypto').createHash('md5').update('xin chào').digest('hex') + '.mp3', 'old');
  const { provider, used } = eleven({});
  assert.match(await new TtsService({ providers: [provider], storage }).getAudioUrl(' xin chào '), /^https:\/\/files\/tts-cache\//);
  assert.deepEqual(used, []);
});

test('another vendor takes over when the first one fails, with its own clips', async () => {
  const storage = memoryStorage();
  const broken = { name: 'elevenlabs', clipId: (t) => t, isConfigured: () => true, synthesize: async () => { throw Error('down'); } };
  const other = { name: 'other', clipId: (t) => 'other:' + t, isConfigured: () => true, synthesize: async () => ({ body: Buffer.from('x'), contentType: 'audio/mpeg' }) };
  const service = new TtsService({ providers: [broken, other], storage });
  assert.ok(await service.getAudioUrl('a'));
  assert.equal(storage.files.size, 1);
  assert.equal(await new TtsService({ providers: [broken], storage }).getAudioUrl('a'), null);
  assert.equal(await service.getAudioUrl('  '), null);
});

test('the same sentence asked twice at once is paid for once', async () => {
  const { provider, used } = eleven({ A: reply(200) });
  const service = new TtsService({ providers: [provider], storage: memoryStorage() });
  const [a, b] = await Promise.all([service.getAudioUrl('a'), service.getAudioUrl('a')]);
  assert.equal(a, b);
  assert.equal(used.length, 1);
});

test('vendors are chosen by name in the settings', () => {
  const registry = { one: () => 'one', two: () => 'two' };
  assert.deepEqual(createProviders('two, one', registry), ['two', 'one']);
  assert.throws(() => createProviders('three', registry), /three.*one, two/);
});
