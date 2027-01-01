const test = require('node:test');
const assert = require('node:assert/strict');
const CursorEffect = require('../models/cursorEffect.model');
const { getEffectsWithOwnership } = require('./cursorEffect.service');

test('effects not stored yet are shown by a local run only, as locked', async (t) => {
  const stored = [{ effectId: 'none', unlockType: 'shop' }];
  t.mock.method(CursorEffect, 'find', () => ({ sort: () => ({ lean: async () => stored }) }));
  const before = process.env.NODE_ENV;
  t.after(() => { if (before === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = before; });

  process.env.NODE_ENV = 'development';
  const local = await getEffectsWithOwnership(null);
  assert.equal(local.filter(({ effectId }) => effectId === 'none').length, 1);
  assert.equal(local.find(({ effectId }) => effectId === 'de-vang').isOwned, false);

  process.env.NODE_ENV = 'production';
  assert.equal((await getEffectsWithOwnership(null)).length, 1);
});
