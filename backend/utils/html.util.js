/** Plain text of a string that may hold HTML. Only real tags go, so "<3" survives. */
const stripHtml = (text = '') => String(text).replace(/<\/?[a-z][^>]*>/gi, ' ').replace(/\s+/g, ' ').trim();

module.exports = { stripHtml };
