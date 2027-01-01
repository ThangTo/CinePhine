const test = require('node:test');
const assert = require('node:assert/strict');

const { transformMovie } = require('./movieTransformer');

const describe = (content) => transformMovie({ _id: 'm1', content }).description;

test('a description is shown without the HTML its source wrapped it in', () => {
  assert.equal(describe('<p>Ngọc Điệm Thu lấy bối cảnh <strong>đầu</strong> thế kỷ 20.</p>\r\n<p>Nữ sinh nghèo<br />gặp nạn.</p>'),
    'Ngọc Điệm Thu lấy bối cảnh đầu thế kỷ 20. Nữ sinh nghèo gặp nạn.');
});

test('plain text, comparison signs and missing descriptions stay as they are', () => {
  assert.equal(describe('Tình yêu <3 và 5 > 3'), 'Tình yêu <3 và 5 > 3');
  assert.equal(describe(undefined), undefined);
  assert.equal(describe(null), null);
});
