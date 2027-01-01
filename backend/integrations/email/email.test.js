const test = require('node:test');
const assert = require('node:assert/strict');
const BrevoAdapter = require('./brevo.adapter');

test('an email reaches the vendor in its own shape', async () => {
  const sent = [];
  const email = new BrevoAdapter({ client: { transactionalEmails: { sendTransacEmail: async (m) => { sent.push(m); return { messageId: 'm1' }; } } } });
  assert.equal(email.isConfigured(), true);
  assert.equal(await email.send({ from: { name: 'C', email: 'c@c' }, to: 'u@u', subject: 's', html: '<b>1</b>' }), 'm1');
  assert.deepEqual(sent, [{ subject: 's', htmlContent: '<b>1</b>', sender: { name: 'C', email: 'c@c' }, to: [{ email: 'u@u' }] }]);
});

test('without a key it says so', () => assert.equal(new BrevoAdapter({ env: {} }).isConfigured(), false));
