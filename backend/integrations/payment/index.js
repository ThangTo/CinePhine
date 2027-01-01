const PayOSAdapter = require('./payos.adapter');

// The one place that decides who takes payments. A new one also needs its name in transaction.model.
module.exports = new PayOSAdapter();
