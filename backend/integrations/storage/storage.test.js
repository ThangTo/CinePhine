const test = require('node:test');
const assert = require('node:assert/strict');
const R2Storage = require('./r2.adapter');

const env = { R2_ACCOUNT_ID: 'acc', R2_ACCESS_KEY: 'k', R2_SECRET_KEY: 's', R2_BUCKET_NAME: 'main', PUBLIC_DOMAIN: 'https://cdn/' };
function setup(answer = async () => ({}), settings = env) {
  const sent = [];
  const storage = new R2Storage({ env: settings, client: { send: async (c) => { sent.push([c.constructor.name, c.input]); return answer(c); } } });
  return { storage, sent };
}

test('put stores the file and returns where it can be read', async () => {
  const { storage, sent } = setup();
  assert.equal(await storage.put('a/b.mp3', 'x', { contentType: 'audio/mpeg', cacheControl: 'public' }), 'https://cdn/a/b.mp3');
  assert.deepEqual(sent, [['PutObjectCommand', { Bucket: 'main', Key: 'a/b.mp3', Body: 'x', ContentType: 'audio/mpeg', CacheControl: 'public' }]]);
  await storage.put('c', 'x', { bucket: 'backup', metadata: { a: '1' } });
  assert.deepEqual(sent[1][1], { Bucket: 'backup', Key: 'c', Body: 'x', ContentType: 'application/octet-stream', Metadata: { a: '1' } });
});

test('exists tells a missing file from a failure', async () => {
  const fail = (error) => setup(async () => { throw error; }).storage.exists('a');
  assert.equal(await setup().storage.exists('a'), true);
  assert.equal(await fail(Object.assign(Error(), { name: 'NotFound' })), false);
  assert.equal(await fail(Object.assign(Error(), { $metadata: { httpStatusCode: 404 } })), false);
  await assert.rejects(fail(Error('no access')), /no access/);
});

test('only files older than the limit are removed, over every page', async () => {
  const old = new Date(0), fresh = new Date();
  const { storage, sent } = setup(async (c) => {
    if (c.constructor.name !== 'ListObjectsV2Command') return {};
    return c.input.ContinuationToken ? { Contents: [{ Key: 'old2', LastModified: old }] }
      : { Contents: [{ Key: 'old1', LastModified: old }, { Key: 'new', LastModified: fresh }], IsTruncated: true, NextContinuationToken: 'n' };
  });
  assert.equal(await storage.removeOlderThan('db/', 7, { bucket: 'backup' }), 2);
  const removed = sent.filter(([name]) => name === 'DeleteObjectsCommand').flatMap(([, i]) => i.Delete.Objects.map((o) => o.Key));
  assert.deepEqual(removed, ['old1', 'old2']);
  sent.length = 0;
  for (const days of [0, -1, 'x', undefined]) assert.equal(await storage.removeOlderThan('db/', days), 0);
  assert.deepEqual(sent, []);
});

test('missing settings are reported, another bucket can stand in', () => {
  const { R2_BUCKET_NAME, ...rest } = env;
  assert.equal(setup(undefined, env).storage.isConfigured(), true);
  assert.equal(setup(undefined, rest).storage.isConfigured(), false);
  assert.equal(setup(undefined, rest).storage.isConfigured({ bucket: 'backup' }), true);
});
