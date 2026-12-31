const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');

// Answer login and register instantly, without MongoDB.
const controllerPath = require.resolve('./controllers/auth.controller');
require.cache[controllerPath] = {
  id: controllerPath,
  filename: controllerPath,
  loaded: true,
  exports: new Proxy({}, { get: () => (req, res) => res.status(401).json({}) }),
};
for (const key of ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY']) process.env[key] ||= 'test-placeholder';
// Keep a developer's real .env from changing this test or connecting it to Redis queues.
process.env.REDIS_URL = '';
process.env.TRUST_PROXY_HOPS = '';
process.env.RATE_LIMIT_MAX_AUTH = '3';
const app = require('./app');

let server;
test.before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
});
test.after(() => {
  server.closeAllConnections();
  server.close();
});

// The test client stands in for nginx, which appends the real client IP as the last entry.
const post = (path, forwardedFor) =>
  fetch(`http://127.0.0.1:${server.address().port}/api/v1/auth/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': forwardedFor },
    body: '{}',
  }).then((res) => res.status);

const send = async (path, addresses) => {
  const statuses = [];
  for (const address of addresses) statuses.push(await post(path, address));
  return statuses;
};

test('login and register stop after the configured number of attempts', async () => {
  assert.deepEqual(await send('login', Array(4).fill('198.51.100.1')), [401, 401, 401, 429]);
  assert.deepEqual(await send('register', Array(4).fill('198.51.100.2')), [401, 401, 401, 429]);
});

test('a forged X-Forwarded-For prefix does not give a client a new allowance', async () => {
  const forged = [1, 2, 3, 4].map((n) => `10.66.6.${n}, 203.0.113.7`);
  assert.deepEqual(await send('login', forged), [401, 401, 401, 429]);
  // Another real client is unaffected, even when it sends the same forged prefix.
  assert.equal(await post('login', '10.66.6.4, 203.0.113.8'), 401);
});
