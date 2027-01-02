// The page may send a sentence that is probably finished, to save time. Nothing may be changed for it:
// the work stops here and the page sends the sentence again once it is sure.
class NotYetSaid extends Error {}

function onlyWhenSaid(context) {
  if (context?.early === true) throw new NotYetSaid();
}

module.exports = { NotYetSaid, onlyWhenSaid };
