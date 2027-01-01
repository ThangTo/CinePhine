const HASH = /^[0-9a-f]{32}$/i;

/**
 * Genres or countries of a crawled movie. The source sometimes sends its internal md5 id
 * in place of the name and slug; storing that would put a junk entry in the site menu.
 */
const readTaxonomy = (list) =>
  (list || [])
    .filter((item) => item?.name && item.slug && !HASH.test(item.name) && !HASH.test(item.slug))
    .map(({ name, slug }) => ({ name, slug }));

module.exports = { readTaxonomy };
