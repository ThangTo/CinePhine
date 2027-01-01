const { BrevoClient } = require('@getbrevo/brevo');

// An email adapter offers: isConfigured, send.
class BrevoAdapter {
  constructor({ env = process.env, client } = {}) {
    this.client = client || (env.BREVO_API_KEY ? new BrevoClient({ apiKey: env.BREVO_API_KEY }) : null);
  }

  isConfigured() {
    return Boolean(this.client);
  }

  async send({ from, to, subject, html }) {
    const { messageId } = await this.client.transactionalEmails.sendTransacEmail({
      subject, htmlContent: html, sender: from, to: [{ email: to }],
    });
    return messageId;
  }
}

module.exports = BrevoAdapter;
