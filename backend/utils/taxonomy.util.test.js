const assert = require('node:assert/strict');
const test = require('node:test');
const { readTaxonomy } = require('./taxonomy.util');

test('readTaxonomy keeps named entries and drops ones the source sent as bare ids', () => {
  const hash = '37a7b38b6184a5ebd3c43015aa20709d';
  assert.deepEqual(
    readTaxonomy([
      { id: hash, name: 'Cổ Trang', slug: 'co-trang' },
      { id: hash, name: hash, slug: hash },
      { name: 'Tâm Lý', slug: hash },
      { name: '', slug: 'x' },
      null,
    ]),
    [{ name: 'Cổ Trang', slug: 'co-trang' }],
  );
  assert.deepEqual(readTaxonomy(undefined), []);
});
