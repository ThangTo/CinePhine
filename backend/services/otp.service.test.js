const test = require('node:test');
const assert = require('node:assert/strict');
const redisService = require('./redis.service');
const otpService = require('./otp.service');

const EMAIL = 'a@example.com';
const TYPE = 'forgot_password';
const wrong = (code) => (code === '111111' ? '222222' : '111111');
const verify = (code, email = EMAIL) => otpService.verifyOTP(email, code, TYPE);

// A small in-memory client, so the real Redis helpers run without a server.
function useMemoryRedis(t) {
  const data = new Map();
  const ttl = new Map();
  t.mock.property(redisService, 'isConnected', true);
  t.mock.property(redisService, 'client', {
    get: async (key) => data.get(key) ?? null,
    setEx: async (key, seconds, value) => {
      data.set(key, value);
      ttl.set(key, seconds);
    },
    del: async (key) => Number(data.delete(key)),
    sendCommand: async ([name, key, seconds]) => {
      if (name === 'INCR') data.set(key, String(Number(data.get(key) || 0) + 1));
      if (name === 'EXPIRE') ttl.set(key, Number(seconds));
      return name === 'INCR' ? Number(data.get(key)) : 1;
    },
  });
  return { data, ttl };
}

test('a correct code works once, even after four wrong attempts', async (t) => {
  const { data } = useMemoryRedis(t);
  const code = await otpService.generateOTP(EMAIL, TYPE);
  for (let i = 0; i < 4; i += 1) assert.equal(await verify(wrong(code)), false);
  assert.equal(await verify(code), true);
  assert.equal(await verify(code), false);
  assert.equal(data.size, 0);
});

test('the fifth wrong attempt cancels the code and a new code starts fresh', async (t) => {
  useMemoryRedis(t);
  const code = await otpService.generateOTP(EMAIL, TYPE);
  for (let i = 0; i < 4; i += 1) assert.equal(await verify(wrong(code)), false);
  // Changing the letter case of the email must not give more attempts.
  await assert.rejects(verify(wrong(code), 'A@Example.com'), /yêu cầu mã mới/);
  assert.equal(await verify(code), false);
  const next = await otpService.generateOTP(EMAIL, TYPE);
  assert.equal(await verify(next), true);
});

test('parallel guesses cannot exceed the limit', async (t) => {
  useMemoryRedis(t);
  const code = await otpService.generateOTP(EMAIL, TYPE);
  const guesses = [...Array(20).fill(wrong(code)), code];
  const results = await Promise.allSettled(guesses.map((guess) => verify(guess)));
  assert.ok(results.every((result) => result.value !== true));
});

test('attempt counters expire and a failing counter rejects the code', async (t) => {
  const { data, ttl } = useMemoryRedis(t);
  const code = await otpService.generateOTP(EMAIL, TYPE);
  await verify(wrong(code));
  assert.equal(data.size, 2);
  assert.ok([...data.keys()].every((key) => ttl.get(key) === 600));
  t.mock.method(redisService, '_logOperationalError', () => {});
  t.mock.method(redisService.client, 'sendCommand', async () => { throw new Error('down'); });
  assert.equal(await verify(code), false);
});
