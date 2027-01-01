const BrevoAdapter = require('./brevo.adapter');

// The one place that decides who delivers our emails.
module.exports = new BrevoAdapter();
