const R2Storage = require('./r2.adapter');

// The one place that decides where files are kept. Another store only needs the same methods.
module.exports = new R2Storage();
