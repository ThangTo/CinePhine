const { PayOS } = require('@payos/node');

// A payment adapter offers: name, createCheckout, verifyWebhook.
class PayOSAdapter {
  name = 'PAYOS';

  constructor({ env = process.env } = {}) {
    this.client = new PayOS({
      clientId: env.PAYOS_CLIENT_ID,
      apiKey: env.PAYOS_API_KEY,
      checksumKey: env.PAYOS_CHECKSUM_KEY,
    });
  }

  async createCheckout({ orderCode, amount, description, returnUrl, cancelUrl }) {
    const { checkoutUrl } = await this.client.paymentRequests.create({ orderCode, amount, description, returnUrl, cancelUrl });
    return { checkoutUrl };
  }

  // Throws when the signature is wrong, so nothing unverified gets past here.
  async verifyWebhook(webhook) {
    const { orderCode } = await this.client.webhooks.verify(webhook);
    return { orderCode: orderCode?.toString(), paid: webhook.code === '00' && webhook.success === true };
  }
}

module.exports = PayOSAdapter;
